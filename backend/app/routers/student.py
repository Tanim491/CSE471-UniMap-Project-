from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import require_roles
from app.models import (
    User, Alert, StudentShortlist, Program, Country, CountryTip, AdmissionOutcome
)
from app.schemas import (
    AlertOut, ShortlistCreate, ShortlistOut, ProgramOut, CountryOut,
    CountryTipCreate, CountryTipOut, AdmissionOutcomeCreate, AdmissionOutcomeOut
)

router = APIRouter(prefix="/api/student", tags=["Student Dashboard"])
student_only = require_roles("student")


@router.get("/alerts", response_model=list[AlertOut])
def get_my_alerts(db: Session = Depends(get_db), current_user: User = Depends(student_only)):
    return (
        db.query(Alert)
        .filter(Alert.user_id == current_user.id)
        .order_by(Alert.created_at.desc())
        .all()
    )


@router.patch("/alerts/{alert_id}/read", response_model=AlertOut)
def mark_alert_read(alert_id: int, db: Session = Depends(get_db), current_user: User = Depends(student_only)):
    alert = db.query(Alert).filter(Alert.id == alert_id, Alert.user_id == current_user.id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.is_read = True
    db.commit()
    db.refresh(alert)
    return alert


@router.get("/programs", response_model=list[ProgramOut])
def browse_programs(db: Session = Depends(get_db), _: User = Depends(student_only)):
    return db.query(Program).order_by(Program.name).all()


@router.get("/countries", response_model=list[CountryOut])
def browse_countries(db: Session = Depends(get_db), _: User = Depends(student_only)):
    return db.query(Country).order_by(Country.name).all()


@router.get("/shortlists", response_model=list[ShortlistOut])
def get_shortlists(db: Session = Depends(get_db), current_user: User = Depends(student_only)):
    return db.query(StudentShortlist).filter(StudentShortlist.student_id == current_user.id).all()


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
    item = StudentShortlist(student_id=current_user.id, program_id=payload.program_id, status=payload.status)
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
        .filter(StudentShortlist.student_id == current_user.id, StudentShortlist.program_id == program_id)
        .first()
    )
    if item:
        db.delete(item)
        db.commit()
    return {"removed": True}


@router.post("/tips", response_model=CountryTipOut, status_code=201)
def submit_tip(
    payload: CountryTipCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    tip = CountryTip(country_id=payload.country_id, author_id=current_user.id, content=payload.content, status="pending")
    db.add(tip)
    db.commit()
    db.refresh(tip)
    return tip


@router.post("/outcomes", response_model=AdmissionOutcomeOut, status_code=201)
def submit_outcome(
    payload: AdmissionOutcomeCreate,
    db: Session = Depends(get_db),
    _: User = Depends(student_only),
):
    outcome = AdmissionOutcome(**payload.model_dump(), status="pending")
    db.add(outcome)
    db.commit()
    db.refresh(outcome)
    return outcome
