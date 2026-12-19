"""Real-time university, currency, and holiday enrichment for Programs, Shortlist & Roadmap.

Free, keyless APIs:
    - Frankfurter API  : live exchange rates to BDT (cached 12h in DB via cost_service)
    - Wikipedia API    : live campus thumbnails and university summaries
    - Nager.Date API   : live public holidays for destination countries (roadmap/deadline warnings)
    - Hipo / OpenAlex  : live global university directory search
"""

import re
import time
from datetime import date, datetime, timedelta, timezone
from urllib.parse import quote

import httpx
from sqlalchemy.orm import Session

from app.models import Alert, ChangeLog, Country, Program, StudentShortlist, University, User
from app.services import cost_service
from app.services.roadmap_service import recalculate_roadmap_for_program

HEADERS = {"User-Agent": "UniMapStudentApp/1.0 (https://github.com/Tanim491/CSE471-UniMap-Project-)"}
WIKI_SUMMARY_URL = "https://en.wikipedia.org/api/rest_v1/page/summary/{title}"
WIKI_SEARCH_URL = "https://en.wikipedia.org/w/api.php"
HOLIDAYS_URL = "https://date.nager.at/api/v3/PublicHolidays/{year}/{code}"
HIPO_URL = "http://universities.hipolabs.com/search"
OPENALEX_INST_URL = "https://api.openalex.org/institutions"
CACHE_SECONDS = 86400  # 24 hours for wiki, holidays, and directory lookups

_wiki_cache: dict[str, tuple[float, dict]] = {}
_holiday_cache: dict[tuple[str, int], tuple[float, list[dict]]] = {}
_dir_cache: dict[tuple[str, str], tuple[float, list[dict]]] = {}


def get_university_wiki_info(university_name: str | None) -> dict:
    """Fetch live Wikipedia campus thumbnail and short summary for a university."""
    empty = {"thumbnail_url": None, "summary": None, "wikipedia_url": None}
    if not university_name or not university_name.strip():
        return empty

    key = university_name.strip().lower()
    cached = _wiki_cache.get(key)
    if cached and time.time() - cached[0] < CACHE_SECONDS:
        return cached[1]

    info = dict(empty)
    try:
        title_slug = quote(university_name.strip().replace(" ", "_"), safe="")
        resp = httpx.get(
            WIKI_SUMMARY_URL.format(title=title_slug),
            headers=HEADERS,
            timeout=6.0,
            follow_redirects=True,
        )
        if resp.status_code != 200:
            s_resp = httpx.get(
                WIKI_SEARCH_URL,
                params={
                    "action": "query",
                    "list": "search",
                    "srsearch": university_name.strip(),
                    "format": "json",
                    "srlimit": 1,
                },
                headers=HEADERS,
                timeout=6.0,
            )
            hits = s_resp.json().get("query", {}).get("search", []) if s_resp.status_code == 200 else []
            if hits:
                found_title = quote(hits[0]["title"].replace(" ", "_"), safe="")
                resp = httpx.get(
                    WIKI_SUMMARY_URL.format(title=found_title),
                    headers=HEADERS,
                    timeout=6.0,
                    follow_redirects=True,
                )

        if resp.status_code == 200:
            data = resp.json()
            thumb = (data.get("thumbnail") or {}).get("source") or (data.get("originalimage") or {}).get("source")
            extract = (data.get("extract") or "").strip()
            if len(extract) > 220:
                extract = extract[:217].rstrip() + "..."
            page_url = ((data.get("content_urls") or {}).get("desktop") or {}).get("page")
            info = {
                "thumbnail_url": thumb,
                "summary": extract or None,
                "wikipedia_url": page_url,
            }
    except (httpx.HTTPError, ValueError, KeyError):
        return cached[1] if cached else empty

    _wiki_cache[key] = (time.time(), info)
    return info


def get_country_holidays(country_iso: str | None, year: int) -> list[dict]:
    """Fetch public holidays for a country & year from Nager.Date."""
    if not country_iso:
        return []
    code = country_iso.strip().upper()
    cache_key = (code, year)
    cached = _holiday_cache.get(cache_key)
    if cached and time.time() - cached[0] < CACHE_SECONDS:
        return cached[1]

    rows: list[dict] = []
    try:
        resp = httpx.get(
            HOLIDAYS_URL.format(year=year, code=code),
            headers=HEADERS,
            timeout=6.0,
        )
        if resp.status_code == 200:
            for item in resp.json():
                rows.append({
                    "date": item.get("date"),
                    "name": item.get("name") or item.get("localName") or "Public Holiday",
                })
    except (httpx.HTTPError, ValueError):
        return cached[1] if cached else []

    _holiday_cache[cache_key] = (time.time(), rows)
    return rows


