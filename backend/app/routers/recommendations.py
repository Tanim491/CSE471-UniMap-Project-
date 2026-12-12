"""Personalized Recommendations & Admission Chance API (Module 1, Feature 2) - Kamran.

Flow: the student saves an academic profile -> we find programs in their
preferred countries, at the next degree level, in their field -> each program
is checked against the profile (degree, GPA, IELTS, budget) -> each program
shows the admission rate of past applicants with a similar profile.
"""

import re

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import AcademicProfile, AdmissionOutcome, Country, Program, University, User
from app.schemas import AcademicProfileIn, AnonymousOutcomeIn
from app.services import cost_service as costs

router = APIRouter(prefix="/api/recommendations", tags=["Recommendations & Admission Chance"])
student_only = require_roles("student")

# Which degree a student can apply for next, and the reverse (degree needed before a program)
NEXT_LEVEL = {"HSC": "Bachelors", "Bachelors": "Masters", "Masters": "PhD"}
PREVIOUS_LEVEL = {"Bachelors": "HSC", "Masters": "Bachelors", "PhD": "Masters"}

# "Similar profile" = GPA within 0.25 and IELTS within 0.5 of the student's
GPA_WINDOW = 0.25
IELTS_WINDOW = 0.5
MIN_OUTCOMES = 5  # hide the rate when fewer similar outcomes exist (privacy + accuracy)

# Outcomes counted in statistics (admin moderation uses approved/published)
COUNTED_STATUSES = ("approved", "published")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def get_profile(db: Session, student: User) -> AcademicProfile:
    profile = db.query(AcademicProfile).filter(AcademicProfile.student_id == student.id).first()
    if profile is None:
        raise HTTPException(status_code=404, detail="Save your academic profile first")
    return profile


def profile_out(profile: AcademicProfile) -> dict:
    return {
        "qualification": profile.qualification,
        "gpa": profile.gpa,
        "ielts": profile.ielts,
        "field": profile.field,
        "preferred_countries": profile.preferred_countries.split(","),
        "budget_per_year_eur": profile.budget_per_year_eur,
        "applies_for": NEXT_LEVEL[profile.qualification],
        "updated_at": profile.updated_at,
    }


def min_requirements(program: Program) -> dict:
    """Read the minimum GPA and IELTS from the program's requirement text,
    e.g. "GPA >= 3.2, IELTS 6.5, BSc in CS". None means not stated."""
    text = program.requirements or ""
    gpa = re.search(r"GPA\s*>=?\s*(\d+(?:\.\d+)?)", text, re.IGNORECASE)
    ielts = re.search(r"IELTS\s*(\d+(?:\.\d+)?)", text, re.IGNORECASE)
    return {
        "gpa": float(gpa.group(1)) if gpa else None,
        "ielts": float(ielts.group(1)) if ielts else None,
    }


def check_requirements(profile: AcademicProfile, program: Program) -> dict:
    """Compare the profile with each requirement: required value, your value, met or not."""
    minimum = min_requirements(program)
    checks = [
        {
            "requirement": "Previous degree",
            "required": PREVIOUS_LEVEL.get(program.degree_level, "Not stated"),
            "yours": profile.qualification,
            "met": NEXT_LEVEL[profile.qualification] == program.degree_level,
        },
        {
            "requirement": "Minimum GPA",
            "required": minimum["gpa"] if minimum["gpa"] is not None else "Not stated",
            "yours": profile.gpa,
            "met": minimum["gpa"] is None or profile.gpa >= minimum["gpa"],
        },
        {
            "requirement": "IELTS",
            "required": minimum["ielts"] if minimum["ielts"] is not None else "Not stated",
            "yours": profile.ielts,
            "met": minimum["ielts"] is None or profile.ielts >= minimum["ielts"],
        },
    ]
    return {
        "eligible": all(c["met"] for c in checks),
        "requirements": checks,
        "missing": [c["requirement"] for c in checks if not c["met"]],
    }


def outcome_ielts(outcome: AdmissionOutcome) -> float | None:
    """Outcomes store the test score as text (e.g. "IELTS 7.0"); read the number."""
    match = re.search(r"(\d+(?:\.\d+)?)", outcome.test_score or "")
    return float(match.group(1)) if match else None


