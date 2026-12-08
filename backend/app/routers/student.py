
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database import get_db
from app.dependencies import require_roles
from app.models import (
    User,
    Alert,
    StudentShortlist,
    Program,
    University,
    Country,
    City,
    Scholarship,
    CountryTip,
    AdmissionOutcome,
)
from app.schemas import (
    AlertOut,
    ShortlistCreate,
    ShortlistOut,
    ProgramOut,
    CountryOut,
    CountryTipCreate,
    CountryTipOut,
    AdmissionOutcomeCreate,
    AdmissionOutcomeOut,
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
    return db.query(Program).order_by(Program.name).all()


@router.get("/countries", response_model=list[CountryOut])
def browse_countries(
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    return db.query(Country).order_by(Country.name).all()


# =========================================================
# STUDENT SHORTLISTS
# =========================================================

@router.get("/shortlists", response_model=list[ShortlistOut])
def get_shortlists(
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    return (
        db.query(StudentShortlist)
        .filter(StudentShortlist.student_id == current_user.id)
        .all()
    )


@router.post("/shortlists", response_model=ShortlistOut, status_code=201)
def add_shortlist(
    payload: ShortlistCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    existing = (
        db.query(StudentShortlist)
        .filter(
            StudentShortlist.student_id == current_user.id,
            StudentShortlist.program_id == payload.program_id,
        )
        .first()
    )

    if existing:
        return existing

    item = StudentShortlist(
        student_id=current_user.id,
        program_id=payload.program_id,
        status=payload.status
    )

    db.add(item)
    db.commit()
    db.refresh(item)

    return item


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