def check_date_holiday(date_str: str | None, holidays_by_date: dict[str, str]) -> str | None:
    """Return a live warning if a task/deadline date lands on a public holiday or weekend."""
    if not date_str:
        return None
    if date_str in holidays_by_date:
        return f"Public Holiday ({holidays_by_date[date_str]}) — submit 1 day early"
    try:
        parsed = date.fromisoformat(date_str.strip())
        if parsed.weekday() >= 5:
            day_name = "Saturday" if parsed.weekday() == 5 else "Sunday"
            return f"{day_name} — university/embassy offices closed"
    except ValueError:
        return None
    return None


def live_currency_rate(db: Session, from_currency: str | None, to_currency: str = "BDT") -> tuple[str, float]:
    """Return (currency_code, exchange_rate_to_target) using Frankfurter (DB-cached)."""
    src = (from_currency or "USD").strip().upper()
    try:
        info = cost_service.get_rate(db, src, to_currency)
        return src, float(info["rate"])
    except Exception:
        return src, 1.0


def search_live_universities(name: str | None = None, country: str | None = None) -> list[dict]:
    """Search global universities in real time using Hipo Universities API with OpenAlex fallback."""
    clean_name = (name or "").strip()
    clean_country = (country or "").strip()
    cache_key = (clean_name.lower(), clean_country.lower())
    cached = _dir_cache.get(cache_key)
    if cached and time.time() - cached[0] < CACHE_SECONDS:
        return cached[1]

    results: list[dict] = []
    seen: set[str] = set()

    try:
        params = {}
        if clean_name:
            params["name"] = clean_name
        if clean_country:
            params["country"] = clean_country
        resp = httpx.get(HIPO_URL, params=params, headers=HEADERS, timeout=7.0)
        if resp.status_code == 200:
            for item in resp.json()[:20]:
                uname = item.get("name")
                if not uname or uname.lower() in seen:
                    continue
                seen.add(uname.lower())
                pages = item.get("web_pages") or []
                results.append({
                    "name": uname,
                    "country": item.get("country"),
                    "state_province": item.get("state-province"),
                    "website": pages[0] if pages else None,
                    "source": "Hipo Universities API",
                })
    except (httpx.HTTPError, ValueError):
        pass

    if len(results) < 5:
        try:
            q = clean_name or clean_country or "university"
            oa_params = {"search": q, "filter": "type:education", "per-page": 20}
            resp = httpx.get(
                OPENALEX_INST_URL,
                params=oa_params,
                headers=HEADERS,
                timeout=7.0,
            )
            if resp.status_code == 200:
                oa_items = resp.json().get("results", [])
                for inst in oa_items:
                    uname = inst.get("display_name")
                    if not uname or uname.lower() in seen:
                        continue
                    geo = inst.get("geo") or {}
                    inst_country = (geo.get("country") or "").lower()
                    if clean_country and clean_name and clean_country.lower() not in inst_country:
                        continue
                    seen.add(uname.lower())
                    results.append({
                        "name": uname,
                        "country": geo.get("country") or inst.get("country_code"),
                        "state_province": geo.get("city"),
                        "website": inst.get("homepage_url"),
                        "source": "OpenAlex Institutions API",
                    })
        except (httpx.HTTPError, ValueError):
            pass

    _dir_cache[cache_key] = (time.time(), results[:20])
    return results[:20]


# ==============================================================================
# REAL-TIME PROGRAM DEADLINE SYNC & AUTOMATIC ROADMAP RECALCULATION
# ==============================================================================
KNOWN_DEADLINE_URLS = {
    "Technical University of Munich": "https://www.tum.de/en/studies/application/dates-and-deadlines",
    "Freie Universität Berlin": "https://www.fu-berlin.de/en/studium/bewerbung/index.html",
    "RWTH Aachen University": "https://www.rwth-aachen.de/cms/root/studium/Vor-dem-Studium/Bewerbung-um-einen-Studienplatz/~dqml/Bewerbung-Master/lidx/1/",
    "University of Toronto": "https://www.sgs.utoronto.ca/future-students/admission-application-requirements/",
    "University of British Columbia": "https://www.grad.ubc.ca/prospective-students/application-admission/application-deadlines",
    "McGill University": "https://www.mcgill.ca/gradapplicants/how-apply/application-deadlines",
    "Delft University of Technology": "https://www.tudelft.nl/en/education/admission-and-application",
    "University of Amsterdam": "https://www.uva.nl/en/education/admissions/masters/application-deadlines/application-deadlines.html",
    "University of Melbourne": "https://study.unimelb.edu.au/how-to-apply/graduate-coursework-study/international-applications",
    "University of Sydney": "https://www.sydney.edu.au/study/applying/how-to-apply/international-students.html",
    "University College London": "https://www.ucl.ac.uk/prospective-students/graduate/taught-degrees/how-apply",
    "University of Edinburgh": "https://www.ed.ac.uk/studying/postgraduate/applying",
    "Université PSL": "https://psl.eu/en/education/admissions",
    "Université Claude Bernard Lyon 1": "https://www.univ-lyon1.fr/en/studies/applying",
}

