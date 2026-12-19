
from datetime import date
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database import get_db
from app.dependencies import require_roles
from app.models import (
    User,
    Alert,
    StudentShortlist,
    RoadmapTask,
    Program,
    University,
    Country,
    City,
    Scholarship,
    CountryTip,
    AdmissionOutcome,
    VaultDocument,
    ProgramDocumentRule,
    ProofOfFundsRule,
)
from app.schemas import (
    AlertOut,
    ShortlistCreate,
    ShortlistUpdate,
    ShortlistOut,
    RoadmapTaskCreate,
    RoadmapTaskUpdate,
    RoadmapTaskOut,
    ProgramOut,
    CountryOut,
    CountryTipCreate,
    CountryTipOut,
    AdmissionOutcomeCreate,
    AdmissionOutcomeOut,
    VaultDocumentOut,
    VaultSharingUpdate,
    SignedUrlOut,
    ProgramReadinessOut,
    ProofOfFundsPublicOut,
    ProofOfFundsSimulateIn,
)
from app.services.roadmap_service import (
    check_and_send_deadline_reminders,
    generate_roadmap_for_shortlist,
    generate_roadmap_ics,
)
from app.services.realtime_university_service import (
    check_date_holiday,
    get_country_holidays,
    get_university_wiki_info,
    live_currency_rate,
    search_live_universities,
    sync_live_deadlines,
)
from app.services.vault_service import (
    build_application_package_zip,
    create_signed_download_token,
    delete_vault_file,
    evaluate_program_readiness,
    inspect_upload,
    read_vault_file,
    store_vault_file,
    verify_signed_download_token,
)
from app.services.proof_of_funds_service import (
    GUIDANCE_DISCLAIMER,
    ProofOfFundsError,
    evaluate_scenario,
    prepare_rates,
    select_rule,
    supported_currency_codes,
)

from itertools import combinations

router = APIRouter(prefix="/api/student", tags=["Student Dashboard"])
student_only = require_roles("student")


# =========================================================
# ALERTS
# =========================================================

