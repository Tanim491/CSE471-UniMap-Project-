"""Research Supervisor Finder API (leftover feature 4).

GET    /api/supervisors/universities       universities to choose from
GET    /api/supervisors/search?university_id=1&topic=machine learning
GET    /api/supervisors/email-draft?openalex_id=A..&university_id=1&topic=...
GET    /api/supervisors/contacts           my supervisor list
POST   /api/supervisors/contacts           add a researcher
PATCH  /api/supervisors/contacts/{id}      status: to_contact | emailed | replied | meeting | no_reply
DELETE /api/supervisors/contacts/{id}
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import University, User
from app.models_supervisors import SupervisorContact
from app.services import supervisors_service as finder

router = APIRouter(prefix="/api/supervisors", tags=["Research Supervisor Finder"])
student_role = require_roles("student")


class ContactIn(BaseModel):
    openalex_id: str = Field(..., pattern=r"^A\d+$")
    name: str = Field(..., max_length=200)
    university: str = Field(..., max_length=200)
    topic: str | None = Field(None, max_length=200)


class ContactUpdate(BaseModel):
    status: str = Field(..., pattern="^(to_contact|emailed|replied|meeting|no_reply)$")
    notes: str | None = Field(None, max_length=1000)


def load_university(db: Session, university_id: int) -> University:
    university = db.get(University, university_id)
    if university is None:
        raise HTTPException(status_code=404, detail="University not found")
    return university


@router.get("/universities")
def universities(db: Session = Depends(get_db), _: User = Depends(student_role)):
    return [{"id": u.id, "name": u.name} for u in db.query(University).order_by(University.name)]


@router.get("/search")
def search(
    university_id: int,
    topic: str = Query(..., min_length=3, max_length=100),
    db: Session = Depends(get_db),
    _: User = Depends(student_role),
):
    return finder.find_supervisors(db, load_university(db, university_id).name, topic.strip())


@router.get("/email-draft")
def email_draft(
    name: str = Query(..., max_length=200),
    university_id: int = Query(...),
    topic: str = Query(..., max_length=100),
    paper_title: str | None = Query(None, max_length=400),
    db: Session = Depends(get_db),
    student: User = Depends(student_role),
):
    university = load_university(db, university_id)
    return {"draft": finder.email_draft(name, university.name, topic, paper_title, student.name)}


def contact_out(c: SupervisorContact) -> dict:
    return {"id": c.id, "openalex_id": c.openalex_id, "name": c.name, "university": c.university,
            "topic": c.topic, "status": c.status, "notes": c.notes,
            "profile": f"https://openalex.org/{c.openalex_id}"}


@router.get("/contacts")
def my_contacts(db: Session = Depends(get_db), student: User = Depends(student_role)):
    rows = db.query(SupervisorContact).filter(SupervisorContact.student_id == student.id).order_by(SupervisorContact.id).all()
    return [contact_out(c) for c in rows]


@router.post("/contacts", status_code=201)
def add_contact(body: ContactIn, db: Session = Depends(get_db), student: User = Depends(student_role)):
    contact = SupervisorContact(student_id=student.id, **body.model_dump())
    db.add(contact)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="This researcher is already on your list")
    db.refresh(contact)
    return contact_out(contact)


def my_contact(db: Session, contact_id: int, student: User) -> SupervisorContact:
    contact = db.get(SupervisorContact, contact_id)
    if contact is None or contact.student_id != student.id:
        raise HTTPException(status_code=404, detail="Contact not found")
    return contact


@router.patch("/contacts/{contact_id}")
def update_contact(contact_id: int, body: ContactUpdate, db: Session = Depends(get_db), student: User = Depends(student_role)):
    contact = my_contact(db, contact_id, student)
    contact.status = body.status
    if body.notes is not None:
        contact.notes = body.notes
    db.commit()
    return contact_out(contact)


@router.delete("/contacts/{contact_id}")
def delete_contact(contact_id: int, db: Session = Depends(get_db), student: User = Depends(student_role)):
    db.delete(my_contact(db, contact_id, student))
    db.commit()
    return {"message": "Removed"}
