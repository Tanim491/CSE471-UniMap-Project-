from datetime import datetime, timezone
import re
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models import (
    Alert,
    MentorBooking,
    MentorProfile,
    MentorReview,
    MentorSlot,
    PaidService,
    User,
)
from app.schemas import (
    MentorBookingAction,
    MentorBookingCreate,
    MentorBookingOut,
    MentorBookingReschedule,
    MentorMatchOut,
    MentorProfileOut,
    MentorProfileUpsert,
    MentorReviewCreate,
    MentorReviewOut,
    MentorSlotCreate,
    MentorSlotOut,
    PaidServiceOut,
)
from app.services.calendar_service import (
    build_ics_content,
    cancel_calendar_event,
    create_calendar_event,
    update_calendar_event,
)
from app.services.email_service import send_mentorship_notification_email

router = APIRouter(prefix="/api/mentorship", tags=["Mentor Matching"])
student_only = require_roles("student")
mentor_only = require_roles("mentor")

_STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has",
    "in", "is", "it", "of", "on", "or", "that", "the", "to", "with", "years",
    "year", "experience", "background",
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _approved_mentor(current_user: User = Depends(mentor_only)) -> User:
    if current_user.mentor_status != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only admin-approved mentors can manage mentor profiles and slots.",
        )
    return current_user


def _tokenize(text: str | None) -> set[str]:
    if not text:
        return set()
    tokens = set(re.findall(r"[a-z0-9]+", text.lower()))
    return {t for t in tokens if len(t) > 1 and t not in _STOP_WORDS}


def _normalize_degree(value: str | None) -> str:
    raw = (value or "").strip().lower()
    if raw in {"bachelor", "bachelors", "bsc", "ba", "bs", "undergraduate"}:
        return "bachelor"
    if raw in {"master", "masters", "msc", "ms", "ma", "meng", "graduate"}:
        return "masters"
    if raw in {"phd", "doctorate", "doctoral", "dphil"}:
        return "phd"
    return raw


def _serialize_booking(
    booking: MentorBooking,
    db: Session,
    current_user_role: str,
) -> MentorBookingOut:
    mentor = booking.mentor or db.get(User, booking.mentor_id)
    student = booking.student or db.get(User, booking.student_id)
    profile = db.query(MentorProfile).filter(MentorProfile.mentor_id == booking.mentor_id).first()
    now = _utcnow()
    is_finished = booking.status == "completed" or (
        booking.status in {"confirmed", "rescheduled"} and _as_utc(booking.scheduled_end) <= now
    )
    can_rate = current_user_role == "student" and is_finished and booking.review is None

    return MentorBookingOut(
        id=booking.id,
        slot_id=booking.slot_id,
        mentor_id=booking.mentor_id,
        student_id=booking.student_id,
        mentor_name=mentor.name if mentor else "Mentor",
        mentor_university=profile.university if profile else (mentor.university if mentor else None),
        mentor_country=profile.country if profile else None,
        mentor_field=profile.field if profile else (mentor.program if mentor else None),
        student_name=student.name if student else "Student",
        student_email=student.email if student else "",
        status=booking.status,
        scheduled_start=booking.scheduled_start,
        scheduled_end=booking.scheduled_end,
        applicant_country=booking.applicant_country,
        applicant_field=booking.applicant_field,
        applicant_degree_level=booking.applicant_degree_level,
        applicant_background=booking.applicant_background,
        topic_note=booking.topic_note,
        mentor_note=booking.mentor_note,
        calendar_provider=booking.calendar_provider,
        google_event_id=booking.google_event_id,
        calendar_event_url=booking.calendar_event_url,
        meeting_link=booking.meeting_link,
        ics_download_url=f"/api/mentorship/bookings/{booking.id}/ics",
        is_free=True,
        can_rate=can_rate,
        review=MentorReviewOut.model_validate(booking.review) if booking.review else None,
        created_at=booking.created_at,
        updated_at=booking.updated_at,
    )