@router.get("/alerts", response_model=list[AlertOut])
def get_my_alerts(
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    return (
        db.query(Alert)
        .filter(Alert.user_id == current_user.id)
        .order_by(Alert.created_at.desc())
        .all()
    )


@router.patch("/alerts/{alert_id}/read", response_model=AlertOut)
def mark_alert_read(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    alert = db.query(Alert).filter(
        Alert.id == alert_id,
        Alert.user_id == current_user.id
    ).first()

    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    alert.is_read = True
    db.commit()
    db.refresh(alert)

    return alert


# =========================================================
# UNIVERSITY SEARCH
# =========================================================

@router.get("/universities")
def search_universities(
    keyword: str | None = Query(default=None),
    country_id: int | None = Query(default=None),
    city_id: int | None = Query(default=None),
    degree_level: str | None = Query(default=None),
    field: str | None = Query(default=None),
    min_tuition: float | None = Query(default=None, ge=0),
    max_tuition: float | None = Query(default=None, ge=0),
    language: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    query = db.query(University).join(
        Program,
        University.id == Program.university_id
    )

    if keyword:
        search = f"%{keyword.strip()}%"
        query = query.filter(
            or_(
                University.name.ilike(search),
                Program.name.ilike(search),
                Program.field.ilike(search),
            )
        )

    if country_id is not None:
        query = query.filter(University.country_id == country_id)

    if city_id is not None:
        query = query.filter(University.city_id == city_id)

    if degree_level:
        query = query.filter(Program.degree_level.ilike(degree_level))

    if field:
        query = query.filter(Program.field.ilike(f"%{field}%"))

    if min_tuition is not None:
        query = query.filter(Program.tuition_fee >= min_tuition)

    if max_tuition is not None:
        query = query.filter(Program.tuition_fee <= max_tuition)

    if language:
        query = query.filter(Program.language.ilike(language))

    return query.distinct().order_by(University.name).all()


# =========================================================
# UNIVERSITY COMPARISON
# =========================================================

@router.get("/universities/compare")
def compare_universities(
    university_ids: list[int] = Query(..., min_length=2, max_length=4),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    universities = (
        db.query(University)
        .filter(University.id.in_(university_ids))
        .all()
    )

    if len(universities) != len(set(university_ids)):
        raise HTTPException(
            status_code=404,
            detail="One or more universities were not found."
        )

    result = []

    for university in universities:

        country = (
            db.query(Country)
            .filter(Country.id == university.country_id)
            .first()
        )

        city = (
            db.query(City)
            .filter(City.id == university.city_id)
            .first()
        )

        programs = (
            db.query(Program)
            .filter(Program.university_id == university.id)
            .all()
        )

        scholarships = (
            db.query(Scholarship)
            .filter(Scholarship.country_id == university.country_id)
            .all()
        )

        estimated_monthly_cost = None

        if city:
            costs = [
                city.monthly_rent,
                city.monthly_food,
                city.monthly_transport,
                city.health_insurance,
                city.misc_cost,
            ]

            if all(cost is not None for cost in costs):
                estimated_monthly_cost = sum(costs)

        result.append({
            "id": university.id,
            "name": university.name,
            "website": university.website,
            "ranking": university.ranking,
            "latitude": university.latitude,
            "longitude": university.longitude,

            "country": {
                "id": country.id,
                "name": country.name,
                "iso_code": country.iso_code,
                "currency": country.currency,
                "language": country.language,
                "capital": country.capital,
            } if country else None,

            "city": {
                "id": city.id,
                "name": city.name,
                "monthly_rent": city.monthly_rent,
                "monthly_food": city.monthly_food,
                "monthly_transport": city.monthly_transport,
                "health_insurance": city.health_insurance,
                "misc_cost": city.misc_cost,
                "estimated_monthly_cost": estimated_monthly_cost,
            } if city else None,

            "programs": [
                {
                    "id": program.id,
                    "name": program.name,
                    "degree_level": program.degree_level,
                    "field": program.field,
                    "tuition_fee": program.tuition_fee,
                    "application_fee": program.application_fee,
                    "deadline": program.deadline,
                    "requirements": program.requirements,
                    "language": program.language,
                }
                for program in programs
            ],

            "scholarships": [
                {
                    "id": scholarship.id,
                    "name": scholarship.name,
                    "degree_level": scholarship.degree_level,
                    "amount": scholarship.amount,
                    "deadline": scholarship.deadline,
                    "eligibility_criteria": scholarship.eligibility_criteria,
                    "is_combinable": scholarship.is_combinable,
                }
                for scholarship in scholarships
            ],
        })

    return result


# =========================================================
# PROGRAMS AND COUNTRIES
# =========================================================

@router.get("/programs", response_model=list[ProgramOut])
def browse_programs(
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    rows = (
        db.query(Program, University, Country)
        .outerjoin(University, Program.university_id == University.id)
        .outerjoin(Country, University.country_id == Country.id)
        .order_by(Program.name, University.name)
        .all()
    )
    rate_cache: dict[str, tuple[str, float]] = {}
    out: list[ProgramOut] = []
    for program, university, country in rows:
        curr_code = country.currency if country else "USD"
        if curr_code not in rate_cache:
            rate_cache[curr_code] = live_currency_rate(db, curr_code, "BDT")
        src_curr, rate = rate_cache[curr_code]
        out.append(
            ProgramOut(
                id=program.id,
                university_id=program.university_id,
                name=program.name,
                degree_level=program.degree_level,
                field=program.field,
                tuition_fee=program.tuition_fee,
                application_fee=program.application_fee,
                deadline=program.deadline,
                requirements=program.requirements,
                language=program.language,
                last_verified_at=program.last_verified_at,
                university_name=university.name if university else None,
                country_name=country.name if country else None,
                currency=src_curr,
                tuition_fee_bdt=round((program.tuition_fee or 0) * rate, 2),
                application_fee_bdt=round((program.application_fee or 0) * rate, 2),
                exchange_rate_to_bdt=round(rate, 4),
            )
        )
    return out


@router.get("/programs/live-universities")
def browse_live_global_universities(
    name: str | None = Query(default=None, max_length=100),
    country: str | None = Query(default=None, max_length=80),
    _: User = Depends(student_only),
):
    return search_live_universities(name=name, country=country)


@router.post("/programs/sync-live-deadlines")
def sync_all_program_deadlines_for_student(
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    return sync_live_deadlines(db, force=True)


@router.get("/countries", response_model=list[CountryOut])
def browse_countries(
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    return db.query(Country).order_by(Country.name).all()


# =========================================================
# STUDENT SHORTLISTS & APPLICATION ROADMAP
# =========================================================

def _serialize_task(
    task: RoadmapTask,
    program: Program | None = None,
    university: University | None = None,
    holidays_by_date: dict[str, str] | None = None,
) -> RoadmapTaskOut:
    return RoadmapTaskOut(
        id=task.id,
        shortlist_id=task.shortlist_id,
        task_type=task.task_type,
        title=task.title,
        description=task.description,
        due_date=task.due_date,
        offset_days=task.offset_days,
        is_completed=task.is_completed,
        is_custom=task.is_custom,
        created_at=task.created_at,
        program_id=program.id if program else None,
        program_name=program.name if program else None,
        university_name=university.name if university else None,
        program_deadline=program.deadline if program else None,
        holiday_warning=check_date_holiday(task.due_date, holidays_by_date or {}),
    )


def _serialize_shortlist(db: Session, item: StudentShortlist) -> ShortlistOut:
    program = db.get(Program, item.program_id)
    university = db.get(University, program.university_id) if program else None
    country = db.get(Country, university.country_id) if university else None

    if program:
        tasks = generate_roadmap_for_shortlist(db, item, program)
    else:
        tasks = (
            db.query(RoadmapTask)
            .filter(RoadmapTask.shortlist_id == item.id)
            .all()
        )

    tasks_sorted = sorted(
        tasks,
        key=lambda t: (t.due_date is None, t.due_date or "", -t.offset_days, t.id),
    )

    wiki = get_university_wiki_info(university.name if university else None)
    src_curr, rate = live_currency_rate(db, country.currency if country else "USD", "BDT")

    holidays_by_date: dict[str, str] = {}
    all_holidays: list[dict] = []
    if country and country.iso_code:
        years = {date.today().year}
        if program and program.deadline and len(program.deadline) >= 4 and program.deadline[:4].isdigit():
            years.add(int(program.deadline[:4]))
        for t in tasks_sorted:
            if t.due_date and len(t.due_date) >= 4 and t.due_date[:4].isdigit():
                years.add(int(t.due_date[:4]))
        for y in sorted(years):
            h_rows = get_country_holidays(country.iso_code, y)
            all_holidays.extend(h_rows)
            for h in h_rows:
                if h.get("date") and h.get("name"):
                    holidays_by_date[h["date"]] = h["name"]

    today_iso = date.today().isoformat()
    upcoming_holidays = [
        h for h in sorted(all_holidays, key=lambda x: x.get("date") or "")
        if (h.get("date") or "") >= today_iso
    ][:5]

    return ShortlistOut(
        id=item.id,
        student_id=item.student_id,
        program_id=item.program_id,
        status=item.status,
        notes=item.notes,
        reminder_14d_sent=item.reminder_14d_sent,
        reminder_3d_sent=item.reminder_3d_sent,
        created_at=item.created_at,
        program_name=program.name if program else None,
        university_name=university.name if university else None,
        country_name=country.name if country else None,
        country_iso=country.iso_code if country else None,
        degree_level=program.degree_level if program else None,
        deadline=program.deadline if program else None,
        requirements=program.requirements if program else None,
        currency=src_curr,
        tuition_fee=program.tuition_fee if program else None,
        tuition_fee_bdt=round((program.tuition_fee or 0) * rate, 2) if program else None,
        application_fee=program.application_fee if program else None,
        application_fee_bdt=round((program.application_fee or 0) * rate, 2) if program else None,
        university_image_url=wiki.get("thumbnail_url"),
        university_summary=wiki.get("summary"),
        university_website=university.website if university else None,
        deadline_holiday_warning=check_date_holiday(program.deadline if program else None, holidays_by_date),
        upcoming_holidays=upcoming_holidays,
        tasks=[_serialize_task(t, program, university, holidays_by_date) for t in tasks_sorted],
    )


@router.get("/shortlists", response_model=list[ShortlistOut])
def get_shortlists(
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    items = (
        db.query(StudentShortlist)
        .filter(StudentShortlist.student_id == current_user.id)
        .order_by(StudentShortlist.created_at.desc())
        .all()
    )
    result = [_serialize_shortlist(db, item) for item in items]
    db.commit()
    return result


@router.post("/shortlists", response_model=ShortlistOut, status_code=201)
def add_shortlist(
    payload: ShortlistCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    program = db.get(Program, payload.program_id)
    if not program:
        raise HTTPException(status_code=404, detail="Program not found")

    existing = (
        db.query(StudentShortlist)
        .filter(
            StudentShortlist.student_id == current_user.id,
            StudentShortlist.program_id == payload.program_id,
        )
        .first()
    )

    if existing:
        out = _serialize_shortlist(db, existing)
        db.commit()
        return out

    item = StudentShortlist(
        student_id=current_user.id,
        program_id=payload.program_id,
        status=payload.status,
        notes=payload.notes,
    )

    db.add(item)
    db.flush()
    generate_roadmap_for_shortlist(db, item, program)
    db.commit()
    db.refresh(item)

    return _serialize_shortlist(db, item)


@router.patch("/shortlists/{program_id}", response_model=ShortlistOut)
def update_shortlist(
    program_id: int,
    payload: ShortlistUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    item = (
        db.query(StudentShortlist)
        .filter(
            StudentShortlist.student_id == current_user.id,
            StudentShortlist.program_id == program_id,
        )
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Shortlist entry not found")

    if payload.status is not None:
        item.status = payload.status
    if payload.notes is not None:
        item.notes = payload.notes

    db.commit()
    db.refresh(item)
    return _serialize_shortlist(db, item)


@router.delete("/shortlists/{program_id}")
def remove_shortlist(
    program_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    item = (
        db.query(StudentShortlist)
        .filter(
            StudentShortlist.student_id == current_user.id,
            StudentShortlist.program_id == program_id
        )
        .first()
    )

    if item:
        db.delete(item)
        db.commit()

    return {"removed": True}


@router.get("/roadmap", response_model=list[RoadmapTaskOut])
def get_my_roadmap(
    program_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    query = (
        db.query(StudentShortlist)
        .filter(StudentShortlist.student_id == current_user.id)
    )
    if program_id is not None:
        query = query.filter(StudentShortlist.program_id == program_id)

    all_tasks: list[RoadmapTaskOut] = []
    for shortlist in query.all():
        serialized = _serialize_shortlist(db, shortlist)
        all_tasks.extend(serialized.tasks)

    db.commit()
    all_tasks.sort(
        key=lambda t: (t.due_date is None, t.due_date or "", -t.offset_days, t.id)
    )
    return all_tasks


@router.post("/roadmap/tasks", response_model=RoadmapTaskOut, status_code=201)
def create_custom_roadmap_task(
    payload: RoadmapTaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    shortlist = (
        db.query(StudentShortlist)
        .filter(
            StudentShortlist.id == payload.shortlist_id,
            StudentShortlist.student_id == current_user.id,
        )
        .first()
    )
    if not shortlist:
        raise HTTPException(status_code=404, detail="Shortlist entry not found")

    task = RoadmapTask(
        shortlist_id=shortlist.id,
        task_type="custom",
        title=payload.title.strip(),
        description=payload.description,
        due_date=payload.due_date,
        offset_days=0,
        is_completed=False,
        is_custom=True,
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    program = db.get(Program, shortlist.program_id)
    university = db.get(University, program.university_id) if program else None
    return _serialize_task(task, program, university)


@router.patch("/roadmap/tasks/{task_id}", response_model=RoadmapTaskOut)
def update_roadmap_task(
    task_id: int,
    payload: RoadmapTaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    row = (
        db.query(RoadmapTask, StudentShortlist)
        .join(StudentShortlist, RoadmapTask.shortlist_id == StudentShortlist.id)
        .filter(
            RoadmapTask.id == task_id,
            StudentShortlist.student_id == current_user.id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Roadmap task not found")

    task, shortlist = row
    if payload.is_completed is not None:
        task.is_completed = payload.is_completed
    if payload.title is not None:
        task.title = payload.title.strip()
    if payload.description is not None:
        task.description = payload.description
    if payload.due_date is not None:
        task.due_date = payload.due_date

    db.commit()
    db.refresh(task)

    program = db.get(Program, shortlist.program_id)
    university = db.get(University, program.university_id) if program else None
    return _serialize_task(task, program, university)


@router.delete("/roadmap/tasks/{task_id}")
def delete_roadmap_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    row = (
        db.query(RoadmapTask, StudentShortlist)
        .join(StudentShortlist, RoadmapTask.shortlist_id == StudentShortlist.id)
        .filter(
            RoadmapTask.id == task_id,
            StudentShortlist.student_id == current_user.id,
        )
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Roadmap task not found")

    task, _ = row
    db.delete(task)
    db.commit()
    return {"deleted": True}


@router.get("/roadmap/export.ics")
def export_roadmap_ics(
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    shortlists = (
        db.query(StudentShortlist)
        .filter(StudentShortlist.student_id == current_user.id)
        .all()
    )
    entries = []
    for item in shortlists:
        serialized = _serialize_shortlist(db, item)
        entries.append(
            {
                "shortlist_id": serialized.id,
                "program_name": serialized.program_name or f"Program #{serialized.program_id}",
                "university_name": serialized.university_name or "University",
                "deadline": serialized.deadline,
                "status": serialized.status,
                "tasks": [t.model_dump() for t in serialized.tasks],
            }
        )
    db.commit()

    ics_content = generate_roadmap_ics(entries, current_user.name)
    return Response(
        content=ics_content,
        media_type="text/calendar; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="unimap-roadmap.ics"',
        },
    )


@router.post("/roadmap/check-reminders")
def trigger_deadline_reminders(
    simulate_date: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    ref_date = date.fromisoformat(simulate_date) if simulate_date else None
    return check_and_send_deadline_reminders(
        db,
        reference_date=ref_date,
        student_id=current_user.id,
    )


@router.post("/roadmap/sync-live-deadlines")
def sync_shortlist_live_deadlines(
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    program_ids = [
        row.program_id
        for row in db.query(StudentShortlist)
        .filter(StudentShortlist.student_id == current_user.id)
        .all()
    ]
    return sync_live_deadlines(db, program_ids=program_ids, force=True)


# =========================================================
# COUNTRY TIPS
# =========================================================

@router.post("/tips", response_model=CountryTipOut, status_code=201)
def submit_tip(
    payload: CountryTipCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    tip = CountryTip(
        country_id=payload.country_id,
        author_id=current_user.id,
        content=payload.content,
        status="pending"
    )

    db.add(tip)
    db.commit()
    db.refresh(tip)

    return tip


# =========================================================
# ADMISSION OUTCOMES
# =========================================================

@router.post("/outcomes", response_model=AdmissionOutcomeOut, status_code=201)
def submit_outcome(
    payload: AdmissionOutcomeCreate,
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    outcome = AdmissionOutcome(
        **payload.model_dump(),
        status="pending"
    )

    db.add(outcome)
    db.commit()
    db.refresh(outcome)

    return outcome


# =========================================================
# SCHOLARSHIP FINDER WITH ELIGIBILITY MATCH SCORE
# =========================================================

@router.get("/scholarships")
def find_scholarships(
    degree_level: str | None = Query(None),
    work_experience_years: int = Query(0, ge=0),
    strong_academic_record: bool = Query(False),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    scholarships = (
        db.query(Scholarship, Country)
        .join(Country, Scholarship.country_id == Country.id)
        .all()
    )

    results = []

    for scholarship, country in scholarships:
        criteria = (scholarship.eligibility_criteria or "").lower()

        score = 0
        possible_score = 0
        reasons = []

        # Degree-level requirement: 40 points
        if degree_level:
            possible_score += 40

            degree_match = (
                scholarship.degree_level.strip().lower()
                == degree_level.strip().lower()
            )

            if degree_match:
                score += 40
                reasons.append("Degree level matches.")
            else:
                reasons.append("Degree level does not match.")

        # Work-experience requirement: 30 points
        requires_experience = (
            "2+ years" in criteria or "2 years" in criteria
        )

        if requires_experience:
            possible_score += 30

            if work_experience_years >= 2:
                score += 30
                reasons.append("Work experience requirement satisfied.")
            else:
                reasons.append(
                    "At least 2 years of work experience required."
                )

        # Academic-record requirement: 30 points
        requires_academic_record = (
            "strong academic record" in criteria
        )

        if requires_academic_record:
            possible_score += 30

            if strong_academic_record:
                score += 30
                reasons.append("Academic record requirement satisfied.")
            else:
                reasons.append("Strong academic record not confirmed.")

        match_score = (
            round((score / possible_score) * 100)
            if possible_score > 0
            else None
        )

        results.append({
            "id": scholarship.id,
            "name": scholarship.name,
            "country": country.name,
            "currency": country.currency,
            "degree_level": scholarship.degree_level,
            "amount": scholarship.amount,
            "deadline": scholarship.deadline,
            "eligibility_criteria": scholarship.eligibility_criteria,
            "is_combinable": scholarship.is_combinable,
            "match_score": match_score,
            "match_reason": (
                " ".join(reasons)
                if reasons
                else "Select a degree level to calculate a match."
            ),
        })

    results.sort(
        key=lambda item: (
            item["match_score"] is not None,
            item["match_score"] or 0
        ),
        reverse=True
    )

    return results


# =========================================================
# SCHOLARSHIP STACKING
# =========================================================

@router.get("/scholarships/stacking")
def get_scholarship_stacking(
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    scholarships = (
        db.query(Scholarship, Country)
        .join(Country, Scholarship.country_id == Country.id)
        .filter(Scholarship.is_combinable.is_(True))
        .all()
    )

    groups = {}

    for scholarship, country in scholarships:
        key = (country.id, country.currency)

        groups.setdefault(key, []).append({
            "id": scholarship.id,
            "name": scholarship.name,
            "country": country.name,
            "currency": country.currency,
            "amount": float(scholarship.amount or 0),
        })

    stacking_options = []

    for items in groups.values():
        for pair in combinations(items, 2):
            stacking_options.append({
                "scholarships": list(pair),
                "country": pair[0]["country"],
                "currency": pair[0]["currency"],
                "total_amount": sum(
                    item["amount"] for item in pair
                ),
            })

    return {
        "total_combinations": len(stacking_options),
        "combinations": stacking_options,
    }


# =========================================================
# CENTRALIZED APPLICATION VAULT (NO RECOMMENDER EMAIL LINKS)
# =========================================================

@router.get("/vault/documents", response_model=list[VaultDocumentOut])
def list_vault_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    return (
        db.query(VaultDocument)
        .filter(VaultDocument.student_id == current_user.id)
        .order_by(VaultDocument.uploaded_at.desc(), VaultDocument.id.desc())
        .all()
    )


@router.post("/vault/documents", response_model=VaultDocumentOut, status_code=201)
async def upload_vault_document(
    doc_type: str = Form(...),
    title: str = Form(""),
    test_type: str | None = Form(default=None),
    test_date: str | None = Form(default=None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    allowed_doc_types = {
        "transcript",
        "test_score",
        "passport",
        "sop",
        "cv",
        "recommendation_letter",
        "other",
    }
    clean_doc_type = doc_type.strip().lower()
    if clean_doc_type not in allowed_doc_types:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid doc_type. Allowed: {', '.join(sorted(allowed_doc_types))}",
        )

    raw_bytes = await file.read()
    filename = file.filename or f"{clean_doc_type}.pdf"
    inspection = inspect_upload(
        filename=filename,
        data=raw_bytes,
        doc_type=clean_doc_type,
        test_type=test_type,
        test_date=test_date,
    )

    storage_backend, storage_key = store_vault_file(
        current_user.id,
        filename,
        raw_bytes,
        inspection["mime_type"],
    )

    doc = VaultDocument(
        student_id=current_user.id,
        doc_type=clean_doc_type,
        title=title.strip() or filename,
        original_filename=filename,
        storage_backend=storage_backend,
        storage_key=storage_key,
        mime_type=inspection["mime_type"],
        file_extension=inspection["file_extension"],
        file_size_bytes=inspection["file_size_bytes"],
        page_count=inspection["page_count"],
        legibility_status=inspection["legibility_status"],
        legibility_note=inspection["legibility_note"],
        test_type=inspection["test_type"],
        test_date=inspection["test_date"],
        validity_status=inspection["validity_status"],
        validity_note=inspection["validity_note"],
        is_shared=False,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


@router.get("/vault/documents/{doc_id}/signed-url", response_model=SignedUrlOut)
def get_vault_signed_url(
    doc_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    doc = (
        db.query(VaultDocument)
        .filter(
            VaultDocument.id == doc_id,
            VaultDocument.student_id == current_user.id,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Vault document not found")

    token, ttl = create_signed_download_token(doc)
    base = str(request.base_url).rstrip("/")
    return SignedUrlOut(
        doc_id=doc.id,
        signed_url=f"{base}/api/student/vault/download?token={token}",
        expires_in_seconds=ttl,
    )


@router.get("/vault/download")
def download_vault_document_signed(
    token: str = Query(...),
    db: Session = Depends(get_db),
):
    doc_id, student_id = verify_signed_download_token(token)
    doc = (
        db.query(VaultDocument)
        .filter(
            VaultDocument.id == doc_id,
            VaultDocument.student_id == student_id,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Vault document not found")

    data = read_vault_file(doc)
    return Response(
        content=data,
        media_type=doc.mime_type,
        headers={
            "Content-Disposition": f'inline; filename="{doc.original_filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.patch("/vault/documents/{doc_id}/sharing", response_model=VaultDocumentOut)
def update_vault_sharing(
    doc_id: int,
    payload: VaultSharingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    doc = (
        db.query(VaultDocument)
        .filter(
            VaultDocument.id == doc_id,
            VaultDocument.student_id == current_user.id,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Vault document not found")

    doc.is_shared = payload.is_shared
    db.commit()
    db.refresh(doc)
    return doc


@router.delete("/vault/documents/{doc_id}")
def delete_vault_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    doc = (
        db.query(VaultDocument)
        .filter(
            VaultDocument.id == doc_id,
            VaultDocument.student_id == current_user.id,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Vault document not found")

    delete_vault_file(doc)
    db.delete(doc)
    db.commit()
    return {"deleted": True}


@router.get("/vault/readiness", response_model=list[ProgramReadinessOut])
def get_vault_readiness(
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    shortlists = (
        db.query(StudentShortlist)
        .filter(StudentShortlist.student_id == current_user.id)
        .order_by(StudentShortlist.created_at.desc())
        .all()
    )
    results = []
    for item in shortlists:
        program = db.get(Program, item.program_id)
        if not program:
            continue
        results.append(evaluate_program_readiness(db, current_user, program))
    db.commit()
    return results


@router.get("/vault/package/{program_id}.zip")
def download_vault_package(
    program_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    program = db.get(Program, program_id)
    if not program:
        raise HTTPException(status_code=404, detail="Program not found")

    zip_bytes, pkg_name = build_application_package_zip(db, current_user, program)
    db.commit()
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{pkg_name}"',
            "Cache-Control": "no-store",
        },
    )
# =========================================================
# VISA PROOF OF FUNDS
# =========================================================

def _public_rule(rule: ProofOfFundsRule, country: Country) -> ProofOfFundsPublicOut:
    return ProofOfFundsPublicOut(
        id=rule.id,
        country_id=rule.country_id,
        country_name=country.name,
        min_funds_amount=rule.min_funds_amount,
        currency=rule.currency,
        holding_period_months=rule.holding_period_months,
        accepted_sponsors=rule.accepted_sponsors,
        blocked_account_required=rule.blocked_account_required,
        loan_accepted=rule.loan_accepted,
        depreciation_buffer_percent=rule.depreciation_buffer_percent,
        official_source_url=rule.official_source_url,
        last_verified_at=rule.last_verified_at,
    )


@router.get("/proof-of-funds/rules", response_model=list[ProofOfFundsPublicOut])
def list_proof_of_funds_rules(
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    rows = (
        db.query(ProofOfFundsRule, Country)
        .join(Country, ProofOfFundsRule.country_id == Country.id)
        .order_by(Country.name, ProofOfFundsRule.id.desc())
        .all()
    )
    return [_public_rule(rule, country) for rule, country in rows]


@router.get("/proof-of-funds/currencies")
def list_proof_of_funds_currencies(_: User = Depends(student_only)):
    codes, source_name = supported_currency_codes()
    return {
        "provider": "Frankfurter",
        "source": source_name,
        "currencies": sorted(codes),
        "note": (
            "Rates come from the European Central Bank via Frankfurter. "
            "Bangladeshi taka (BDT) is not in that feed; enter those funds in USD or another listed currency."
            if source_name == "frankfurter"
            else "The live currency list could not be loaded. Common Frankfurter currencies are shown instead."
        ),
    }


@router.post("/proof-of-funds/simulate")
def simulate_proof_of_funds(
    payload: ProofOfFundsSimulateIn,
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    country = db.get(Country, payload.country_id)
    if not country:
        raise HTTPException(status_code=404, detail="Destination country not found.")

    candidates = (
        db.query(ProofOfFundsRule)
        .filter(ProofOfFundsRule.country_id == country.id)
        .all()
    )
    rule = select_rule(candidates)
    if not rule:
        raise HTTPException(
            status_code=404,
            detail=f"No proof-of-funds rule has been published for {country.name} yet.",
        )

    program_context = None
    if payload.program_id is not None:
        program = db.get(Program, payload.program_id)
        if not program:
            raise HTTPException(status_code=404, detail="Program not found.")
        university = db.get(University, program.university_id)
        if not university or university.country_id != country.id:
            raise HTTPException(
                status_code=400,
                detail="That program is not in the selected destination country.",
            )
        program_context = {
            "id": program.id,
            "name": program.name,
            "university_name": university.name,
            "tuition_fee": program.tuition_fee,
            "currency": country.currency,
            "note": (
                "Tuition is shown for planning only. The compliance score uses the "
                "visa proof-of-funds rule, not the full program cost."
            ),
        }

    sources = [item.model_dump() for item in payload.sources]
    try:
        rates = prepare_rates(sources, rule.currency)
        baseline = evaluate_scenario(
            rule,
            sources,
            uses_blocked_account=payload.uses_blocked_account,
            rates=rates,
        )
        stress = None
        if payload.stress and (
            payload.stress.currency_fall_percent > 0
            or payload.stress.living_cost_rise_percent > 0
        ):
            stress = evaluate_scenario(
                rule,
                sources,
                uses_blocked_account=payload.uses_blocked_account,
                rates=rates,
                currency_fall_percent=payload.stress.currency_fall_percent,
                living_cost_rise_percent=payload.stress.living_cost_rise_percent,
            )
    except ProofOfFundsError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    return {
        "country_id": country.id,
        "country_name": country.name,
        "rule_id": rule.id,
        "rule": _public_rule(rule, country),
        "program": program_context,
        "baseline": baseline,
        "stress": stress,
        "disclaimer": GUIDANCE_DISCLAIMER,
    }
