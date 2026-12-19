"""Student Housing & Commute API (All Countries, Real-Time).

GET    /api/housing/universities             universities with map locations
GET    /api/housing/universities/{id}        typical rents + OpenStreetMap housing near campus
GET    /api/housing/commute                  walk / bike / car times from an address or lat/lon
GET    /api/housing/saved                    my saved places, compared (shortest & cheapest)
POST   /api/housing/saved                    save a place (calculates and stores commute times)
DELETE /api/housing/saved/{id}               remove saved place
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import City, Country, University, User
from app.models_housing import SavedHousing
from app.services import cost_service as costs
from app.services import housing_service as housing

router = APIRouter(prefix="/api/housing", tags=["Student Housing"])
student_only = require_roles("student")


class SavedHousingIn(BaseModel):
    university_id: int
    name: str = Field(..., min_length=2, max_length=200)
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    monthly_rent: float | None = Field(None, ge=0, le=50000)
    notes: str | None = Field(None, max_length=500)


@router.get("/universities")
def list_housing_universities(
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    rows = (
        db.query(University, City, Country)
        .outerjoin(City, University.city_id == City.id)
        .join(Country, University.country_id == Country.id)
        .filter(University.latitude.isnot(None), University.longitude.isnot(None))
        .order_by(Country.name, University.name)
        .all()
    )
    return [
        {
            "id": u.id,
            "name": u.name,
            "city": c.name if c else None,
            "country": co.name,
            "currency": co.currency,
            "latitude": u.latitude,
            "longitude": u.longitude,
        }
        for u, c, co in rows
    ]


@router.get("/universities/{university_id}")
def get_university_housing(
    university_id: int,
    currency: str = Query("BDT", min_length=3, max_length=3),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    university = housing.campus(db, university_id)
    city = db.get(City, university.city_id) if university.city_id else None
    local = university.country.currency
    rate = costs.get_rate(db, local, currency)["rate"]

    rents = []
    if city:
        for style in ("dorm", "shared_flat", "studio"):
            rent = costs.living_costs(city, style)["items"][0]
            rents.append({
                "style": style,
                "label": rent["note"],
                "monthly": rent["monthly"],
                "monthly_in_your_currency": costs.money(rent["monthly"] * rate),
            })

    return {
        "university": {
            "id": university.id,
            "name": university.name,
            "country": university.country.name,
            "latitude": university.latitude,
            "longitude": university.longitude,
        },
        "city": city.name if city else None,
        "local_currency": local,
        "your_currency": currency.upper(),
        "typical_rent": rents,
        "student_housing": housing.housing_near(db, university),
        "source": "OpenStreetMap (dormitories and university residences within 3 km)",
    }


@router.get("/commute")
def commute_to_campus(
    university_id: int,
    address: str | None = Query(None, min_length=3, max_length=200),
    lat: float | None = Query(None, ge=-90, le=90),
    lon: float | None = Query(None, ge=-180, le=180),
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    university = housing.campus(db, university_id)
    if address:
        place = housing.geocode(address, university)
    elif lat is not None and lon is not None:
        place = {"name": "Selected point", "latitude": lat, "longitude": lon}
    else:
        raise HTTPException(status_code=400, detail="Provide an address or lat/lon coordinates")

    return {
        "from": place,
        "to": university.name,
        "straight_line_km": housing.distance_km(
            place["latitude"], place["longitude"],
            university.latitude, university.longitude,
        ),
        "routes": housing.commute(place["latitude"], place["longitude"], university),
        "source": "OpenStreetMap routing (routing.openstreetmap.de)",
    }


def saved_out(s: SavedHousing, university: University) -> dict:
    return {
        "id": s.id,
        "university": university.name,
        "name": s.name,
        "monthly_rent": s.monthly_rent,
        "currency": university.country.currency,
        "walk_minutes": s.walk_minutes,
        "bike_minutes": s.bike_minutes,
        "car_minutes": s.car_minutes,
        "notes": s.notes,
        "map": f"https://www.openstreetmap.org/?mlat={s.latitude}&mlon={s.longitude}#map=18/{s.latitude}/{s.longitude}",
    }


@router.get("/saved")
def my_saved_housing(db: Session = Depends(get_db), student: User = Depends(student_only)):
    rows = (
        db.query(SavedHousing)
        .filter(SavedHousing.student_id == student.id)
        .order_by(SavedHousing.id)
        .all()
    )
    items = [saved_out(s, db.get(University, s.university_id)) for s in rows]
    with_bike = [i for i in items if i["bike_minutes"] is not None]
    with_rent = [i for i in items if i["monthly_rent"] is not None]
    return {
        "items": items,
        "shortest_commute_id": min(with_bike, key=lambda i: i["bike_minutes"])["id"] if with_bike else None,
        "cheapest_id": min(with_rent, key=lambda i: i["monthly_rent"])["id"] if with_rent else None,
    }


@router.post("/saved", status_code=201)
def save_housing_place(
    body: SavedHousingIn,
    db: Session = Depends(get_db),
    student: User = Depends(student_only),
):
    university = housing.campus(db, body.university_id)
    routes = housing.commute(body.latitude, body.longitude, university)
    place = SavedHousing(
        student_id=student.id,
        university_id=university.id,
        name=body.name,
        latitude=body.latitude,
        longitude=body.longitude,
        monthly_rent=body.monthly_rent,
        notes=body.notes,
        walk_minutes=routes["walk"]["minutes"] if routes["walk"] else None,
        bike_minutes=routes["bike"]["minutes"] if routes["bike"] else None,
        car_minutes=routes["car"]["minutes"] if routes["car"] else None,
    )
    db.add(place)
    db.commit()
    db.refresh(place)
    return saved_out(place, university)


@router.delete("/saved/{saved_id}")
def delete_housing_place(
    saved_id: int,
    db: Session = Depends(get_db),
    student: User = Depends(student_only),
):
    place = db.get(SavedHousing, saved_id)
    if place is None or place.student_id != student.id:
        raise HTTPException(status_code=404, detail="Saved place not found")
    db.delete(place)
    db.commit()
    return {"message": "Removed"}
