"""Application Decision & Offer Tracker API (Module 3, Feature 4) - Kamran.

Flow: the student applies to programs on their shortlist -> records each
result (waiting, admitted, waitlisted, rejected) with any scholarship offer and
the reply-by date -> compares all admits side by side by REAL NET COST (from the
cost estimator, minus the scholarship offer) -> can share the result
anonymously, which feeds the admission-chance statistics (Module 1, Feature 2).
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import AcademicProfile, AdmissionOutcome, ApplicationDecision, StudentShortlist, User
from app.routers.recommendations import min_requirements
from app.schemas import DecisionIn
from app.services import cost_service as costs

router = APIRouter(prefix="/api/decisions", tags=["Application Decisions & Offers"])
student_only = require_roles("student")

REPLY_SOON_DAYS = 7  # warn when an offer must be answered within 7 days


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def my_shortlist_item(db: Session, student: User, program_id: int) -> StudentShortlist:
    item = (
        db.query(StudentShortlist)
        .filter(StudentShortlist.student_id == student.id, StudentShortlist.program_id == program_id)
        .first()
    )
    if item is None:
        raise HTTPException(status_code=404, detail="Add this program to your shortlist first")
    return item


def my_decision(db: Session, student: User, program_id: int) -> ApplicationDecision | None:
    return (
        db.query(ApplicationDecision)
        .filter(ApplicationDecision.student_id == student.id, ApplicationDecision.program_id == program_id)
        .first()
    )


def days_left(day: str | None) -> int | None:
    """Days from today until a YYYY-MM-DD date (negative = already passed)."""
    if not day:
        return None
    return (date.fromisoformat(day) - date.today()).days


def decision_out(d: ApplicationDecision | None) -> dict | None:
    if d is None:
        return None
    left = days_left(d.reply_by) if d.status == "admitted" else None
    return {
        "status": d.status,
        "decided_on": d.decided_on,
        "reply_by": d.reply_by,
        "reply_days_left": left,
        "reply_soon": left is not None and 0 <= left <= REPLY_SOON_DAYS,
        "scholarship_offer": d.scholarship_offer,
        "notes": d.notes,
        "outcome_shared": d.outcome_shared,
        "updated_at": d.updated_at,
    }


def offer_cost(db: Session, d: ApplicationDecision, currency: str) -> dict:
    """Real net cost of an admit = cost estimator result (shared flat, typical
    part-time work, no other scholarship) minus the scholarship offered."""
    program = d.program
    _, city, country = costs.program_location(db, program)
    part_time = costs.resolve_part_time(country, {"enabled": True})
    result = costs.calculate(db, program, "shared_flat", None, part_time, currency)
    years = result["program"]["years"]
    rate = result["exchange_rate"]["rate"]

    year1_local = result["year_1"]["real_net_cost"] - d.scholarship_offer
    full_local = result["full_program"]["real_net_cost"] - d.scholarship_offer * years
    return {
        "program_id": program.id,
        "program": program.name,
        "university": program.university.name,
        "city": city.name,
        "country": country.name,
        "years": years,
        "local_currency": country.currency,
        "scholarship_offer_per_year": d.scholarship_offer,
        "real_net_cost_year1": costs.money(year1_local),
        "real_net_cost_full_program": costs.money(full_local),
        "your_currency": result["your_currency"],
        "in_your_currency": {
            "real_net_cost_year1": costs.money(year1_local * rate),
            "real_net_cost_full_program": costs.money(full_local * rate),
        },
        "reply_by": d.reply_by,
        "reply_days_left": days_left(d.reply_by),
    }


# ---------------------------------------------------------------------------
# API 5.1: My shortlisted programs with their decisions
# ---------------------------------------------------------------------------
@router.get("")
def list_decisions(db: Session = Depends(get_db), student: User = Depends(student_only)):
    items = (
        db.query(StudentShortlist)
        .filter(StudentShortlist.student_id == student.id)
        .order_by(StudentShortlist.created_at)
        .all()
    )
    rows = []
    for item in items:
        program = item.program
        rows.append({
            "program_id": program.id,
            "program": program.name,
            "university": program.university.name,
            "deadline": program.deadline,
            "shortlist_status": item.status,
            "decision": decision_out(my_decision(db, student, program.id)),
        })

    statuses = [r["decision"]["status"] for r in rows if r["decision"]]
    return {
        "summary": {
            "shortlisted": len(rows),
            "applied": sum(1 for r in rows if r["shortlist_status"] == "applied"),
            **{s: statuses.count(s) for s in ("waiting", "admitted", "waitlisted", "rejected")},
        },
        "programs": rows,
    }


# ---------------------------------------------------------------------------
# API 5.2: Record (or update) the decision for one program
# ---------------------------------------------------------------------------
@router.put("/programs/{program_id}")
def save_decision(
    program_id: int,
    body: DecisionIn,
    db: Session = Depends(get_db),
    student: User = Depends(student_only),
):
    item = my_shortlist_item(db, student, program_id)
    if body.status != "admitted" and (body.reply_by or body.scholarship_offer):
        raise HTTPException(status_code=400, detail="Reply-by date and scholarship offer are only for admits")

    d = my_decision(db, student, program_id)
    if d is None:  # first save -> create, later saves -> update (upsert)
        d = ApplicationDecision(student_id=student.id, program_id=program_id)
        db.add(d)
    if d.outcome_shared and d.status != body.status:
        raise HTTPException(status_code=400, detail="This result was already shared; its status can no longer change")

    d.status = body.status
    d.decided_on = body.decided_on
    d.reply_by = body.reply_by
    d.scholarship_offer = body.scholarship_offer
    d.notes = body.notes
    item.status = "applied"  # a result means the student has applied
    db.commit()
    db.refresh(d)
    return {"message": f"Decision saved: {d.status}", "decision": decision_out(d)}


# ---------------------------------------------------------------------------
# API 5.3: Remove a decision
# ---------------------------------------------------------------------------
@router.delete("/programs/{program_id}")
def delete_decision(program_id: int, db: Session = Depends(get_db), student: User = Depends(student_only)):
    d = my_decision(db, student, program_id)
    if d is None:
        raise HTTPException(status_code=404, detail="No decision saved for this program")
    db.delete(d)
    db.commit()
    return {"message": "Decision removed"}


# ---------------------------------------------------------------------------
# API 5.4: Compare my admits by real net cost
# ---------------------------------------------------------------------------
@router.get("/offers")
def compare_offers(
    currency: str = Query("EUR", min_length=3, max_length=3),
    db: Session = Depends(get_db),
    student: User = Depends(student_only),
):
    admits = (
        db.query(ApplicationDecision)
        .filter(ApplicationDecision.student_id == student.id, ApplicationDecision.status == "admitted")
        .all()
    )
    offers = [offer_cost(db, d, currency) for d in admits]
    offers.sort(key=lambda o: o["in_your_currency"]["real_net_cost_full_program"])

    open_replies = [o for o in offers if o["reply_days_left"] is not None and o["reply_days_left"] >= 0]
    reply_first = min(open_replies, key=lambda o: o["reply_days_left"]) if open_replies else None
    return {
        "currency": currency.upper(),
        "count": len(offers),
        "best_value_program_id": offers[0]["program_id"] if offers else None,
        "reply_first_program_id": reply_first["program_id"] if reply_first else None,
        "offers": offers,
        "note": "Real net cost = tuition + living + one-time costs - scholarship offer - typical part-time earnings.",
    }


# ---------------------------------------------------------------------------
# API 5.5: Share my result anonymously (feeds admission chance, Module 1 Feature 2)
# ---------------------------------------------------------------------------
@router.post("/programs/{program_id}/share", status_code=201)
def share_outcome(program_id: int, db: Session = Depends(get_db), student: User = Depends(student_only)):
    d = my_decision(db, student, program_id)
    if d is None or d.status not in ("admitted", "rejected"):
        raise HTTPException(status_code=400, detail="Only a final result (admitted or rejected) can be shared")
    if d.outcome_shared:
        raise HTTPException(status_code=400, detail="You already shared this result")
    profile = db.query(AcademicProfile).filter(AcademicProfile.student_id == student.id).first()
    if profile is None:
        raise HTTPException(status_code=400, detail="Save your academic profile (Recommendations page) first")

    # Same rule as Recommendations: an admit far below the minimum GPA waits for admin review.
    minimum = min_requirements(d.program)
    suspicious = d.status == "admitted" and minimum["gpa"] is not None and profile.gpa < minimum["gpa"] - 0.5
    year = int(d.decided_on[:4]) if d.decided_on else date.today().year

    db.add(AdmissionOutcome(
        program_id=program_id,  # no student id is stored -> anonymous
        gpa=profile.gpa,
        test_score=f"IELTS {profile.ielts:g}",
        admission_year=year,
        decision=d.status,
        status="pending" if suspicious else "approved",
    ))
    d.outcome_shared = True
    db.commit()
    return {
        "message": "Thank you! Your result was shared anonymously and helps future applicants.",
        "counted_in_statistics": not suspicious,
    }
