from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.dependencies import require_roles
from app.models import (
    User, Country, City, University, Program, Scholarship,
    VisaRule, ProofOfFundsRule, PolicyChange, CountryTip,
    AdmissionOutcome, ChangeLog, ProgramDocumentRule,
)
from app.schemas import (
    UserOut, MentorDecisionRequest,
    CountryCreate, CountryOut,
    CityCreate, CityOut,
    UniversityCreate, UniversityOut,
    ProgramCreate, ProgramOut,
    ScholarshipCreate, ScholarshipOut,
    VisaRuleCreate, VisaRuleOut,
    ProofOfFundsCreate, ProofOfFundsOut,
    PolicyChangeCreate, PolicyChangeOut,
    CountryTipOut, AdmissionOutcomeOut,
    ModerationDecisionRequest, ChangeLogOut,
    ProgramDocumentRuleCreate, ProgramDocumentRuleOut,
)
from app.services.email_service import send_mentor_decision_email
from app.services.alert_service import log_and_alert_changes, alert_policy_change_published
from app.services.roadmap_service import recalculate_roadmap_for_program
from app.services.realtime_university_service import sync_live_deadlines
from app.services.vault_service import ensure_default_rules_for_program

router = APIRouter(prefix="/api/admin", tags=["Admin Panel"])
admin_only = require_roles("admin")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ==============================================================================
# 1. MENTOR APPLICATIONS MANAGEMENT
# ==============================================================================
@router.get("/mentors", response_model=list[UserOut])
def list_mentors(
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    q = db.query(User).filter(User.role == "mentor")
    if status_filter:
        q = q.filter(User.mentor_status == status_filter)
    return q.order_by(User.created_at.desc()).all()


@router.patch("/mentors/{mentor_id}/decision", response_model=UserOut)
def decide_mentor(
    mentor_id: int,
    payload: MentorDecisionRequest,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    mentor = db.query(User).filter(User.id == mentor_id, User.role == "mentor").first()
    if not mentor:
        raise HTTPException(status_code=404, detail="Mentor application not found")

    mentor.mentor_status = payload.decision
    mentor.mentor_review_note = payload.review_note
    db.commit()
    db.refresh(mentor)

    send_mentor_decision_email(mentor.email, mentor.name, payload.decision, payload.review_note)
    return mentor


# ==============================================================================
# 2. REFERENCE DATA CRUD (7 Entities — All update last_verified_at)
# ==============================================================================
# --- COUNTRIES ---
@router.get("/countries", response_model=list[CountryOut])
def list_countries(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(Country).order_by(Country.name).all()


@router.post("/countries", response_model=CountryOut, status_code=201)
def create_country(payload: CountryCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = Country(**payload.model_dump(), last_verified_at=_utcnow())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/countries/{item_id}", response_model=CountryOut)
def update_country(item_id: int, payload: CountryCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(Country, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Country not found")
    for k, v in payload.model_dump().items():
        setattr(obj, k, v)
    obj.last_verified_at = _utcnow()
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/countries/{item_id}")
def delete_country(item_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(Country, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Country not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}


# --- CITIES ---
@router.get("/cities", response_model=list[CityOut])
def list_cities(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(City).order_by(City.name).all()


@router.post("/cities", response_model=CityOut, status_code=201)
def create_city(payload: CityCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = City(**payload.model_dump(), last_verified_at=_utcnow())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/cities/{item_id}", response_model=CityOut)
def update_city(item_id: int, payload: CityCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(City, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="City not found")
    for k, v in payload.model_dump().items():
        setattr(obj, k, v)
    obj.last_verified_at = _utcnow()
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/cities/{item_id}")
def delete_city(item_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(City, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="City not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}


# --- UNIVERSITIES ---
@router.get("/universities", response_model=list[UniversityOut])
def list_universities(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(University).order_by(University.name).all()


@router.post("/universities", response_model=UniversityOut, status_code=201)
def create_university(payload: UniversityCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = University(**payload.model_dump(), last_verified_at=_utcnow())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/universities/{item_id}", response_model=UniversityOut)
def update_university(item_id: int, payload: UniversityCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(University, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="University not found")
    for k, v in payload.model_dump().items():
        setattr(obj, k, v)
    obj.last_verified_at = _utcnow()
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/universities/{item_id}")
def delete_university(item_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(University, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="University not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}


# --- PROGRAMS (Logs deadline/fee/requirement changes & alerts shortlisted students) ---
@router.get("/programs", response_model=list[ProgramOut])
def list_programs(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(Program).order_by(Program.name).all()


@router.post("/programs", response_model=ProgramOut, status_code=201)
def create_program(payload: ProgramCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = Program(**payload.model_dump(), last_verified_at=_utcnow())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/programs/{item_id}", response_model=ProgramOut)
def update_program(
    item_id: int,
    payload: ProgramCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    obj = db.get(Program, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Program not found")

    data = payload.model_dump()
    old_deadline = obj.deadline
    changes = {k: (getattr(obj, k), v) for k, v in data.items()}
    for k, v in data.items():
        setattr(obj, k, v)
    obj.last_verified_at = _utcnow()

    if str(old_deadline) != str(obj.deadline):
        recalculate_roadmap_for_program(db, obj, obj.deadline)

    uni = db.get(University, obj.university_id)
    log_and_alert_changes(
        db,
        entity_type="program",
        entity_id=obj.id,
        changes=changes,
        admin_id=admin.id,
        country_id=uni.country_id if uni else None,
        entity_label=f"Program '{obj.name}'",
    )
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/programs/{item_id}")
def delete_program(item_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(Program, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Program not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}


@router.post("/programs/sync-live-deadlines")
def admin_sync_all_program_deadlines(
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    return sync_live_deadlines(db, force=True, actor_id=admin.id)


# --- SCHOLARSHIPS (Logs deadline/amount/eligibility changes) ---
@router.get("/scholarships", response_model=list[ScholarshipOut])
def list_scholarships(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(Scholarship).order_by(Scholarship.name).all()


@router.post("/scholarships", response_model=ScholarshipOut, status_code=201)
def create_scholarship(payload: ScholarshipCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = Scholarship(**payload.model_dump(), last_verified_at=_utcnow())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/scholarships/{item_id}", response_model=ScholarshipOut)
def update_scholarship(
    item_id: int,
    payload: ScholarshipCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    obj = db.get(Scholarship, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Scholarship not found")

    data = payload.model_dump()
    changes = {k: (getattr(obj, k), v) for k, v in data.items()}
    for k, v in data.items():
        setattr(obj, k, v)
    obj.last_verified_at = _utcnow()

    log_and_alert_changes(
        db,
        entity_type="scholarship",
        entity_id=obj.id,
        changes=changes,
        admin_id=admin.id,
        country_id=obj.country_id,
        entity_label=f"Scholarship '{obj.name}'",
    )
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/scholarships/{item_id}")
def delete_scholarship(item_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(Scholarship, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Scholarship not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}


# --- VISA RULES (Logs requirement changes) ---
@router.get("/visa-rules", response_model=list[VisaRuleOut])
def list_visa_rules(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(VisaRule).order_by(VisaRule.id.desc()).all()


@router.post("/visa-rules", response_model=VisaRuleOut, status_code=201)
def create_visa_rule(payload: VisaRuleCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = VisaRule(**payload.model_dump(), last_verified_at=_utcnow())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/visa-rules/{item_id}", response_model=VisaRuleOut)
def update_visa_rule(
    item_id: int,
    payload: VisaRuleCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    obj = db.get(VisaRule, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Visa rule not found")

    data = payload.model_dump()
    changes = {k: (getattr(obj, k), v) for k, v in data.items()}
    for k, v in data.items():
        setattr(obj, k, v)
    obj.last_verified_at = _utcnow()

    log_and_alert_changes(
        db,
        entity_type="visa_rule",
        entity_id=obj.id,
        changes=changes,
        admin_id=admin.id,
        country_id=obj.country_id,
        entity_label=f"Visa Rule ({obj.visa_type})",
    )
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/visa-rules/{item_id}")
def delete_visa_rule(item_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(VisaRule, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Visa rule not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}


# --- PROOF OF FUNDS RULES (Logs threshold/requirement changes) ---
@router.get("/proof-of-funds", response_model=list[ProofOfFundsOut])
def list_pof(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(ProofOfFundsRule).order_by(ProofOfFundsRule.id.desc()).all()


@router.post("/proof-of-funds", response_model=ProofOfFundsOut, status_code=201)
def create_pof(payload: ProofOfFundsCreate, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = ProofOfFundsRule(**payload.model_dump(), last_verified_at=_utcnow())
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.put("/proof-of-funds/{item_id}", response_model=ProofOfFundsOut)
def update_pof(
    item_id: int,
    payload: ProofOfFundsCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    obj = db.get(ProofOfFundsRule, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Proof-of-funds rule not found")

    data = payload.model_dump()
    changes = {k: (getattr(obj, k), v) for k, v in data.items()}
    for k, v in data.items():
        setattr(obj, k, v)
    obj.last_verified_at = _utcnow()

    log_and_alert_changes(
        db,
        entity_type="proof_of_funds",
        entity_id=obj.id,
        changes=changes,
        admin_id=admin.id,
        country_id=obj.country_id,
        entity_label="Proof-of-Funds Requirement",
    )
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/proof-of-funds/{item_id}")
def delete_pof(item_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(ProofOfFundsRule, item_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Proof-of-funds rule not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}


# ==============================================================================
# 3. MODERATION QUEUES (Policy Changes, Country Tips, Admission Outcomes)
# ==============================================================================
@router.get("/policy-changes", response_model=list[PolicyChangeOut])
def list_policy_changes(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(PolicyChange).order_by(PolicyChange.detected_at.desc()).all()


@router.post("/policy-changes", response_model=PolicyChangeOut, status_code=201)
def create_detected_policy_change(
    payload: PolicyChangeCreate,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    obj = PolicyChange(**payload.model_dump(), status="pending")
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@router.patch("/policy-changes/{policy_id}/review", response_model=PolicyChangeOut)
def review_policy_change(
    policy_id: int,
    payload: ModerationDecisionRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    obj = db.get(PolicyChange, policy_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Policy change not found")
    if payload.status not in ("published", "rejected"):
        raise HTTPException(status_code=400, detail="Status must be 'published' or 'rejected'")

    obj.status = payload.status
    if payload.status == "published":
        obj.published_at = _utcnow()
        alert_policy_change_published(
            db,
            policy_id=obj.id,
            country_id=obj.country_id,
            title=obj.title,
            summary=obj.summary,
            admin_id=admin.id,
        )
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/tips", response_model=list[CountryTipOut])
def list_tips(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(CountryTip).order_by(CountryTip.created_at.desc()).all()


@router.patch("/tips/{tip_id}/moderate", response_model=CountryTipOut)
def moderate_tip(
    tip_id: int,
    payload: ModerationDecisionRequest,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    obj = db.get(CountryTip, tip_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Tip not found")
    obj.status = payload.status
    db.commit()
    db.refresh(obj)
    return obj


@router.get("/outcomes", response_model=list[AdmissionOutcomeOut])
def list_outcomes(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(AdmissionOutcome).order_by(AdmissionOutcome.created_at.desc()).all()


@router.patch("/outcomes/{outcome_id}/moderate", response_model=AdmissionOutcomeOut)
def moderate_outcome(
    outcome_id: int,
    payload: ModerationDecisionRequest,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    obj = db.get(AdmissionOutcome, outcome_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Admission outcome not found")
    obj.status = payload.status
    db.commit()
    db.refresh(obj)
    return obj


@router.delete("/outcomes/{outcome_id}")
def delete_outcome(outcome_id: int, db: Session = Depends(get_db), _: User = Depends(admin_only)):
    obj = db.get(AdmissionOutcome, outcome_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Admission outcome not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}


# ==============================================================================
# 4. AUDIT / CHANGE LOGS
# ==============================================================================
@router.get("/change-logs", response_model=list[ChangeLogOut])
def list_change_logs(db: Session = Depends(get_db), _: User = Depends(admin_only)):
    return db.query(ChangeLog).order_by(ChangeLog.created_at.desc()).limit(200).all()


# ==============================================================================
# 5. PROGRAM DOCUMENT FORMATTING RULES (CENTRALIZED APPLICATION VAULT)
# ==============================================================================
def _serialize_doc_rule(db: Session, rule: ProgramDocumentRule) -> ProgramDocumentRuleOut:
    program = db.get(Program, rule.program_id)
    university = db.get(University, program.university_id) if program else None
    return ProgramDocumentRuleOut(
        id=rule.id,
        program_id=rule.program_id,
        doc_type=rule.doc_type,
        title=rule.title,
        is_required=rule.is_required,
        allowed_format=rule.allowed_format,
        max_size_mb=rule.max_size_mb,
        max_pages=rule.max_pages,
        naming_pattern=rule.naming_pattern,
        last_verified_at=rule.last_verified_at,
        program_name=program.name if program else None,
        university_name=university.name if university else None,
    )


@router.get("/document-rules", response_model=list[ProgramDocumentRuleOut])
def list_document_rules(
    program_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    if program_id is not None:
        program = db.get(Program, program_id)
        if program:
            ensure_default_rules_for_program(db, program)
            db.commit()
    q = db.query(ProgramDocumentRule)
    if program_id is not None:
        q = q.filter(ProgramDocumentRule.program_id == program_id)
    rows = q.order_by(ProgramDocumentRule.program_id, ProgramDocumentRule.id).all()
    return [_serialize_doc_rule(db, r) for r in rows]


@router.post("/document-rules", response_model=ProgramDocumentRuleOut, status_code=201)
def create_or_update_document_rule(
    payload: ProgramDocumentRuleCreate,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    program = db.get(Program, payload.program_id)
    if not program:
        raise HTTPException(status_code=404, detail="Program not found")

    ensure_default_rules_for_program(db, program)
    clean_type = payload.doc_type.strip().lower()
    existing = (
        db.query(ProgramDocumentRule)
        .filter(
            ProgramDocumentRule.program_id == payload.program_id,
            ProgramDocumentRule.doc_type == clean_type,
        )
        .first()
    )
    if existing:
        existing.title = payload.title
        existing.is_required = payload.is_required
        existing.allowed_format = payload.allowed_format
        existing.max_size_mb = payload.max_size_mb
        existing.max_pages = payload.max_pages
        existing.naming_pattern = payload.naming_pattern
        existing.last_verified_at = _utcnow()
        db.commit()
        db.refresh(existing)
        return _serialize_doc_rule(db, existing)

    obj = ProgramDocumentRule(
        program_id=payload.program_id,
        doc_type=clean_type,
        title=payload.title,
        is_required=payload.is_required,
        allowed_format=payload.allowed_format,
        max_size_mb=payload.max_size_mb,
        max_pages=payload.max_pages,
        naming_pattern=payload.naming_pattern,
        last_verified_at=_utcnow(),
    )
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return _serialize_doc_rule(db, obj)


@router.put("/document-rules/{rule_id}", response_model=ProgramDocumentRuleOut)
def update_document_rule(
    rule_id: int,
    payload: ProgramDocumentRuleCreate,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    obj = db.get(ProgramDocumentRule, rule_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Document rule not found")
    obj.program_id = payload.program_id
    obj.doc_type = payload.doc_type.strip().lower()
    obj.title = payload.title
    obj.is_required = payload.is_required
    obj.allowed_format = payload.allowed_format
    obj.max_size_mb = payload.max_size_mb
    obj.max_pages = payload.max_pages
    obj.naming_pattern = payload.naming_pattern
    obj.last_verified_at = _utcnow()
    db.commit()
    db.refresh(obj)
    return _serialize_doc_rule(db, obj)


@router.delete("/document-rules/{rule_id}")
def delete_document_rule(
    rule_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    obj = db.get(ProgramDocumentRule, rule_id)
    if not obj:
        raise HTTPException(status_code=404, detail="Document rule not found")
    db.delete(obj)
    db.commit()
    return {"deleted": True}