def similar_outcomes(db: Session, program_id: int, gpa: float, ielts: float) -> list[AdmissionOutcome]:
    rows = (
        db.query(AdmissionOutcome)
        .filter(
            AdmissionOutcome.program_id == program_id,
            AdmissionOutcome.status.in_(COUNTED_STATUSES),
            AdmissionOutcome.gpa >= gpa - GPA_WINDOW,
            AdmissionOutcome.gpa <= gpa + GPA_WINDOW,
        )
        .all()
    )
    result = []
    for row in rows:
        score = outcome_ielts(row)
        if score is not None and abs(score - ielts) <= IELTS_WINDOW:
            result.append(row)
    return result


def chance_summary(outcomes: list[AdmissionOutcome]) -> dict:
    total = len(outcomes)
    admitted = sum(1 for o in outcomes if o.decision == "admitted")
    if total < MIN_OUTCOMES:
        return {
            "shown": False,
            "similar_outcomes": total,
            "admission_rate_percent": None,
            "message": f"Not enough similar outcomes yet ({total} of {MIN_OUTCOMES} needed)",
        }
    return {
        "shown": True,
        "similar_outcomes": total,
        "admitted": admitted,
        "rejected": total - admitted,
        "admission_rate_percent": round(admitted / total * 100),
        "message": f"{admitted} of {total} similar applicants were admitted",
    }


# ---------------------------------------------------------------------------
# API 2.1: Save (or update) my academic profile  + read it back
# ---------------------------------------------------------------------------
@router.get("/profile")
def read_profile(db: Session = Depends(get_db), student: User = Depends(student_only)):
    return profile_out(get_profile(db, student))


@router.put("/profile")
def save_profile(body: AcademicProfileIn, db: Session = Depends(get_db), student: User = Depends(student_only)):
    codes = [code.strip().upper() for code in body.preferred_countries]
    known = {row.iso_code for row in db.query(Country).filter(Country.iso_code.in_(codes)).all()}
    unknown = [code for code in codes if code not in known]
    if unknown:
        raise HTTPException(status_code=400, detail=f"Unknown country codes: {', '.join(unknown)}")

    profile = db.query(AcademicProfile).filter(AcademicProfile.student_id == student.id).first()
    if profile is None:  # first save -> create, later saves -> update (upsert)
        profile = AcademicProfile(student_id=student.id)
        db.add(profile)
    profile.qualification = body.qualification
    profile.gpa = body.gpa
    profile.ielts = body.ielts
    # use the spelling stored on programs (e.g. "computer science" -> "Computer Science")
    known_field = db.query(Program.field).filter(Program.field.ilike(body.field.strip())).first()
    profile.field = known_field[0] if known_field else body.field.strip()
    profile.preferred_countries = ",".join(codes)
    profile.budget_per_year_eur = body.budget_per_year_eur
    db.commit()
    db.refresh(profile)
    return {"message": "Academic profile saved", "profile": profile_out(profile)}


# ---------------------------------------------------------------------------
# API 2.2: Personalized recommendations
# ---------------------------------------------------------------------------
@router.get("")
def recommendations(
    only_eligible: bool = False,
    db: Session = Depends(get_db),
    student: User = Depends(student_only),
):
    profile = get_profile(db, student)
    codes = profile.preferred_countries.split(",")
    level = NEXT_LEVEL[profile.qualification]

    programs = (
        db.query(Program)
        .join(University, Program.university_id == University.id)
        .join(Country, University.country_id == Country.id)
        .filter(
            Country.iso_code.in_(codes),
            Program.degree_level == level,
            Program.field.ilike(profile.field),  # case-insensitive match
        )
        .all()
    )

    results = []
    for program in programs:
        check = check_requirements(profile, program)
        if only_eligible and not check["eligible"]:
            continue
        net_eur = costs.default_real_net_cost_eur(db, program)
        country = db.get(Country, program.university.country_id)
        results.append({
            "program_id": program.id,
            "program": program.name,
            "university": program.university.name,
            "country": country.name,
            "ranking": program.university.ranking,
            "tuition_fee": program.tuition_fee,
            "local_currency": country.currency,
            "deadline": program.deadline,
            "real_net_cost_year1_eur": net_eur,
            "within_budget": net_eur <= profile.budget_per_year_eur,
            **check,
            "admission_chance": chance_summary(similar_outcomes(db, program.id, profile.gpa, profile.ielts)),
        })

    # eligible first, then within budget, then cheapest
    results.sort(key=lambda r: (not r["eligible"], not r["within_budget"], r["real_net_cost_year1_eur"]))
    return {
        "prefilled_filters": {
            "countries": codes,
            "degree_level": level,
            "field": profile.field,
            "max_real_net_cost_eur": profile.budget_per_year_eur,
        },
        "count": len(results),
        "eligible_count": sum(1 for r in results if r["eligible"]),
        "programs": results,
    }


