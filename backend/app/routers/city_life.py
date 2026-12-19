"""City Life Comparison API (Module 1, Feature 4) - Kamran.

Flow: the student opens the city list -> picks 2 to 4 cities -> sees them side
by side (living cost, climate, shops, transport, healthcare near campus, scores)
-> students who live there can add their real monthly costs.
Logic lives in services/city_life_service.py.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import City, CityCostReport, User
from app.schemas import CityCostReportIn
from app.services import city_life_service as life

router = APIRouter(prefix="/api/city-life", tags=["City Life Comparison"])
student_only = require_roles("student")
admin_only = require_roles("admin")


# ---------------------------------------------------------------------------
# API 4.1: All cities with cost and overall score (fast: saved data only)
# ---------------------------------------------------------------------------
@router.get("/cities")
def list_cities(
    currency: str = Query("EUR", min_length=3, max_length=3),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    cities = db.query(City).order_by(City.name).all()
    result = []
    for city in cities:
        p = life.city_profile(db, city, currency, refresh=False)
        result.append({
            "city_id": p["city_id"],
            "city": p["city"],
            "country": p["country"],
            "country_code": p["country_code"],
            "universities": len(p["universities"]),
            "monthly_total": p["living_costs"]["monthly_total"],
            "local_currency": p["local_currency"],
            "monthly_total_in_your_currency": p["living_costs"]["monthly_total_in_your_currency"],
            "your_currency": p["living_costs"]["your_currency"],
            "overall_score": p["scores"]["overall"],
            "has_public_data": p["public_data"] is not None,
        })
    return result


# ---------------------------------------------------------------------------
# API 4.2: One city's full profile (fetches live public data if older than 30 days)
# ---------------------------------------------------------------------------
@router.get("/cities/{city_id}")
def city_detail(
    city_id: int,
    currency: str = Query("EUR", min_length=3, max_length=3),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    return life.city_profile(db, life.load_city(db, city_id), currency)


# ---------------------------------------------------------------------------
# API 4.3: Compare 2 to 4 cities side by side
# ---------------------------------------------------------------------------
@router.get("/compare")
def compare_cities(
    city_ids: str = Query(..., description="Comma-separated city ids, e.g. 1,4,11"),
    currency: str = Query("EUR", min_length=3, max_length=3),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    try:
        ids = list(dict.fromkeys(int(x) for x in city_ids.split(",") if x.strip()))  # unique, in order
    except ValueError:
        raise HTTPException(status_code=400, detail="city_ids must be numbers, e.g. 1,4,11")
    if not 2 <= len(ids) <= 4:
        raise HTTPException(status_code=400, detail="Pick 2 to 4 different cities to compare")

    profiles = [life.city_profile(db, life.load_city(db, cid), currency) for cid in ids]
    return {
        "currency": currency.upper(),
        "cities": profiles,
        "table": life.compare_table(profiles),
    }


# ---------------------------------------------------------------------------
# API 4.4: Add (or update) my real monthly costs in a city
# ---------------------------------------------------------------------------
@router.put("/cities/{city_id}/my-report")
def save_my_report(
    city_id: int,
    body: CityCostReportIn,
    db: Session = Depends(get_db),
    student: User = Depends(student_only),
):
    city = life.load_city(db, city_id)
    report = (
        db.query(CityCostReport)
        .filter(CityCostReport.city_id == city.id, CityCostReport.student_id == student.id)
        .first()
    )
    if report is None:  # one report per student per city: create, later update
        report = CityCostReport(city_id=city.id, student_id=student.id)
        db.add(report)
    report.monthly_rent = body.monthly_rent
    report.monthly_food = body.monthly_food
    report.monthly_transport = body.monthly_transport
    db.commit()
    return {
        "message": f"Thanks! Your costs for {city.name} were saved.",
        "student_reports": life.reports_summary(db, city),
    }


# ---------------------------------------------------------------------------
# API 4.5: Admin - fetch fresh public data for a city now
# ---------------------------------------------------------------------------
@router.post("/cities/{city_id}/refresh")
def refresh_city(city_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    city = life.load_city(db, city_id)
    snapshot = life.get_snapshot(db, city, force=True)
    if snapshot is None:
        raise HTTPException(status_code=503, detail="Public data APIs are unreachable and nothing is saved yet")
    return {"message": f"Public data for {city.name} refreshed", "fetched_at": snapshot.fetched_at, "source": snapshot.source}
