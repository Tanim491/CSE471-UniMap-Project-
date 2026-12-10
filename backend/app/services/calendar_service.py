from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from urllib.parse import quote
import httpx
from app.config import settings


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _format_ics_dt(dt: datetime) -> str:
    return _to_utc(dt).strftime("%Y%m%dT%H%M%SZ")


def _escape_ics_text(value: str) -> str:
    return (
        (value or "")
        .replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def _fallback_meeting_link(seed: str) -> str:
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()[:12]
    return f"https://meet.jit.si/unimap-mentor-{digest}"


def _get_google_access_token() -> str | None:
    if not settings.GOOGLE_CALENDAR_ENABLED:
        return None

    if settings.GOOGLE_OAUTH_ACCESS_TOKEN:
        return settings.GOOGLE_OAUTH_ACCESS_TOKEN.strip()

    if settings.GOOGLE_CLIENT_ID and settings.GOOGLE_CLIENT_SECRET and settings.GOOGLE_REFRESH_TOKEN:
        try:
            resp = httpx.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "client_id": settings.GOOGLE_CLIENT_ID,
                    "client_secret": settings.GOOGLE_CLIENT_SECRET,
                    "refresh_token": settings.GOOGLE_REFRESH_TOKEN,
                    "grant_type": "refresh_token",
                },
                timeout=10.0,
            )
            if resp.status_code == 200:
                return resp.json().get("access_token")
        except Exception as exc:
            print(f"[CALENDAR] Google OAuth token refresh failed: {exc}")
            return None

    if settings.GOOGLE_SERVICE_ACCOUNT_JSON:
        try:
            import jwt as pyjwt  # PyJWT
            raw = settings.GOOGLE_SERVICE_ACCOUNT_JSON.strip()
            sa_info = json.loads(raw) if raw.startswith("{") else json.loads(Path(raw).read_text(encoding="utf-8"))
            now = int(datetime.now(timezone.utc).timestamp())
            assertion = pyjwt.encode(
                {
                    "iss": sa_info["client_email"],
                    "scope": "https://www.googleapis.com/auth/calendar",
                    "aud": "https://oauth2.googleapis.com/token",
                    "iat": now,
                    "exp": now + 3600,
                },
                sa_info["private_key"],
                algorithm="RS256",
            )
            resp = httpx.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                    "assertion": assertion,
                },
                timeout=10.0,
            )
            if resp.status_code == 200:
                return resp.json().get("access_token")
        except Exception as exc:
            print(f"[CALENDAR] Google service account auth failed (falling back to .ics): {exc}")
            return None

    return None


def create_calendar_event(
    *,
    summary: str,
    description: str,
    start_time: datetime,
    end_time: datetime,
    mentor_email: str,
    mentor_name: str,
    student_email: str,
    student_name: str,
    uid_seed: str,
) -> dict:
    """
    Create a Google Calendar event with a Meet link when Google Calendar API
    credentials are configured; otherwise fall back cleanly to an .ics-ready
    meeting link.
    """
    fallback_link = _fallback_meeting_link(uid_seed)
    token = _get_google_access_token()
    if not token:
        return {
            "provider": "ics_fallback",
            "google_event_id": None,
            "calendar_event_url": None,
            "meeting_link": fallback_link,
        }

    calendar_id = quote(settings.GOOGLE_CALENDAR_ID or "primary", safe="")
    url = f"https://www.googleapis.com/calendar/v3/calendars/{calendar_id}/events"
    payload = {
        "summary": summary,
        "description": description,
        "start": {"dateTime": _to_utc(start_time).isoformat(), "timeZone": "UTC"},
        "end": {"dateTime": _to_utc(end_time).isoformat(), "timeZone": "UTC"},
        "attendees": [
            {"email": mentor_email, "displayName": mentor_name},
            {"email": student_email, "displayName": student_name},
        ],
        "conferenceData": {
            "createRequest": {
                "requestId": f"unimap-{uid_seed}",
                "conferenceSolutionKey": {"type": "hangoutsMeet"},
            }
        },
    }

    try:
        resp = httpx.post(
            url,
            params={"conferenceDataVersion": 1, "sendUpdates": "all"},
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json=payload,
            timeout=12.0,
        )
        if resp.status_code in (200, 201):
            data = resp.json()
            meet_link = data.get("hangoutLink")
            if not meet_link:
                entry_points = data.get("conferenceData", {}).get("entryPoints", [])
                for ep in entry_points:
                    if ep.get("entryPointType") == "video" and ep.get("uri"):
                        meet_link = ep["uri"]
                        break
            return {
                "provider": "google_calendar",
                "google_event_id": data.get("id"),
                "calendar_event_url": data.get("htmlLink"),
                "meeting_link": meet_link or fallback_link,
            }
        print(f"[CALENDAR] Google Calendar API returned {resp.status_code}: {resp.text}")
    except Exception as exc:
        print(f"[CALENDAR] Google Calendar API error (falling back to .ics): {exc}")

    return {
        "provider": "ics_fallback",
        "google_event_id": None,
        "calendar_event_url": None,
        "meeting_link": fallback_link,
    }


