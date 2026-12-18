from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models import (
    Alert,
    CommissionInvoice,
    PartnerAgency,
    PartnerInquiry,
    PartnerReview,
    PartnerService,
    User,
)
from app.schemas import (
    CommissionInvoiceOut,
    CommissionInvoiceStatusUpdate,
    CommissionRateUpdate,
    PartnerAgencyOut,
    PartnerInquiryOut,
    PartnerReviewModerationRequest,
    PartnerReviewOut,
    PartnerServiceModerationRequest,
    PartnerServiceOut,
    PartnerVerificationDecision,
)
from app.services.email_service import send_partner_decision_email
from app.services.partner_service import (
    get_commission_rate,
    serialize_agency,
    serialize_inquiry,
    serialize_invoice,
    serialize_review,
    serialize_service,
    set_commission_rate,
)

router = APIRouter(prefix="/api/admin/partners", tags=["Admin Partner Management"])
admin_only = require_roles("admin")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ==============================================================================
# 1. PARTNER AGENCY VERIFICATION (Approve / Reject / Suspend)
# ==============================================================================
@router.get("/agencies", response_model=list[PartnerAgencyOut])
def list_partner_agencies(
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    q = db.query(PartnerAgency)
    if status_filter:
        q = q.filter(PartnerAgency.verification_status == status_filter)
    rows = q.order_by(PartnerAgency.created_at.desc()).all()
    return [serialize_agency(db, a) for a in rows]


@router.get("/agencies/{agency_id}/document")
def download_agency_document_admin(
    agency_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    agency = db.get(PartnerAgency, agency_id)
    if not agency or not agency.supporting_document_path:
        raise HTTPException(status_code=404, detail="No uploaded supporting document found.")
    path = Path(agency.supporting_document_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Document file is missing on disk.")
    return FileResponse(path, filename=agency.supporting_document_name or path.name)


@router.patch("/agencies/{agency_id}/decision", response_model=PartnerAgencyOut)
def decide_partner_agency(
    agency_id: int,
    payload: PartnerVerificationDecision,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    agency = db.get(PartnerAgency, agency_id)
    if not agency:
        raise HTTPException(status_code=404, detail="Partner agency not found.")

    agency.verification_status = payload.decision
    agency.verification_note = payload.verification_note.strip() if payload.verification_note else None
    if payload.decision == "approved":
        agency.verified_at = _utcnow()
    agency.updated_at = _utcnow()

    db.add(
        Alert(
            user_id=agency.user_id,
            title=f"Partner Verification: {payload.decision.title()}",
            message=(
                f"Your agency '{agency.business_name}' verification status is now {payload.decision}."
                + (f" Note: {agency.verification_note}" if agency.verification_note else "")
            ),
            entity_type="partner_agency",
            entity_id=agency.id,
        )
    )
    send_partner_decision_email(
        agency.contact_email,
        agency.business_name,
        payload.decision,
        agency.verification_note,
    )

    db.commit()
    db.refresh(agency)
    return serialize_agency(db, agency)


# ==============================================================================
# 2. PARTNER SERVICE MODERATION
# ==============================================================================
@router.get("/services", response_model=list[PartnerServiceOut])
def list_all_partner_services(
    moderation_status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    q = db.query(PartnerService)
    if moderation_status:
        q = q.filter(PartnerService.moderation_status == moderation_status)
    rows = q.order_by(PartnerService.created_at.desc()).all()
    return [serialize_service(db, s) for s in rows]


@router.patch("/services/{service_id}/moderate", response_model=PartnerServiceOut)
def moderate_partner_service(
    service_id: int,
    payload: PartnerServiceModerationRequest,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    service = db.get(PartnerService, service_id)
    if not service:
        raise HTTPException(status_code=404, detail="Partner service not found.")

    service.moderation_status = payload.moderation_status
    service.moderation_note = payload.moderation_note.strip() if payload.moderation_note else None
    if payload.moderation_status == "removed":
        service.is_active = False
    if payload.is_sponsored is not None:
        service.is_sponsored = payload.is_sponsored
        service.sponsored_label = (
            (payload.sponsored_label or "Sponsored").strip() if payload.is_sponsored else None
        )
    service.updated_at = _utcnow()

    db.commit()
    db.refresh(service)
    return serialize_service(db, service)


# ==============================================================================
# 3. BOOKING / INQUIRY MONITORING
# ==============================================================================
@router.get("/inquiries", response_model=list[PartnerInquiryOut])
def list_all_partner_inquiries(
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    q = db.query(PartnerInquiry)
    if status_filter:
        q = q.filter(PartnerInquiry.status == status_filter)
    rows = q.order_by(PartnerInquiry.updated_at.desc()).all()
    return [serialize_inquiry(db, inq, viewer_role="admin") for inq in rows]


# ==============================================================================
# 4. REVIEW MODERATION
# ==============================================================================
@router.get("/reviews", response_model=list[PartnerReviewOut])
def list_all_partner_reviews(
    moderation_status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    q = db.query(PartnerReview)
    if moderation_status:
        q = q.filter(PartnerReview.moderation_status == moderation_status)
    rows = q.order_by(PartnerReview.created_at.desc()).all()
    return [serialize_review(db, r) for r in rows]


@router.patch("/reviews/{review_id}/moderate", response_model=PartnerReviewOut)
def moderate_partner_review(
    review_id: int,
    payload: PartnerReviewModerationRequest,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    review = db.get(PartnerReview, review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Partner review not found.")

    review.moderation_status = payload.moderation_status
    review.moderation_note = payload.moderation_note.strip() if payload.moderation_note else None
    db.commit()
    db.refresh(review)
    return serialize_review(db, review)


# ==============================================================================
# 5. REFERRAL COMMISSION RATE & INVOICE MANAGEMENT
# ==============================================================================
@router.get("/commission-rate")
def get_partner_commission_rate(
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    return {"commission_rate": get_commission_rate(db)}


@router.put("/commission-rate")
def update_partner_commission_rate(
    payload: CommissionRateUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(admin_only),
):
    updated = set_commission_rate(db, payload.commission_rate, admin_id=admin.id)
    db.commit()
    return {"commission_rate": updated}


@router.get("/invoices", response_model=list[CommissionInvoiceOut])
def list_commission_invoices(
    status_filter: str | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    q = db.query(CommissionInvoice)
    if status_filter:
        q = q.filter(CommissionInvoice.status == status_filter)
    rows = q.order_by(CommissionInvoice.issued_at.desc()).all()
    return [serialize_invoice(db, inv) for inv in rows]


@router.patch("/invoices/{invoice_id}/status", response_model=CommissionInvoiceOut)
def update_commission_invoice_status(
    invoice_id: int,
    payload: CommissionInvoiceStatusUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(admin_only),
):
    invoice = db.get(CommissionInvoice, invoice_id)
    if not invoice:
        raise HTTPException(status_code=404, detail="Commission invoice not found.")

    now = _utcnow()
    invoice.status = payload.status
    if payload.admin_note is not None:
        invoice.admin_note = payload.admin_note.strip() or None
    if payload.status == "Paid":
        invoice.paid_at = now
    elif payload.status in {"Pending", "Cancelled"}:
        invoice.paid_at = None
    invoice.updated_at = now

    db.commit()
    db.refresh(invoice)
    return serialize_invoice(db, invoice)
