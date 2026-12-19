"""Real Net Cost Estimator API (Module 2, Feature 1) - Kamran.

All routes need a logged-in student (JWT). The maths lives in
app/services/cost_service.py; these routes only load data, check
ownership, save, and return the result.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import City, CostEstimate, Program, Scholarship, User
from app.schemas import EstimateCreate, EstimateUpdate
from app.services import cost_service as costs

router = APIRouter(prefix="/api/cost", tags=["Real Net Cost Estimator"])
student_only = require_roles("student")


def owned_estimate(db: Session, estimate_id: int, student: User) -> CostEstimate:
    """Load an estimate and make sure it belongs to the logged-in student."""
    estimate = db.get(CostEstimate, estimate_id)
    if estimate is None or estimate.student_id != student.id:
        # 404 (not 403) so students cannot find out which ids exist
        raise HTTPException(status_code=404, detail="Estimate not found")
    return estimate


def part_time_of(estimate: CostEstimate) -> dict:
    return {
        "enabled": estimate.part_time_enabled,
        "hours_per_week": estimate.hours_per_week,
        "hourly_wage": estimate.hourly_wage,
        "working_weeks": estimate.working_weeks,
    }


def run_estimate(db: Session, estimate: CostEstimate) -> dict:
    """Recalculate a saved estimate and refresh its cached totals."""
    result = costs.calculate(
        db, estimate.program, estimate.living_style, estimate.scholarship, part_time_of(estimate), estimate.currency
    )
    estimate.total_cost_year1 = result["year_1"]["total_cost"]
    estimate.real_net_cost_year1 = result["year_1"]["real_net_cost"]
    return result


# ---------------------------------------------------------------------------
# API 3.1: City living costs
# ---------------------------------------------------------------------------
@router.get("/cities/{city_id}/living-costs")
def city_living_costs(
    city_id: int,
    living_style: str = Query("shared_flat", pattern="^(shared_flat|studio|dorm)$"),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    city = db.get(City, city_id)
    if city is None:
        raise HTTPException(status_code=404, detail="City not found")
    return costs.living_costs(city, living_style)


# ---------------------------------------------------------------------------
# API 3.2: Live exchange rate (Frankfurter, cached in the database)
# ---------------------------------------------------------------------------
@router.get("/exchange-rate")
def exchange_rate(
    base: str = Query("EUR", min_length=3, max_length=3),
    target: str = Query("BDT", min_length=3, max_length=3),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    return costs.get_rate(db, base, target)


# ---------------------------------------------------------------------------
# Form options for the estimator page: scholarships of the program's
# country and the typical part-time values.
# ---------------------------------------------------------------------------
@router.get("/programs/{program_id}/options")
def estimator_options(program_id: int, db: Session = Depends(get_db), _: User = Depends(student_only)):
    program = costs.load_program(db, program_id)
    university, city, country = costs.program_location(db, program)
    scholarships = (
        db.query(Scholarship)
        .filter(Scholarship.country_id == country.id)
        .order_by(Scholarship.amount.desc())
        .all()
    )
    return {
        "program_id": program.id,
        "city_id": city.id,
        "city": city.name,
        "country": country.name,
        "local_currency": country.currency,
        "years": costs.program_years(program, country),
        "work_rule": costs.work_rule(country),
        "scholarships": [
            {"id": s.id, "name": s.name, "amount": s.amount, "degree_level": s.degree_level}
            for s in scholarships
        ],
    }


# ---------------------------------------------------------------------------
# Real net cost of every program with the default inputs (shared flat,
# no scholarship, typical part-time work). Used by the Discover list, the
# map and the compare table, so each card can show its real yearly price.
# ---------------------------------------------------------------------------
@router.get("/programs/net-costs")
def program_net_costs(db: Session = Depends(get_db), _: User = Depends(student_only)):
    eur_to_bdt = costs.get_rate(db, "EUR", "BDT")["rate"]
    out = []
    for program in db.query(Program).all():
        _, _, country = costs.program_location(db, program)
        part_time = costs.resolve_part_time(country, {"enabled": True})
        result = costs.calculate(db, program, "shared_flat", None, part_time, "EUR")
        net_eur = result["year_1"]["in_your_currency"]["real_net_cost"]
        out.append({
            "program_id": program.id,
            "local_currency": result["local_currency"],
            "years": result["program"]["years"],
            "real_net_cost_local": result["year_1"]["real_net_cost"],
            "real_net_cost_eur": net_eur,
            "real_net_cost_bdt": costs.money(net_eur * eur_to_bdt),
        })
    return out


# ---------------------------------------------------------------------------
# My saved estimates (newest first)
# ---------------------------------------------------------------------------
@router.get("/estimates")
def list_estimates(db: Session = Depends(get_db), student: User = Depends(student_only)):
    rows = (
        db.query(CostEstimate)
        .filter(CostEstimate.student_id == student.id)
        .order_by(CostEstimate.updated_at.desc())
        .all()
    )
    return [
        {
            "id": e.id,
            "program_id": e.program_id,
            "program": e.program.name,
            "university": e.program.university.name,
            "currency": e.currency,
            "total_cost_year1": e.total_cost_year1,
            "real_net_cost_year1": e.real_net_cost_year1,
            "updated_at": e.updated_at,
        }
        for e in rows
    ]


# ---------------------------------------------------------------------------
# API 3.3: Calculate & save an estimate
# ---------------------------------------------------------------------------
@router.post("/estimates", status_code=201)
def create_estimate(body: EstimateCreate, db: Session = Depends(get_db), student: User = Depends(student_only)):
    program = costs.load_program(db, body.program_id)
    _, _, country = costs.program_location(db, program)
    part_time = costs.resolve_part_time(country, body.part_time.model_dump())

    estimate = CostEstimate(
        student_id=student.id,
        program_id=program.id,
        scholarship=costs.load_scholarship(db, body.scholarship_id, country),
        living_style=body.living_style,
        currency=body.currency.upper(),
        part_time_enabled=part_time["enabled"],
        hours_per_week=part_time["hours_per_week"],
        hourly_wage=part_time["hourly_wage"],
        working_weeks=part_time["working_weeks"],
    )
    estimate.program = program
    result = run_estimate(db, estimate)  # raises 400/404 before anything is saved
    db.add(estimate)
    db.commit()
    db.refresh(estimate)
    return {"message": "Estimate saved", "estimate_id": estimate.id, **result}


# ---------------------------------------------------------------------------
# API 3.4: Detailed cost breakdown of a saved estimate
# ---------------------------------------------------------------------------
@router.get("/estimates/{estimate_id}")
def estimate_breakdown(estimate_id: int, db: Session = Depends(get_db), student: User = Depends(student_only)):
    estimate = owned_estimate(db, estimate_id, student)
    result = run_estimate(db, estimate)
    _, city, country = costs.program_location(db, estimate.program)
    one_time = costs.one_time_items(db, estimate.program, country)
    db.commit()  # saves the refreshed cached totals
    return {
        "estimate_id": estimate.id,
        **result,
        "monthly_living_costs": costs.living_costs(city, estimate.living_style),
        "one_time_cost_items": one_time,
        "part_time_rule": costs.work_rule(country),
        "hidden_costs": costs.hidden_costs(one_time, city),
    }


# ---------------------------------------------------------------------------
# API 3.5: Recalculate a saved estimate after the student changes inputs
# ---------------------------------------------------------------------------
@router.put("/estimates/{estimate_id}")
def update_estimate(
    estimate_id: int,
    body: EstimateUpdate,
    db: Session = Depends(get_db),
    student: User = Depends(student_only),
):
    estimate = owned_estimate(db, estimate_id, student)
    _, _, country = costs.program_location(db, estimate.program)

    if body.currency:
        estimate.currency = body.currency.upper()
    if body.living_style:
        estimate.living_style = body.living_style
    if body.remove_scholarship:
        estimate.scholarship = None
    elif body.scholarship_id is not None:
        estimate.scholarship = costs.load_scholarship(db, body.scholarship_id, country)
    if body.part_time is not None:
        part_time = costs.resolve_part_time(country, body.part_time.model_dump(), current=part_time_of(estimate))
        estimate.part_time_enabled = part_time["enabled"]
        estimate.hours_per_week = part_time["hours_per_week"]
        estimate.hourly_wage = part_time["hourly_wage"]
        estimate.working_weeks = part_time["working_weeks"]

    try:
        result = run_estimate(db, estimate)
    except HTTPException:
        db.rollback()  # e.g. unknown currency: keep the saved estimate unchanged
        raise
    db.commit()
    return {"message": "Estimate recalculated", "estimate_id": estimate.id, **result}
