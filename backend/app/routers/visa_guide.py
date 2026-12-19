"""Visa Pathway Guide API (leftover feature 1).

GET  /api/visa-guide                    every destination: do I need a visa? (quick overview)
GET  /api/visa-guide/{iso}              full guide for one destination
GET  /api/visa-guide/{iso}/embassies    the destination's embassy in my country (separate: can be slow)
GET  /api/visa-guide/{iso}/checklist    my visa checklist (created from the admin's document list)
POST /api/visa-guide/{iso}/checklist    add my own step
PATCH/DELETE /api/visa-guide/checklist/{item_id}
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import Country, ProofOfFundsRule, User, VisaRule
from app.models_visa_guide import VisaChecklistItem
from app.services import cost_service
from app.services import visa_guide_service as guide

router = APIRouter(prefix="/api/visa-guide", tags=["Visa Pathway Guide"])
student_only = require_roles("student")

# Steps every student visa has, added after the admin's document list
STANDARD_STEPS = [
    "Book the embassy / visa centre appointment",
    "Pay the visa fee and keep the receipt",
    "Give biometrics (photo and fingerprints)",
    "Collect the passport with the visa",
]


class ChecklistItemIn(BaseModel):
    item: str = Field(..., min_length=2, max_length=255)


class ChecklistUpdate(BaseModel):
    is_done: bool


def load_country(db: Session, iso: str) -> Country:
    country = db.query(Country).filter(Country.iso_code == iso.upper()).first()
    if country is None:
        raise HTTPException(status_code=404, detail="Destination country not found")
    return country


def home_of(student: User, home: str | None) -> str:
    code = guide.country_code(home or student.country_of_residence)
    if code is None:
        raise HTTPException(status_code=400, detail="Set your country of residence, or pass ?home=BD")
    return code


def visa_rule_for(db: Session, country: Country, nationality: str | None) -> VisaRule | None:
    rules = db.query(VisaRule).filter(VisaRule.country_id == country.id).all()
    mine = [r for r in rules if nationality and r.nationality.lower() == nationality.lower()]
    general = [r for r in rules if r.nationality.lower() == "all"]
    return (mine or general or rules or [None])[0]


# ---------------------------------------------------------------------------
# Quick overview of all destinations
# ---------------------------------------------------------------------------
@router.get("")
def overview(home: str | None = Query(None, max_length=60), db: Session = Depends(get_db), student: User = Depends(student_only)):
    code = home_of(student, home)
    result = []
    for country in db.query(Country).order_by(Country.name):
        rule = visa_rule_for(db, country, student.country_of_residence)
        result.append({
            "iso_code": country.iso_code,
            "country": country.name,
            "visa": guide.visa_requirement(code, country.iso_code),
            "student_visa": rule.visa_type if rule else None,
            "processing_time": rule.processing_time if rule else None,
        })
    return {"home_country_code": code, "destinations": result}


# ---------------------------------------------------------------------------
# Full guide for one destination
# ---------------------------------------------------------------------------
@router.get("/{iso}")
def full_guide(iso: str, home: str | None = Query(None, max_length=60),
               db: Session = Depends(get_db), student: User = Depends(student_only)):
    country = load_country(db, iso)
    code = home_of(student, home)
    rule = visa_rule_for(db, country, student.country_of_residence)
    funds = db.query(ProofOfFundsRule).filter(ProofOfFundsRule.country_id == country.id).first()

    return {
        "destination": {"iso_code": country.iso_code, "name": country.name, "currency": country.currency,
                        "language": country.language, "capital": country.capital},
        "home_country_code": code,
        "do_i_need_a_visa": guide.visa_requirement(code, country.iso_code),
        "student_visa": {
            "visa_type": rule.visa_type,
            "processing_time": rule.processing_time,
            "required_documents": [d.strip() for d in (rule.required_documents or "").split(",") if d.strip()],
            "part_time_work": rule.part_time_work_rules,
            "after_graduation": rule.post_study_work_rules,
            "official_source": rule.official_source_url,
            "last_verified_at": rule.last_verified_at,
        } if rule else None,
        "proof_of_funds": {
            "minimum": funds.min_funds_amount,
            "currency": funds.currency,
            "holding_period_months": funds.holding_period_months,
            "blocked_account_required": funds.blocked_account_required,
            "loan_accepted": funds.loan_accepted,
            "official_source": funds.official_source_url,
        } if funds else None,
        "work_while_studying": cost_service.work_rule(country),
        "holidays_next_90_days": {
            "home": guide.holidays(code),  # the embassy is usually closed on these days
            "destination": guide.holidays(country.iso_code),
        },
        "visa_policy": guide.visa_policy_summary(country.name),
        "note": "Guidance only. Always confirm on the official source before you apply.",
    }


# ---------------------------------------------------------------------------
# Embassy / consulate in my country (OpenStreetMap; first call can take ~30 s, then saved 30 days)
# ---------------------------------------------------------------------------
@router.get("/{iso}/embassies")
def embassies(iso: str, home: str | None = Query(None, max_length=60),
              db: Session = Depends(get_db), student: User = Depends(student_only)):
    country = load_country(db, iso)
    code = home_of(student, home)
    return {"home_country_code": code, "embassies": guide.embassies(db, code, country.iso_code, country.name)}


# ---------------------------------------------------------------------------
# My visa checklist
# ---------------------------------------------------------------------------
def item_out(i: VisaChecklistItem) -> dict:
    return {"id": i.id, "item": i.item, "is_done": i.is_done, "is_custom": i.is_custom}


@router.get("/{iso}/checklist")
def my_checklist(iso: str, db: Session = Depends(get_db), student: User = Depends(student_only)):
    country = load_country(db, iso)
    query = db.query(VisaChecklistItem).filter(
        VisaChecklistItem.student_id == student.id, VisaChecklistItem.country_id == country.id)
    items = query.order_by(VisaChecklistItem.id).all()
    if not items:  # first visit: build it from the admin's document list + standard steps
        rule = visa_rule_for(db, country, student.country_of_residence)
        documents = [f"Prepare: {d.strip()}" for d in (rule.required_documents or "").split(",") if d.strip()] if rule else []
        for text in documents + STANDARD_STEPS:
            db.add(VisaChecklistItem(student_id=student.id, country_id=country.id, item=text))
        db.commit()
        items = query.order_by(VisaChecklistItem.id).all()
    done = sum(1 for i in items if i.is_done)
    return {"country": country.name, "done": done, "total": len(items),
            "percent": round(done / len(items) * 100), "items": [item_out(i) for i in items]}


@router.post("/{iso}/checklist", status_code=201)
def add_item(iso: str, body: ChecklistItemIn, db: Session = Depends(get_db), student: User = Depends(student_only)):
    country = load_country(db, iso)
    item = VisaChecklistItem(student_id=student.id, country_id=country.id, item=body.item, is_custom=True)
    db.add(item)
    db.commit()
    db.refresh(item)
    return item_out(item)


def my_item(db: Session, item_id: int, student: User) -> VisaChecklistItem:
    item = db.get(VisaChecklistItem, item_id)
    if item is None or item.student_id != student.id:
        raise HTTPException(status_code=404, detail="Checklist item not found")
    return item


@router.patch("/checklist/{item_id}")
def tick_item(item_id: int, body: ChecklistUpdate, db: Session = Depends(get_db), student: User = Depends(student_only)):
    item = my_item(db, item_id, student)
    item.is_done = body.is_done
    db.commit()
    return item_out(item)


@router.delete("/checklist/{item_id}")
def delete_item(item_id: int, db: Session = Depends(get_db), student: User = Depends(student_only)):
    item = my_item(db, item_id, student)
    db.delete(item)
    db.commit()
    return {"message": "Removed"}