def update_calendar_event(
    *,
    google_event_id: str | None,
    start_time: datetime,
    end_time: datetime,
    summary: str,
    description: str,
) -> bool:
    if not google_event_id:
        return False
    token = _get_google_access_token()
    if not token:
        return False

    calendar_id = quote(settings.GOOGLE_CALENDAR_ID or "primary", safe="")
    event_id = quote(google_event_id, safe="")
    url = f"https://www.googleapis.com/calendar/v3/calendars/{calendar_id}/events/{event_id}"
    payload = {
        "summary": summary,
        "description": description,
        "start": {"dateTime": _to_utc(start_time).isoformat(), "timeZone": "UTC"},
        "end": {"dateTime": _to_utc(end_time).isoformat(), "timeZone": "UTC"},
    }
    try:
        resp = httpx.patch(
            url,
            params={"sendUpdates": "all"},
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json=payload,
            timeout=10.0,
        )
        return resp.status_code in (200, 201)
    except Exception as exc:
        print(f"[CALENDAR] Failed to update Google Calendar event {google_event_id}: {exc}")
        return False


def cancel_calendar_event(google_event_id: str | None) -> bool:
    if not google_event_id:
        return False
    token = _get_google_access_token()
    if not token:
        return False

    calendar_id = quote(settings.GOOGLE_CALENDAR_ID or "primary", safe="")
    event_id = quote(google_event_id, safe="")
    url = f"https://www.googleapis.com/calendar/v3/calendars/{calendar_id}/events/{event_id}"
    try:
        resp = httpx.delete(
            url,
            params={"sendUpdates": "all"},
            headers={"Authorization": f"Bearer {token}"},
            timeout=10.0,
        )
        return resp.status_code in (200, 204)
    except Exception as exc:
        print(f"[CALENDAR] Failed to cancel Google Calendar event {google_event_id}: {exc}")
        return False


def build_ics_content(
    *,
    booking_id: int,
    summary: str,
    description: str,
    start_time: datetime,
    end_time: datetime,
    meeting_link: str,
    mentor_name: str,
    mentor_email: str,
    student_name: str,
    student_email: str,
    status: str,
    sequence: int = 0,
) -> str:
    is_cancelled = status == "cancelled"
    ics_method = "CANCEL" if is_cancelled else "REQUEST"
    ics_status = "CANCELLED" if is_cancelled else "CONFIRMED"
    now_str = _format_ics_dt(datetime.now(timezone.utc))
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Unimap//Mentor Matching//EN",
        "CALSCALE:GREGORIAN",
        f"METHOD:{ics_method}",
        "BEGIN:VEVENT",
        f"UID:unimap-booking-{booking_id}@unimap.edu",
        f"DTSTAMP:{now_str}",
        f"DTSTART:{_format_ics_dt(start_time)}",
        f"DTEND:{_format_ics_dt(end_time)}",
        f"SEQUENCE:{sequence}",
        f"STATUS:{ics_status}",
        f"SUMMARY:{_escape_ics_text(summary)}",
        f"DESCRIPTION:{_escape_ics_text(description)}",
        f"LOCATION:{_escape_ics_text(meeting_link)}",
        f"URL:{meeting_link}",
        f"ORGANIZER;CN={_escape_ics_text(mentor_name)}:mailto:{mentor_email}",
        f"ATTENDEE;CN={_escape_ics_text(student_name)};RSVP=TRUE:mailto:{student_email}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "\r\n".join(lines) + "\r\n"