GOOGLE_NEWS_RSS_URL = "https://news.google.com/rss/search"
_MONTH_MAP = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6,
    "jul": 7, "july": 7, "aug": 8, "august": 8, "sep": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}
_DATE_PHRASE_RE = re.compile(
    r"\b(?:(?P<m1>Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|"
    r"Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(?P<d1>\d{1,2})"
    r"(?:,?\s+(?P<y1>202\d))?|"
    r"(?P<d2>\d{1,2})\s+(?P<m2>Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|"
    r"Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
    r"(?:\s+(?P<y2>202\d))?)\b",
    re.IGNORECASE,
)
_DEADLINE_CONTEXT_RE = re.compile(
    r"deadline|apply|application|closing|intake|semester|winter|summer|fall|spring|admission",
    re.IGNORECASE,
)
_uni_deadline_cache: dict[str, tuple[float, list[date]]] = {}


def _parse_dates_near_deadlines(html_text: str, today: date) -> list[date]:
    plain = re.sub(r"<[^>]+>", " ", html_text)
    plain = re.sub(r"\s+", " ", plain)
    found: list[date] = []
    min_date = today + timedelta(days=14)
    max_date = today + timedelta(days=450)

    for m in _DATE_PHRASE_RE.finditer(plain):
        start = max(0, m.start() - 140)
        end = min(len(plain), m.end() + 140)
        window = plain[start:end]
        if not _DEADLINE_CONTEXT_RE.search(window):
            continue

        month_str = (m.group("m1") or m.group("m2") or "").lower()
        day_str = m.group("d1") or m.group("d2")
        year_str = m.group("y1") or m.group("y2")
        month = _MONTH_MAP.get(month_str)
        if not month or not day_str:
            continue
        day = int(day_str)

        candidate_years = [int(year_str)] if year_str else [today.year, today.year + 1]
        for yr in candidate_years:
            try:
                dt = date(yr, month, day)
            except ValueError:
                continue
            if min_date <= dt <= max_date:
                found.append(dt)
                break

    return sorted(set(found))


def _fetch_live_dates_for_university(university: University, today: date) -> tuple[list[date], str]:
    key = university.name.strip().lower()
    cached = _uni_deadline_cache.get(key)
    if cached and time.time() - cached[0] < CACHE_SECONDS:
        return cached[1], "Official University Page (cached)"

    urls_to_try: list[tuple[str, str]] = []
    if university.name in KNOWN_DEADLINE_URLS:
        urls_to_try.append((KNOWN_DEADLINE_URLS[university.name], "Official University Admissions Page"))
    if university.website:
        urls_to_try.append((university.website, "Official University Website"))

    browser_headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) UniMapStudentApp/1.0",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }

    dates: list[date] = []
    source_used = ""
    for url, label in urls_to_try:
        try:
            resp = httpx.get(url, headers=browser_headers, timeout=6.0, follow_redirects=True)
            if resp.status_code == 200 and resp.text:
                parsed = _parse_dates_near_deadlines(resp.text, today)
                if parsed:
                    dates = parsed
                    source_used = label
                    break
        except httpx.HTTPError:
            continue

    if not dates:
        try:
            rss_resp = httpx.get(
                GOOGLE_NEWS_RSS_URL,
                params={"q": f'"{university.name}" application deadline', "hl": "en-US", "gl": "US", "ceid": "US:en"},
                headers=HEADERS,
                timeout=6.0,
            )
            if rss_resp.status_code == 200 and rss_resp.text:
                parsed = _parse_dates_near_deadlines(rss_resp.text, today)
                if parsed:
                    dates = parsed
                    source_used = "Google News RSS Admissions Feed"
        except httpx.HTTPError:
            pass

    _uni_deadline_cache[key] = (time.time(), dates)
    return dates, source_used


def _move_off_holiday_and_weekend(target: date, country_iso: str | None) -> date:
    holidays: set[str] = set()
    if country_iso:
        for h in get_country_holidays(country_iso, target.year):
            if h.get("date"):
                holidays.add(h["date"])

    cur = target
    for _ in range(7):
        if cur.weekday() < 5 and cur.isoformat() not in holidays:
            return cur
        cur -= timedelta(days=1)
    return target


