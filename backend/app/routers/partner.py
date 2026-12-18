from datetime import datetime, timezone
from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import (
    Alert,
    CommissionInvoice,
    PartnerAgency,
    PartnerInquiry,
    PartnerInquiryMessage,
    PartnerService,
    User,
)
from app.schemas import (
    CommissionInvoiceOut,
    PartnerAgencyOut,
    PartnerAnalyticsOut,
    PartnerInquiryOut,
    PartnerInquiryStatusUpdate,
    PartnerMessageCreate,
    PartnerProfileUpdate,
    PartnerServiceCreate,
    PartnerServiceOut,
)
from app.services.email_service import send_partner_inquiry_email
from app.services.partner_service import (
    compute_agency_analytics,
    ensure_commission_invoice_for_inquiry,
    serialize_agency,
    serialize_inquiry,
    serialize_invoice,
    serialize_service,
)

router = APIRouter(prefix="/api/partner", tags=["Partner Agency Portal"])
partner_only = require_roles("partner")

PARTNER_DOCS_DIR = Path(__file__).resolve().parents[2] / "partner_docs"
ALLOWED_DOC_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}
MAX_DOC_BYTES = 10 * 1024 * 1024

ALLOWED_PIPELINE_TRANSITIONS: dict[str, set[str]] = {
    "New": {"Contacted", "Booked", "Lost"},
    "Contacted": {"Booked", "Lost"},
    "Booked": {"Completed", "Lost"},
    "Completed": set(),
    "Lost": {"Contacted"},
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _get_partner_agency(db: Session, user: User) -> PartnerAgency:
    agency = db.query(PartnerAgency).filter(PartnerAgency.user_id == user.id).first()
    if not agency:
        raise HTTPException(status_code=404, detail="Partner agency profile not found.")
    return agency


def _require_verified_agency(db: Session, user: User) -> PartnerAgency:
    agency = _get_partner_agency(db, user)
    if agency.verification_status != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Only verified agencies can publish or activate services "
                f"(current status: {agency.verification_status})."
            ),
        )
    return agency


# ==============================================================================
# 1. PARTNER BUSINESS PROFILE & SUPPORTING DOCUMENT
# ==============================================================================
@router.get("/profile", response_model=PartnerAgencyOut)
def get_my_agency_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    return serialize_agency(db, agency)


@router.put("/profile", response_model=PartnerAgencyOut)
def update_my_agency_profile(
    payload: PartnerProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    agency.business_name = payload.business_name.strip()
    agency.categories = payload.categories.strip()
    agency.contact_email = payload.contact_email.lower()
    agency.contact_phone = payload.contact_phone.strip()
    agency.website = payload.website.strip() if payload.website else None
    agency.service_areas = payload.service_areas.strip()
    agency.description = payload.description.strip() if payload.description else None
    if payload.supporting_document_url is not None:
        agency.supporting_document_url = payload.supporting_document_url.strip() or None
    if payload.supporting_document_name is not None:
        agency.supporting_document_name = payload.supporting_document_name.strip() or None

    # Allow rejected agencies that update their profile to re-enter pending review
    if agency.verification_status == "rejected":
        agency.verification_status = "pending"
        agency.verification_note = None

    agency.updated_at = _utcnow()
    db.commit()
    db.refresh(agency)
    return serialize_agency(db, agency)


@router.post("/profile/document", response_model=PartnerAgencyOut)
async def upload_supporting_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    filename = Path(file.filename or "document.pdf").name
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_DOC_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported document type. Upload PDF, PNG, or JPG.",
        )

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw) > MAX_DOC_BYTES:
        raise HTTPException(status_code=400, detail="Document exceeds 10 MB limit.")

    agency_dir = PARTNER_DOCS_DIR / str(agency.id)
    agency_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    dest = agency_dir / stored_name
    dest.write_bytes(raw)

    agency.supporting_document_name = filename
    agency.supporting_document_path = str(dest)
    agency.updated_at = _utcnow()
    db.commit()
    db.refresh(agency)
    return serialize_agency(db, agency)