# ---------------------------------------------------------------------------
# API 2.3: Eligibility check for one program
# ---------------------------------------------------------------------------
@router.get("/programs/{program_id}/eligibility")
def program_eligibility(program_id: int, db: Session = Depends(get_db), student: User = Depends(student_only)):
    profile = get_profile(db, student)
    program = costs.load_program(db, program_id)
    net_eur = costs.default_real_net_cost_eur(db, program)
    return {
        "program_id": program.id,
        "program": program.name,
        "university": program.university.name,
        **check_requirements(profile, program),
        "budget": {
            "your_budget_eur": profile.budget_per_year_eur,
            "real_net_cost_year1_eur": net_eur,
            "within_budget": net_eur <= profile.budget_per_year_eur,
        },
    }


# ---------------------------------------------------------------------------
# API 2.4: Submit an anonymous admission outcome
# ---------------------------------------------------------------------------
@router.post("/outcomes", status_code=201)
def submit_outcome(body: AnonymousOutcomeIn, db: Session = Depends(get_db), _: User = Depends(student_only)):
    program = costs.load_program(db, body.program_id)
    minimum = min_requirements(program)

    # An admit far below the published minimum GPA looks suspicious:
    # it waits for admin review (pending) and is left out of the statistics.
    suspicious = body.admitted and minimum["gpa"] is not None and body.gpa < minimum["gpa"] - 0.5

    outcome = AdmissionOutcome(
        program_id=program.id,  # no student id is stored -> anonymous
        gpa=body.gpa,
        test_score=f"IELTS {body.ielts:g}",
        admission_year=body.year,
        decision="admitted" if body.admitted else "rejected",
        status="pending" if suspicious else "approved",
    )
    db.add(outcome)
    db.commit()
    db.refresh(outcome)
    return {
        "message": "Thank you! Your outcome was shared anonymously.",
        "id": outcome.id,
        "program": f"{program.university.name} - {program.name}",
        "status": outcome.status,
        "counted_in_statistics": not suspicious,
    }


# ---------------------------------------------------------------------------
# API 2.5: Admission chance for similar profiles
# ---------------------------------------------------------------------------
@router.get("/programs/{program_id}/admission-chance")
def admission_chance(
    program_id: int,
    gpa: float | None = Query(None, ge=0, le=4),
    ielts: float | None = Query(None, ge=0, le=9),
    db: Session = Depends(get_db),
    student: User = Depends(student_only),
):
    program = costs.load_program(db, program_id)
    if gpa is None or ielts is None:  # fall back to the saved profile
        profile = get_profile(db, student)
        gpa = profile.gpa if gpa is None else gpa
        ielts = profile.ielts if ielts is None else ielts

    outcomes = similar_outcomes(db, program.id, gpa, ielts)
    summary = chance_summary(outcomes)

    by_year = {}
    for o in outcomes:
        year = by_year.setdefault(o.admission_year, {"year": o.admission_year, "admitted": 0, "rejected": 0})
        year["admitted" if o.decision == "admitted" else "rejected"] += 1

    return {
        "program_id": program.id,
        "program": program.name,
        "university": program.university.name,
        "your_profile": {"gpa": gpa, "ielts": ielts},
        "similar_means": f"GPA ±{GPA_WINDOW}, IELTS ±{IELTS_WINDOW}",
        **summary,
        "by_year": sorted(by_year.values(), key=lambda y: y["year"]) if summary["shown"] else [],
        "note": "Based on anonymous past applicants; not a guarantee of admission.",
    }
