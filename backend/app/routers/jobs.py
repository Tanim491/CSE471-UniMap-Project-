"""Part-time Job Finder & Earnings API (All Countries, Real-Time).

GET    /api/jobs/countries   list all destination countries + visa work limits
GET    /api/jobs/search      live local + remote jobs across all countries
GET    /api/jobs/earnings    earnings calculator within visa hours (Frankfurter FX)
GET    /api/jobs/saved       personal job tracker
POST   /api/jobs/saved       save a job
PATCH  /api/jobs/saved/{id}  update status / notes
DELETE /api/jobs/saved/{id}  remove from tracker
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import Country, User
from app.models_jobs import SavedJob
from app.services import cost_service as costs
from app.services import jobs_service as jobs

router = APIRouter(prefix="/api/jobs", tags=["Part-time Jobs"])
student_role = require_roles("student")

WEEKS_PER_YEAR = 40
STATUSES = "^(saved|applied|interview|offer|rejected)$"


class SavedJobIn(BaseModel):
    source: str = Field(..., max_length=60)
    title: str = Field(..., min_length=2, max_length=300)
    company: str | None = Field(None, max_length=200)
    location: str | None = Field(None, max_length=200)
    url: str = Field(..., pattern=r"^https?://", max_length=600)


class SavedJobUpdate(BaseModel):
    status: str = Field(..., pattern=STATUSES)
    notes: str | None = Field(None, max_length=1000)


def load_country(db: Session, iso: str) -> Country:
    country = db.query(Country).filter(Country.iso_code == iso.upper()).first()
    if country is None:
        raise HTTPException(status_code=404, detail="Country not found")
    return country


@router.get("/countries")
def list_job_countries(
    db: Session = Depends(get_db),
    _: User = Depends(student_role),
):
    rows = db.query(Country).order_by(Country.name).all()
    return [
        {
            "iso_code": c.iso_code,
            "name": c.name,
            "currency": c.currency,
            "work_rule": costs.work_rule(c),
        }
        for c in rows
    ]


@router.get("/search")
def search_jobs(
    country: str = Query("ALL", min_length=2, max_length=3),
    city: str | None = Query(None, max_length=80),
    q: str | None = Query(None, max_length=80),
    student_only: bool = True,
    db: Session = Depends(get_db),
    _: User = Depends(student_role),
):
    iso = country.upper()
    if iso == "ALL":
        result = jobs.search("ALL", "All Countries", city, q, student_only)
        return {
            "country": "All Countries",
            "work_rule": None,
            **result,
            "note": "Showing live jobs across all supported countries. Select a specific country for visa work-hour rules.",
        }

    destination = load_country(db, iso)
    result = jobs.search(destination.iso_code, destination.name, city, q, student_only)
    return {
        "country": destination.name,
        "work_rule": costs.work_rule(destination),
        **result,
        "note": "Check that the job fits your visa hours before you apply.",
    }


@router.get("/earnings")
def earnings(
    country: str = Query("DE", min_length=2, max_length=2),
    hours_per_week: float = Query(20, gt=0, le=60),
    hourly_wage: float | None = Query(None, gt=0, le=200),
    currency: str = Query("BDT", min_length=3, max_length=3),
    db: Session = Depends(get_db),
    _: User = Depends(student_role),
):
    destination = load_country(db, country)
    rule = costs.work_rule(destination)
    wage = hourly_wage if hourly_wage is not None else rule["typical_hourly_wage"]
    rate = costs.get_rate(db, destination.currency, currency)

    weekly = hours_per_week * wage
    yearly = weekly * WEEKS_PER_YEAR
    warnings = []
    if hours_per_week > rule["max_hours_per_week"]:
        warnings.append(
            f"{hours_per_week:g} h/week is above the student visa limit of {rule['max_hours_per_week']} h/week."
        )
    return {
        "country": destination.name,
        "local_currency": destination.currency,
        "hours_per_week": hours_per_week,
        "hourly_wage": wage,
        "visa_limit_hours_per_week": rule["max_hours_per_week"],
        "rule": rule["rule"],
        "weekly": costs.money(weekly),
        "monthly": costs.money(yearly / 12),
        "yearly": costs.money(yearly),
        "in_your_currency": {
            "currency": rate["target"],
            "monthly": costs.money((yearly / 12) * rate["rate"]),
            "yearly": costs.money(yearly * rate["rate"]),
        },
        "warnings": warnings,
    }


def job_out(j: SavedJob) -> dict:
    return {
        "id": j.id,
        "source": j.source,
        "title": j.title,
        "company": j.company,
        "location": j.location,
        "url": j.url,
        "status": j.status,
        "notes": j.notes,
        "created_at": j.created_at,
    }


@router.get("/saved")
def my_jobs(db: Session = Depends(get_db), student: User = Depends(student_role)):
    rows = (
        db.query(SavedJob)
        .filter(SavedJob.student_id == student.id)
        .order_by(SavedJob.id.desc())
        .all()
    )
    counts = {
        s: sum(1 for r in rows if r.status == s)
        for s in ("saved", "applied", "interview", "offer", "rejected")
    }
    return {"counts": counts, "jobs": [job_out(j) for j in rows]}


@router.post("/saved", status_code=201)
def save_job(body: SavedJobIn, db: Session = Depends(get_db), student: User = Depends(student_role)):
    job = SavedJob(student_id=student.id, **body.model_dump())
    db.add(job)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="You already saved this job")
    db.refresh(job)
    return job_out(job)


def my_job(db: Session, job_id: int, student: User) -> SavedJob:
    job = db.get(SavedJob, job_id)
    if job is None or job.student_id != student.id:
        raise HTTPException(status_code=404, detail="Saved job not found")
    return job


@router.patch("/saved/{job_id}")
def update_job(
    job_id: int,
    body: SavedJobUpdate,
    db: Session = Depends(get_db),
    student: User = Depends(student_role),
):
    job = my_job(db, job_id, student)
    job.status = body.status
    if body.notes is not None:
        job.notes = body.notes
    db.commit()
    return job_out(job)


@router.delete("/saved/{job_id}")
def delete_job(job_id: int, db: Session = Depends(get_db), student: User = Depends(student_role)):
    db.delete(my_job(db, job_id, student))
    db.commit()
    return {"message": "Removed"}