# ==============================================================================
# 1. MENTOR PROFILE & OPEN SLOTS (Approved Mentors)
# ==============================================================================
@router.get("/mentor/profile")
def get_my_mentor_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(_approved_mentor),
):
    profile = db.query(MentorProfile).filter(MentorProfile.mentor_id == current_user.id).first()
    rating_row = (
        db.query(func.avg(MentorReview.rating), func.count(MentorReview.id))
        .filter(MentorReview.mentor_id == current_user.id)
        .first()
    )
    avg_rating = round(float(rating_row[0]), 2) if rating_row and rating_row[0] is not None else None
    review_count = int(rating_row[1]) if rating_row and rating_row[1] is not None else 0

    return {
        "profile": MentorProfileOut.model_validate(profile) if profile else None,
        "average_rating": avg_rating,
        "review_count": review_count,
        "defaults": {
            "university": current_user.university or "",
            "field": current_user.program or "",
        },
    }


@router.put("/mentor/profile", response_model=MentorProfileOut)
def upsert_mentor_profile(
    payload: MentorProfileUpsert,
    db: Session = Depends(get_db),
    current_user: User = Depends(_approved_mentor),
):
    profile = db.query(MentorProfile).filter(MentorProfile.mentor_id == current_user.id).first()
    data = payload.model_dump()
    if profile:
        for k, v in data.items():
            setattr(profile, k, v.strip() if isinstance(v, str) else v)
        profile.updated_at = _utcnow()
    else:
        clean_data = {k: (v.strip() if isinstance(v, str) else v) for k, v in data.items()}
        profile = MentorProfile(mentor_id=current_user.id, **clean_data)
        db.add(profile)

    current_user.university = payload.university.strip()
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/mentor/slots", response_model=list[MentorSlotOut])
def list_my_slots(
    db: Session = Depends(get_db),
    current_user: User = Depends(_approved_mentor),
):
    return (
        db.query(MentorSlot)
        .filter(MentorSlot.mentor_id == current_user.id)
        .order_by(MentorSlot.start_time.asc())
        .all()
    )


@router.post("/mentor/slots", response_model=MentorSlotOut, status_code=status.HTTP_201_CREATED)
def create_slot(
    payload: MentorSlotCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(_approved_mentor),
):
    profile = db.query(MentorProfile).filter(MentorProfile.mentor_id == current_user.id).first()
    if not profile:
        raise HTTPException(
            status_code=400,
            detail="Please complete your mentor matching profile (country, university, field, background) before adding open slots.",
        )

    start_utc = _as_utc(payload.start_time)
    end_utc = _as_utc(payload.end_time)
    now = _utcnow()

    if end_utc <= start_utc:
        raise HTTPException(status_code=400, detail="End time must be after start time.")
    if end_utc <= now:
        raise HTTPException(status_code=400, detail="Time slot must be in the future.")
    duration_minutes = (end_utc - start_utc).total_seconds() / 60.0
    if duration_minutes < 10 or duration_minutes > 120:
        raise HTTPException(status_code=400, detail="Short mentorship slots must be between 10 and 120 minutes.")

    overlapping = (
        db.query(MentorSlot)
        .filter(
            MentorSlot.mentor_id == current_user.id,
            MentorSlot.start_time < end_utc,
            MentorSlot.end_time > start_utc,
        )
        .first()
    )
    if overlapping:
        raise HTTPException(status_code=400, detail="This time slot overlaps with one of your existing slots.")

    slot = MentorSlot(
        mentor_id=current_user.id,
        start_time=start_utc,
        end_time=end_utc,
        timezone_name=payload.timezone_name.strip() or "UTC",
        topic=payload.topic.strip() if payload.topic else None,
        is_booked=False,
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)
    return slot


@router.delete("/mentor/slots/{slot_id}")
def delete_slot(
    slot_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(_approved_mentor),
):
    slot = db.query(MentorSlot).filter(
        MentorSlot.id == slot_id,
        MentorSlot.mentor_id == current_user.id,
    ).first()
    if not slot:
        raise HTTPException(status_code=404, detail="Slot not found")
    if slot.is_booked:
        raise HTTPException(status_code=400, detail="Cannot delete a slot that has an active booking. Cancel the booking first.")

    db.delete(slot)
    db.commit()
    return {"deleted": True}


