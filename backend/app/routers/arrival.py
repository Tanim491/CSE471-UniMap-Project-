"""Arrival & Pre-departure Guide API (leftover feature 5).

GET    /api/arrival/universities
GET    /api/arrival/universities/{id}              weather, air, time, holidays, city intro, emergency, plugs
GET    /api/arrival/universities/{id}/essentials   nearest banks, SIM shops, pharmacies... (can be slow first time)
GET    /api/arrival/universities/{id}/checklist    my checklist (before the flight + first week)
POST   /api/arrival/universities/{id}/checklist    add my own task
PATCH  /api/arrival/checklist/{item_id}            tick / untick
DELETE /api/arrival/checklist/{item_id}
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import City, University, User
from app.models_arrival import ArrivalChecklistItem
from app.services import arrival_service as arrival

router = APIRouter(prefix="/api/arrival", tags=["Arrival & Pre-departure Guide"])
student_role = require_roles("student")


class ItemIn(BaseModel):
    phase: str = Field("before_flight", pattern="^(before_flight|first_week)$")
    item: str = Field(..., min_length=2, max_length=255)


class ItemUpdate(BaseModel):
    is_done: bool


def load_university(db: Session, university_id: int) -> University:
    university = db.get(University, university_id)
    if university is None:
        raise HTTPException(status_code=404, detail="University not found")
    if university.latitude is None:
        raise HTTPException(status_code=400, detail="This university has no map location yet")
    return university


@router.get("/universities")
def universities(db: Session = Depends(get_db), _: User = Depends(student_role)):
    rows = db.query(University).filter(University.latitude.isnot(None)).order_by(University.name).all()
    return [{"id": u.id, "name": u.name, "city": db.get(City, u.city_id).name if u.city_id else None} for u in rows]


@router.get("/universities/{university_id}")
def guide(university_id: int, db: Session = Depends(get_db), _: User = Depends(student_role)):
    university = load_university(db, university_id)
    city = db.get(City, university.city_id) if university.city_id else None
    code = university.country.iso_code
    return {
        "university": university.name,
        "city": city.name if city else None,
        "country": university.country.name,
        "weather": arrival.weather(university.latitude, university.longitude),
        "air_quality": arrival.air_quality(university.latitude, university.longitude),
        "holidays_next_90_days": arrival.holidays(code),
        "city_intro": arrival.city_intro(city.name) if city else None,
        "emergency_number": arrival.EMERGENCY.get(code, "112"),
        "power_plugs": arrival.PLUGS.get(code),
        "currency": university.country.currency,
        "language": university.country.language,
    }


@router.get("/universities/{university_id}/essentials")
def essentials(university_id: int, db: Session = Depends(get_db), _: User = Depends(student_role)):
    university = load_university(db, university_id)
    return {"university": university.name, "within_km": 3, "essentials": arrival.essentials(db, university),
            "source": "OpenStreetMap"}


def item_out(i: ArrivalChecklistItem) -> dict:
    return {"id": i.id, "phase": i.phase, "item": i.item, "is_done": i.is_done, "is_custom": i.is_custom}


@router.get("/universities/{university_id}/checklist")
def checklist(university_id: int, db: Session = Depends(get_db), student: User = Depends(student_role)):
    university = load_university(db, university_id)
    query = db.query(ArrivalChecklistItem).filter(
        ArrivalChecklistItem.student_id == student.id, ArrivalChecklistItem.university_id == university.id)
    items = query.order_by(ArrivalChecklistItem.id).all()
    if not items:  # first visit: the standard tasks + the country's first official step
        first_week = list(arrival.FIRST_WEEK)
        extra = arrival.FIRST_WEEK_EXTRA.get(university.country.iso_code)
        if extra:
            first_week.insert(0, extra)
        for phase, texts in (("before_flight", arrival.BEFORE_FLIGHT), ("first_week", first_week)):
            for text in texts:
                db.add(ArrivalChecklistItem(student_id=student.id, university_id=university.id, phase=phase, item=text))
        db.commit()
        items = query.order_by(ArrivalChecklistItem.id).all()
    done = sum(1 for i in items if i.is_done)
    return {"university": university.name, "done": done, "total": len(items),
            "percent": round(done / len(items) * 100), "items": [item_out(i) for i in items]}


@router.post("/universities/{university_id}/checklist", status_code=201)
def add_item(university_id: int, body: ItemIn, db: Session = Depends(get_db), student: User = Depends(student_role)):
    university = load_university(db, university_id)
    item = ArrivalChecklistItem(student_id=student.id, university_id=university.id,
                                phase=body.phase, item=body.item, is_custom=True)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item_out(item)


def my_item(db: Session, item_id: int, student: User) -> ArrivalChecklistItem:
    item = db.get(ArrivalChecklistItem, item_id)
    if item is None or item.student_id != student.id:
        raise HTTPException(status_code=404, detail="Checklist item not found")
    return item


@router.patch("/checklist/{item_id}")
def tick(item_id: int, body: ItemUpdate, db: Session = Depends(get_db), student: User = Depends(student_role)):
    item = my_item(db, item_id, student)
    item.is_done = body.is_done
    db.commit()
    return item_out(item)


@router.delete("/checklist/{item_id}")
def delete_item(item_id: int, db: Session = Depends(get_db), student: User = Depends(student_role)):
    db.delete(my_item(db, item_id, student))
    db.commit()
    return {"message": "Removed"}