@router.get("/profile/document")
def download_my_supporting_document(
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    if not agency.supporting_document_path:
        raise HTTPException(status_code=404, detail="No uploaded supporting document found.")
    path = Path(agency.supporting_document_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Supporting document file is missing on disk.")
    return FileResponse(path, filename=agency.supporting_document_name or path.name)


# ==============================================================================
# 2. PARTNER SERVICES MANAGEMENT (Verified Agencies Only)
# ==============================================================================
@router.get("/services", response_model=list[PartnerServiceOut])
def list_my_services(
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    rows = (
        db.query(PartnerService)
        .filter(PartnerService.agency_id == agency.id)
        .order_by(PartnerService.created_at.desc())
        .all()
    )
    return [serialize_service(db, s) for s in rows]


@router.post("/services", response_model=PartnerServiceOut, status_code=status.HTTP_201_CREATED)
def create_partner_service(
    payload: PartnerServiceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _require_verified_agency(db, current_user)
    service = PartnerService(
        agency_id=agency.id,
        title=payload.title.strip(),
        category=payload.category.strip(),
        destination_country=payload.destination_country.strip(),
        description=payload.description.strip(),
        price_usd=round(float(payload.price_usd), 2),
        duration_label=payload.duration_label.strip() if payload.duration_label else None,
        deliverables=payload.deliverables.strip() if payload.deliverables else None,
        is_active=payload.is_active,
        is_sponsored=payload.is_sponsored,
        sponsored_label=(payload.sponsored_label or "Sponsored").strip() if payload.is_sponsored else None,
        moderation_status="approved",
    )
    db.add(service)
    db.commit()
    db.refresh(service)
    return serialize_service(db, service)


@router.put("/services/{service_id}", response_model=PartnerServiceOut)
def update_partner_service(
    service_id: int,
    payload: PartnerServiceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _require_verified_agency(db, current_user)
    service = (
        db.query(PartnerService)
        .filter(PartnerService.id == service_id, PartnerService.agency_id == agency.id)
        .first()
    )
    if not service:
        raise HTTPException(status_code=404, detail="Service not found.")
    if service.moderation_status == "removed":
        raise HTTPException(status_code=400, detail="Removed services cannot be edited.")

    service.title = payload.title.strip()
    service.category = payload.category.strip()
    service.destination_country = payload.destination_country.strip()
    service.description = payload.description.strip()
    service.price_usd = round(float(payload.price_usd), 2)
    service.duration_label = payload.duration_label.strip() if payload.duration_label else None
    service.deliverables = payload.deliverables.strip() if payload.deliverables else None
    service.is_active = payload.is_active
    service.is_sponsored = payload.is_sponsored
    service.sponsored_label = (payload.sponsored_label or "Sponsored").strip() if payload.is_sponsored else None
    service.updated_at = _utcnow()

    db.commit()
    db.refresh(service)
    return serialize_service(db, service)


@router.patch("/services/{service_id}/toggle", response_model=PartnerServiceOut)
def toggle_partner_service(
    service_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    service = (
        db.query(PartnerService)
        .filter(PartnerService.id == service_id, PartnerService.agency_id == agency.id)
        .first()
    )
    if not service:
        raise HTTPException(status_code=404, detail="Service not found.")

    if not service.is_active and agency.verification_status != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified agencies can activate services.",
        )
    if not service.is_active and service.moderation_status == "removed":
        raise HTTPException(status_code=400, detail="This service was removed by an admin.")

    service.is_active = not service.is_active
    service.updated_at = _utcnow()
    db.commit()
    db.refresh(service)
    return serialize_service(db, service)


# ==============================================================================
# 3. LEAD PIPELINE, IN-PLATFORM MESSAGING & COMMISSION TRIGGER
# ==============================================================================
@router.get("/inquiries", response_model=list[PartnerInquiryOut])
def list_agency_inquiries(
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    q = db.query(PartnerInquiry).filter(PartnerInquiry.agency_id == agency.id)
    if status_filter:
        q = q.filter(PartnerInquiry.status == status_filter)
    rows = q.order_by(PartnerInquiry.updated_at.desc()).all()
    return [serialize_inquiry(db, inq, viewer_role="partner") for inq in rows]


@router.patch("/inquiries/{inquiry_id}/status", response_model=PartnerInquiryOut)
def update_lead_status(
    inquiry_id: int,
    payload: PartnerInquiryStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    inquiry = (
        db.query(PartnerInquiry)
        .filter(PartnerInquiry.id == inquiry_id, PartnerInquiry.agency_id == agency.id)
        .first()
    )
    if not inquiry:
        raise HTTPException(status_code=404, detail="Inquiry not found.")

    target = payload.status
    if target == inquiry.status:
        return serialize_inquiry(db, inquiry, viewer_role="partner")

    allowed = ALLOWED_PIPELINE_TRANSITIONS.get(inquiry.status, set())
    if target not in allowed:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot move lead from '{inquiry.status}' to '{target}'. Allowed: {', '.join(sorted(allowed)) or 'none'}.",
        )

    now = _utcnow()
    inquiry.status = target
    if target == "Booked" and not inquiry.booked_at:
        inquiry.booked_at = now
    if target == "Completed":
        if not inquiry.booked_at:
            inquiry.booked_at = now
        inquiry.completed_at = now
        invoice = ensure_commission_invoice_for_inquiry(db, inquiry)
    else:
        invoice = None

    inquiry.updated_at = now

    student = db.get(User, inquiry.student_id)
    service = db.get(PartnerService, inquiry.service_id)
    svc_title = service.title if service else "service"
    if student:
        alert_msg = (
            f"{agency.business_name} updated your request for '{svc_title}' to status: {target}."
        )
        if target == "Completed":
            alert_msg += " You can now rate and review this completed service!"
        db.add(
            Alert(
                user_id=student.id,
                title=f"Partner Service Status: {target}",
                message=alert_msg,
                entity_type="partner_inquiry",
                entity_id=inquiry.id,
            )
        )
        send_partner_inquiry_email(
            student.email,
            student.name,
            f"Service Request Status Updated ({target})",
            alert_msg,
        )

    db.commit()
    db.refresh(inquiry)
    return serialize_inquiry(db, inquiry, viewer_role="partner")


@router.post("/inquiries/{inquiry_id}/messages", response_model=PartnerInquiryOut)
def reply_to_student_inquiry(
    inquiry_id: int,
    payload: PartnerMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    inquiry = (
        db.query(PartnerInquiry)
        .filter(PartnerInquiry.id == inquiry_id, PartnerInquiry.agency_id == agency.id)
        .first()
    )
    if not inquiry:
        raise HTTPException(status_code=404, detail="Inquiry not found.")

    msg = PartnerInquiryMessage(
        inquiry_id=inquiry.id,
        sender_user_id=current_user.id,
        sender_role="partner",
        body=payload.body.strip(),
    )
    db.add(msg)

    if inquiry.status == "New":
        inquiry.status = "Contacted"
    inquiry.updated_at = _utcnow()

    student = db.get(User, inquiry.student_id)
    service = db.get(PartnerService, inquiry.service_id)
    if student:
        db.add(
            Alert(
                user_id=student.id,
                title=f"New Message from {agency.business_name}",
                message=f"Reply regarding '{service.title if service else 'service'}': {payload.body.strip()[:160]}",
                entity_type="partner_inquiry",
                entity_id=inquiry.id,
            )
        )
        send_partner_inquiry_email(
            student.email,
            student.name,
            f"New reply from {agency.business_name}",
            f"{agency.business_name} replied to your inquiry: \"{payload.body.strip()}\"",
        )

    db.commit()
    db.refresh(inquiry)
    return serialize_inquiry(db, inquiry, viewer_role="partner")


# ==============================================================================
# 4. PARTNER ANALYTICS & COMMISSION INVOICES
# ==============================================================================
@router.get("/analytics", response_model=PartnerAnalyticsOut)
def get_my_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    return compute_agency_analytics(db, agency)


@router.get("/invoices", response_model=list[CommissionInvoiceOut])
def list_my_invoices(
    db: Session = Depends(get_db),
    current_user: User = Depends(partner_only),
):
    agency = _get_partner_agency(db, current_user)
    rows = (
        db.query(CommissionInvoice)
        .filter(CommissionInvoice.agency_id == agency.id)
        .order_by(CommissionInvoice.issued_at.desc())
        .all()
    )
    return [serialize_invoice(db, inv) for inv in rows]