# ==============================================================================
# 2. APPLICANT-MENTOR MATCHING (Students)
# ==============================================================================
@router.get("/match", response_model=list[MentorMatchOut])
def match_mentors(
    country: str | None = Query(default=None),
    field: str | None = Query(default=None),
    degree_level: str | None = Query(default=None),
    background: str | None = Query(default=None),
    only_available: bool = Query(default=False),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    rows = (
        db.query(MentorProfile, User)
        .join(User, MentorProfile.mentor_id == User.id)
        .filter(
            User.role == "mentor",
            User.mentor_status == "approved",
            User.is_active.is_(True),
            MentorProfile.is_accepting_bookings.is_(True),
        )
        .all()
    )

    now = _utcnow()
    slots_by_mentor: dict[int, list[MentorSlot]] = {}
    upcoming_slots = (
        db.query(MentorSlot)
        .filter(MentorSlot.is_booked.is_(False), MentorSlot.start_time > now)
        .order_by(MentorSlot.start_time.asc())
        .all()
    )
    for slot in upcoming_slots:
        slots_by_mentor.setdefault(slot.mentor_id, []).append(slot)

    rating_rows = (
        db.query(
            MentorReview.mentor_id,
            func.avg(MentorReview.rating),
            func.count(MentorReview.id),
        )
        .group_by(MentorReview.mentor_id)
        .all()
    )
    ratings_map = {
        mid: (round(float(avg_r), 2), int(cnt))
        for mid, avg_r, cnt in rating_rows
    }

    q_country = (country or "").strip().lower()
    q_field = (field or "").strip().lower()
    q_degree = _normalize_degree(degree_level)
    q_bg_tokens = _tokenize(background)

    matches: list[MentorMatchOut] = []
    for profile, mentor in rows:
        open_slots = slots_by_mentor.get(mentor.id, [])
        if only_available and not open_slots:
            continue

        score = 0
        possible = 0
        reasons: list[str] = []

        if q_country:
            possible += 30
            m_country = profile.country.lower()
            if q_country == m_country or q_country in m_country or m_country in q_country:
                score += 30
                reasons.append(f"Country matches ({profile.country}).")
            else:
                reasons.append(f"Based in {profile.country}.")

        if q_field:
            possible += 30
            m_field = f"{profile.field} {mentor.program or ''}".lower()
            field_tokens = _tokenize(q_field)
            mentor_field_tokens = _tokenize(m_field)
            if q_field in m_field or (field_tokens and field_tokens & mentor_field_tokens):
                score += 30
                reasons.append(f"Field aligns ({profile.field}).")
            else:
                reasons.append(f"Mentors in {profile.field}.")

        if q_degree:
            possible += 20
            m_degree = _normalize_degree(profile.degree_level)
            if q_degree == m_degree:
                score += 20
                reasons.append(f"Degree level matches ({profile.degree_level}).")
            else:
                reasons.append(f"Degree focus: {profile.degree_level}.")

        if q_bg_tokens:
            possible += 20
            mentor_bg_tokens = _tokenize(
                f"{profile.background} {profile.bio or ''} {profile.university} {mentor.program or ''}"
            )
            overlap = q_bg_tokens & mentor_bg_tokens
            if overlap:
                ratio = min(1.0, len(overlap) / max(1, min(len(q_bg_tokens), 4)))
                earned = round(20 * ratio)
                score += earned
                sample_words = ", ".join(sorted(overlap)[:4])
                reasons.append(f"Shared background keywords: {sample_words}.")
            else:
                reasons.append("Different academic/industry background.")

        match_score = round((score / possible) * 100) if possible > 0 else 100
        if possible == 0:
            reasons.append("Approved alumni/student mentor available for free first-hand advice.")

        avg_rating, review_count = ratings_map.get(mentor.id, (None, 0))
        matches.append(
            MentorMatchOut(
                mentor_id=mentor.id,
                name=mentor.name,
                university=profile.university,
                program=mentor.program,
                graduation_year=mentor.graduation_year,
                country=profile.country,
                field=profile.field,
                degree_level=profile.degree_level,
                background=profile.background,
                bio=profile.bio,
                languages=profile.languages,
                average_rating=avg_rating,
                review_count=review_count,
                match_score=match_score,
                match_reasons=reasons,
                is_free=True,
                open_slots=[MentorSlotOut.model_validate(s) for s in open_slots],
            )
        )

    matches.sort(
        key=lambda m: (
            m.match_score,
            len(m.open_slots) > 0,
            m.average_rating or 0.0,
            len(m.open_slots),
        ),
        reverse=True,
    )
    return matches


# ==============================================================================
# 3. SESSION BOOKING, CALENDAR EVENT + .ICS FALLBACK, LIFECYCLE & RATINGS
# ==============================================================================
@router.post("/bookings", response_model=MentorBookingOut, status_code=status.HTTP_201_CREATED)
def book_mentor_slot(
    payload: MentorBookingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    slot = db.get(MentorSlot, payload.slot_id)
    if not slot:
        raise HTTPException(status_code=404, detail="Time slot not found.")
    if slot.is_booked:
        raise HTTPException(status_code=400, detail="This time slot has already been booked.")
    if _as_utc(slot.start_time) <= _utcnow():
        raise HTTPException(status_code=400, detail="Cannot book a time slot that has already started.")

    mentor = db.get(User, slot.mentor_id)
    profile = db.query(MentorProfile).filter(MentorProfile.mentor_id == slot.mentor_id).first()
    if not mentor or mentor.mentor_status != "approved" or not mentor.is_active:
        raise HTTPException(status_code=400, detail="Mentor is not currently available.")
    if profile and not profile.is_accepting_bookings:
        raise HTTPException(status_code=400, detail="Mentor is not currently accepting new bookings.")

    slot.is_booked = True
    booking = MentorBooking(
        slot_id=slot.id,
        mentor_id=mentor.id,
        student_id=current_user.id,
        status="pending",
        scheduled_start=slot.start_time,
        scheduled_end=slot.end_time,
        applicant_country=payload.applicant_country or current_user.country_of_residence,
        applicant_field=payload.applicant_field,
        applicant_degree_level=payload.applicant_degree_level,
        applicant_background=payload.applicant_background,
        topic_note=payload.topic_note or slot.topic,
        calendar_provider="ics_fallback",
        meeting_link="pending",
    )
    db.add(booking)
    db.flush()

    summary = f"Unimap Free Mentorship: {current_user.name} & {mentor.name}"
    uni_label = profile.university if profile else (mentor.university or "University")
    country_label = profile.country if profile else ""
    description = (
        f"Free 1-on-1 Alumni/Student Mentorship Chat ({uni_label}"
        f"{', ' + country_label if country_label else ''}).\n"
        f"Topic: {booking.topic_note or 'Admissions, real costs & student life'}\n"
        f"Applicant Background: {booking.applicant_background or 'Not specified'}"
    )
    cal_result = create_calendar_event(
        summary=summary,
        description=description,
        start_time=booking.scheduled_start,
        end_time=booking.scheduled_end,
        mentor_email=mentor.email,
        mentor_name=mentor.name,
        student_email=current_user.email,
        student_name=current_user.name,
        uid_seed=f"booking-{booking.id}-{slot.id}",
    )

    booking.calendar_provider = cal_result["provider"]
    booking.google_event_id = cal_result["google_event_id"]
    booking.calendar_event_url = cal_result["calendar_event_url"]
    booking.meeting_link = cal_result["meeting_link"]

    db.add(
        Alert(
            user_id=mentor.id,
            title="New Free Mentorship Request",
            message=(
                f"{current_user.name} booked your open slot on "
                f"{_as_utc(booking.scheduled_start).strftime('%Y-%m-%d %H:%M UTC')}. "
                "Please accept, reschedule, or cancel from your Mentor Dashboard."
            ),
            entity_type="mentor_booking",
            entity_id=booking.id,
        )
    )
    send_mentorship_notification_email(
        to_email=mentor.email,
        recipient_name=mentor.name,
        subject="New Mentorship Session Request",
        headline=f"{current_user.name} booked a short mentorship chat with you",
        details=(
            f"Scheduled: {_as_utc(booking.scheduled_start).strftime('%Y-%m-%d %H:%M UTC')}. "
            f"Topic: {booking.topic_note or 'General study-abroad advice'}."
        ),
        meeting_link=booking.meeting_link,
    )
    send_mentorship_notification_email(
        to_email=current_user.email,
        recipient_name=current_user.name,
        subject="Mentorship Slot Reserved",
        headline=f"Your free session request with {mentor.name} ({uni_label}) is created",
        details=(
            f"Scheduled: {_as_utc(booking.scheduled_start).strftime('%Y-%m-%d %H:%M UTC')}. "
            "Calendar invite is ready (Google Calendar or .ics download)."
        ),
        meeting_link=booking.meeting_link,
    )

    db.commit()
    db.refresh(booking)
    return _serialize_booking(booking, db, current_user.role)


@router.get("/bookings", response_model=list[MentorBookingOut])
def list_my_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(MentorBooking)
    if current_user.role == "student":
        query = query.filter(MentorBooking.student_id == current_user.id)
    elif current_user.role == "mentor":
        query = query.filter(MentorBooking.mentor_id == current_user.id)
    else:
        raise HTTPException(status_code=403, detail="Only students and mentors have mentorship bookings.")

    bookings = query.order_by(MentorBooking.scheduled_start.desc()).all()
    return [_serialize_booking(b, db, current_user.role) for b in bookings]


@router.patch("/bookings/{booking_id}/accept", response_model=MentorBookingOut)
def accept_booking(
    booking_id: int,
    payload: MentorBookingAction,
    db: Session = Depends(get_db),
    current_user: User = Depends(_approved_mentor),
):
    booking = db.query(MentorBooking).filter(
        MentorBooking.id == booking_id,
        MentorBooking.mentor_id == current_user.id,
    ).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    if booking.status in {"cancelled", "completed"}:
        raise HTTPException(status_code=400, detail=f"Cannot accept a {booking.status} booking.")

    booking.status = "confirmed"
    if payload.mentor_note is not None:
        booking.mentor_note = payload.mentor_note.strip() or None
    booking.updated_at = _utcnow()

    student = db.get(User, booking.student_id)
    if student:
        db.add(
            Alert(
                user_id=student.id,
                title="Mentorship Session Confirmed",
                message=(
                    f"{current_user.name} accepted your mentorship chat for "
                    f"{_as_utc(booking.scheduled_start).strftime('%Y-%m-%d %H:%M UTC')}."
                ),
                entity_type="mentor_booking",
                entity_id=booking.id,
            )
        )
        send_mentorship_notification_email(
            to_email=student.email,
            recipient_name=student.name,
            subject="Mentorship Session Accepted",
            headline=f"{current_user.name} confirmed your free mentorship session",
            details=f"Time: {_as_utc(booking.scheduled_start).strftime('%Y-%m-%d %H:%M UTC')}.",
            meeting_link=booking.meeting_link,
        )

    db.commit()
    db.refresh(booking)
    return _serialize_booking(booking, db, current_user.role)


@router.patch("/bookings/{booking_id}/reschedule", response_model=MentorBookingOut)
def reschedule_booking(
    booking_id: int,
    payload: MentorBookingReschedule,
    db: Session = Depends(get_db),
    current_user: User = Depends(_approved_mentor),
):
    booking = db.query(MentorBooking).filter(
        MentorBooking.id == booking_id,
        MentorBooking.mentor_id == current_user.id,
    ).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    if booking.status in {"cancelled", "completed"}:
        raise HTTPException(status_code=400, detail=f"Cannot reschedule a {booking.status} booking.")

    new_start = _as_utc(payload.new_start_time)
    new_end = _as_utc(payload.new_end_time)
    if new_end <= new_start:
        raise HTTPException(status_code=400, detail="New end time must be after new start time.")
    if new_end <= _utcnow():
        raise HTTPException(status_code=400, detail="Rescheduled session must be in the future.")

    booking.scheduled_start = new_start
    booking.scheduled_end = new_end
    booking.status = "rescheduled"
    booking.ics_sequence += 1
    if payload.mentor_note is not None:
        booking.mentor_note = payload.mentor_note.strip() or None
    booking.updated_at = _utcnow()

    if booking.slot:
        booking.slot.start_time = new_start
        booking.slot.end_time = new_end

    student = db.get(User, booking.student_id)
    summary = f"Unimap Free Mentorship: {student.name if student else 'Student'} & {current_user.name}"
    description = f"Rescheduled free mentorship chat. Topic: {booking.topic_note or 'Admissions & study-abroad advice'}"
    update_calendar_event(
        google_event_id=booking.google_event_id,
        start_time=new_start,
        end_time=new_end,
        summary=summary,
        description=description,
    )

    if student:
        db.add(
            Alert(
                user_id=student.id,
                title="Mentorship Session Rescheduled",
                message=(
                    f"{current_user.name} rescheduled your mentorship session to "
                    f"{new_start.strftime('%Y-%m-%d %H:%M UTC')}. Download the updated .ics invite if needed."
                ),
                entity_type="mentor_booking",
                entity_id=booking.id,
            )
        )
        send_mentorship_notification_email(
            to_email=student.email,
            recipient_name=student.name,
            subject="Mentorship Session Rescheduled",
            headline=f"{current_user.name} proposed a new time for your session",
            details=(
                f"New time: {new_start.strftime('%Y-%m-%d %H:%M UTC')}. "
                f"Note: {booking.mentor_note or 'Updated slot time.'}"
            ),
            meeting_link=booking.meeting_link,
        )

    db.commit()
    db.refresh(booking)
    return _serialize_booking(booking, db, current_user.role)


@router.patch("/bookings/{booking_id}/cancel", response_model=MentorBookingOut)
def cancel_booking(
    booking_id: int,
    payload: MentorBookingAction | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    booking = db.get(MentorBooking, booking_id)
    if not booking or current_user.id not in {booking.mentor_id, booking.student_id}:
        raise HTTPException(status_code=404, detail="Booking not found.")
    if booking.status == "completed":
        raise HTTPException(status_code=400, detail="Completed sessions cannot be cancelled.")
    if booking.status == "cancelled":
        return _serialize_booking(booking, db, current_user.role)

    booking.status = "cancelled"
    booking.ics_sequence += 1
    if payload and payload.mentor_note:
        booking.mentor_note = payload.mentor_note.strip()
    booking.updated_at = _utcnow()

    if booking.slot and _as_utc(booking.slot.start_time) > _utcnow():
        booking.slot.is_booked = False

    cancel_calendar_event(booking.google_event_id)

    other_user_id = booking.student_id if current_user.id == booking.mentor_id else booking.mentor_id
    other_user = db.get(User, other_user_id)
    if other_user:
        db.add(
            Alert(
                user_id=other_user.id,
                title="Mentorship Session Cancelled",
                message=(
                    f"{current_user.name} cancelled the mentorship session scheduled for "
                    f"{_as_utc(booking.scheduled_start).strftime('%Y-%m-%d %H:%M UTC')}."
                ),
                entity_type="mentor_booking",
                entity_id=booking.id,
            )
        )
        send_mentorship_notification_email(
            to_email=other_user.email,
            recipient_name=other_user.name,
            subject="Mentorship Session Cancelled",
            headline=f"{current_user.name} cancelled the scheduled mentorship session",
            details=f"Reason/Note: {booking.mentor_note or 'No additional note provided.'}",
        )

    db.commit()
    db.refresh(booking)
    return _serialize_booking(booking, db, current_user.role)


@router.patch("/bookings/{booking_id}/complete", response_model=MentorBookingOut)
def complete_booking(
    booking_id: int,
    payload: MentorBookingAction | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(_approved_mentor),
):
    booking = db.query(MentorBooking).filter(
        MentorBooking.id == booking_id,
        MentorBooking.mentor_id == current_user.id,
    ).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    if booking.status == "cancelled":
        raise HTTPException(status_code=400, detail="Cannot complete a cancelled booking.")

    booking.status = "completed"
    if payload and payload.mentor_note:
        booking.mentor_note = payload.mentor_note.strip()
    booking.updated_at = _utcnow()

    student = db.get(User, booking.student_id)
    if student:
        db.add(
            Alert(
                user_id=student.id,
                title="Rate Your Finished Mentorship Session",
                message=(
                    f"Your free mentorship chat with {current_user.name} is marked finished. "
                    "Please leave a rating—and explore labeled paid services if you need deeper document or visa help."
                ),
                entity_type="mentor_booking",
                entity_id=booking.id,
            )
        )

    db.commit()
    db.refresh(booking)
    return _serialize_booking(booking, db, current_user.role)


@router.get("/bookings/{booking_id}/ics")
def download_booking_ics(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    booking = db.get(MentorBooking, booking_id)
    if not booking or (
        current_user.role != "admin"
        and current_user.id not in {booking.student_id, booking.mentor_id}
    ):
        raise HTTPException(status_code=404, detail="Booking not found.")

    mentor = db.get(User, booking.mentor_id)
    student = db.get(User, booking.student_id)
    profile = db.query(MentorProfile).filter(MentorProfile.mentor_id == booking.mentor_id).first()
    uni = profile.university if profile else (mentor.university if mentor else "University")

    ics_content = build_ics_content(
        booking_id=booking.id,
        summary=f"Unimap Free Mentorship: {student.name if student else 'Student'} & {mentor.name if mentor else 'Mentor'}",
        description=(
            f"Free 1-on-1 study-abroad advice ({uni}).\n"
            f"Topic: {booking.topic_note or 'General guidance'}\n"
            f"Meeting Link: {booking.meeting_link}"
        ),
        start_time=booking.scheduled_start,
        end_time=booking.scheduled_end,
        meeting_link=booking.meeting_link,
        mentor_name=mentor.name if mentor else "Mentor",
        mentor_email=mentor.email if mentor else "mentor@unimap.edu",
        student_name=student.name if student else "Student",
        student_email=student.email if student else "student@unimap.edu",
        status=booking.status,
        sequence=booking.ics_sequence,
    )
    return Response(
        content=ics_content,
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="unimap-mentorship-{booking.id}.ics"',
        },
    )


@router.post("/bookings/{booking_id}/rate", response_model=MentorReviewOut, status_code=status.HTTP_201_CREATED)
def rate_finished_session(
    booking_id: int,
    payload: MentorReviewCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    booking = db.query(MentorBooking).filter(
        MentorBooking.id == booking_id,
        MentorBooking.student_id == current_user.id,
    ).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")
    if booking.status == "cancelled":
        raise HTTPException(status_code=400, detail="Cannot rate a cancelled session.")

    now = _utcnow()
    is_finished = booking.status == "completed" or (
        booking.status in {"confirmed", "rescheduled"} and _as_utc(booking.scheduled_end) <= now
    )
    if not is_finished:
        raise HTTPException(
            status_code=400,
            detail="You can rate a session once it is finished (marked completed by mentor or past end time).",
        )
    if booking.review is not None:
        raise HTTPException(status_code=400, detail="You have already rated this session.")

    review = MentorReview(
        booking_id=booking.id,
        mentor_id=booking.mentor_id,
        student_id=current_user.id,
        rating=payload.rating,
        feedback=payload.feedback.strip() if payload.feedback else None,
        was_helpful=payload.was_helpful,
    )
    booking.status = "completed"
    booking.updated_at = now
    db.add(review)

    db.add(
        Alert(
            user_id=booking.mentor_id,
            title="New Mentorship Session Rating",
            message=f"{current_user.name} rated your mentorship session {payload.rating}/5.",
            entity_type="mentor_booking",
            entity_id=booking.id,
        )
    )
    db.commit()
    db.refresh(review)
    return review


# ==============================================================================
# 4. LABELED PAID SERVICES (Optional deeper help beyond free peer mentoring)
# ==============================================================================
@router.get("/paid-services", response_model=list[PaidServiceOut])
def list_paid_services(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return (
        db.query(PaidService)
        .filter(PaidService.is_active.is_(True))
        .order_by(PaidService.price_usd.asc())
        .all()
    )