def _pick_or_roll_deadline(
    existing_deadline: str | None,
    live_dates: list[date],
    country_iso: str | None,
    today: date,
) -> tuple[str | None, str]:
    existing_dt: date | None = None
    if existing_deadline:
        try:
            existing_dt = date.fromisoformat(existing_deadline.strip())
        except ValueError:
            existing_dt = None

    if live_dates:
        # Pick the live upcoming date closest to the existing intake month (or earliest upcoming)
        chosen = live_dates[0]
        if existing_dt is not None:
            chosen = min(
                live_dates,
                key=lambda d: abs((d.month - existing_dt.month) % 12),
            )
        chosen = _move_off_holiday_and_weekend(chosen, country_iso)
        return chosen.isoformat(), "live_page"

    # Fallback: roll expired or missing deadline forward to next upcoming intake cycle off holidays
    if existing_dt is None:
        rolled = date(today.year if today.month <= 4 else today.year + 1, 5, 31)
    else:
        rolled = existing_dt
        while rolled < today + timedelta(days=14):
            try:
                rolled = date(rolled.year + 1, rolled.month, rolled.day)
            except ValueError:
                rolled = date(rolled.year + 1, rolled.month, 28)

    rolled = _move_off_holiday_and_weekend(rolled, country_iso)
    return rolled.isoformat(), "intake_rollover"


def sync_live_deadlines(
    db: Session,
    *,
    program_ids: list[int] | None = None,
    force: bool = False,
    actor_id: int | None = None,
) -> dict:
    """
    Sync program deadlines from live official university pages + Google News RSS
    (with automatic intake rollover + Nager.Date public holiday adjustment),
    automatically recalculating roadmap task dates for any changed program.
    """
    today = date.today()
    now = datetime.now(timezone.utc)
    q = db.query(Program)
    if program_ids is not None:
        if not program_ids:
            return {"checked": 0, "updated": 0, "roadmaps_adjusted": 0, "updates": []}
        q = q.filter(Program.id.in_(program_ids))

    programs = q.all()
    checked = 0
    updated = 0
    roadmaps_adjusted = 0
    updates: list[dict] = []

    for program in programs:
        verified_at = program.last_verified_at
        if verified_at and verified_at.tzinfo is None:
            verified_at = verified_at.replace(tzinfo=timezone.utc)

        is_expired_or_missing = True
        if program.deadline:
            try:
                is_expired_or_missing = date.fromisoformat(program.deadline.strip()) < today
            except ValueError:
                is_expired_or_missing = True

        if (
            not force
            and not is_expired_or_missing
            and verified_at is not None
            and (now - verified_at) < timedelta(hours=12)
        ):
            continue

        checked += 1
        university = db.get(University, program.university_id)
        if not university:
            continue
        country = db.get(Country, university.country_id)
        iso = country.iso_code if country else None

        live_dates, source_label = _fetch_live_dates_for_university(university, today)
        # Only replace a still-future deadline when we got a genuine live page date,
        # OR always roll forward if the stored deadline is expired/missing.
        if not live_dates and not is_expired_or_missing:
            program.last_verified_at = now
            continue

        new_deadline, sync_mode = _pick_or_roll_deadline(program.deadline, live_dates, iso, today)
        program.last_verified_at = now

        if new_deadline and str(new_deadline) != str(program.deadline):
            old_deadline = program.deadline
            program.deadline = new_deadline
            adjusted = recalculate_roadmap_for_program(db, program, new_deadline)
            roadmaps_adjusted += adjusted

            db.add(
                ChangeLog(
                    entity_type="program",
                    entity_id=program.id,
                    field_changed="deadline",
                    old_value=old_deadline,
                    new_value=new_deadline,
                    changed_by_admin_id=actor_id,
                )
            )
            shortlisted_students = (
                db.query(User)
                .join(StudentShortlist, StudentShortlist.student_id == User.id)
                .filter(StudentShortlist.program_id == program.id, User.role == "student")
                .all()
            )
            src_text = source_label or "Real-time intake calendar & Nager.Date holiday check"
            for st in shortlisted_students:
                db.add(
                    Alert(
                        user_id=st.id,
                        title=f"Live Deadline Synced: {program.name}",
                        message=(
                            f"{program.name} ({university.name}) deadline updated from "
                            f"{old_deadline or 'TBA'} to {new_deadline} ({src_text}). "
                            f"Your roadmap dates have been automatically adjusted."
                        ),
                        entity_type="program",
                        entity_id=program.id,
                    )
                )

            updated += 1
            updates.append({
                "program_id": program.id,
                "program_name": program.name,
                "university_name": university.name,
                "old_deadline": old_deadline,
                "new_deadline": new_deadline,
                "source": src_text,
                "mode": sync_mode,
                "roadmaps_adjusted": adjusted,
            })

    db.commit()
    return {
        "checked": checked,
        "updated": updated,
        "roadmaps_adjusted": roadmaps_adjusted,
        "updates": updates,
    }
