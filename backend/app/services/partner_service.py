from datetime import datetime, timezone
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import (
    CommissionInvoice,
    PartnerAgency,
    PartnerInquiry,
    PartnerReview,
    PartnerService,
    PlatformSetting,
    User,
)
from app.schemas import (
    CommissionInvoiceOut,
    PartnerAgencyOut,
    PartnerAnalyticsOut,
    PartnerInquiryOut,
    PartnerMessageOut,
    PartnerReviewOut,
    PartnerServiceOut,
)

DEFAULT_COMMISSION_RATE = 10.0
COMMISSION_SETTING_KEY = "partner_commission_rate"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def get_commission_rate(db: Session) -> float:
    setting = (
        db.query(PlatformSetting)
        .filter(PlatformSetting.key == COMMISSION_SETTING_KEY)
        .first()
    )
    if not setting:
        return DEFAULT_COMMISSION_RATE
    try:
        return round(float(setting.value), 2)
    except (ValueError, TypeError):
        return DEFAULT_COMMISSION_RATE


def set_commission_rate(db: Session, rate: float, admin_id: int | None = None) -> float:
    clean_rate = round(float(rate), 2)
    setting = (
        db.query(PlatformSetting)
        .filter(PlatformSetting.key == COMMISSION_SETTING_KEY)
        .first()
    )
    if setting:
        setting.value = str(clean_rate)
        setting.updated_by_admin_id = admin_id
        setting.updated_at = _utcnow()
    else:
        setting = PlatformSetting(
            key=COMMISSION_SETTING_KEY,
            value=str(clean_rate),
            updated_by_admin_id=admin_id,
        )
        db.add(setting)
    db.flush()
    return clean_rate


def ensure_commission_invoice_for_inquiry(db: Session, inquiry: PartnerInquiry) -> CommissionInvoice:
    """Create a Pending commission invoice once when a booking completes (idempotent)."""
    existing = (
        db.query(CommissionInvoice)
        .filter(CommissionInvoice.inquiry_id == inquiry.id)
        .first()
    )
    if existing:
        return existing

    rate = get_commission_rate(db)
    booking_amount = round(float(inquiry.quoted_price_usd), 2)
    commission_amount = round(booking_amount * (rate / 100.0), 2)
    year = _utcnow().year
    invoice_number = f"INV-{year}-{inquiry.id:05d}"

    invoice = CommissionInvoice(
        invoice_number=invoice_number,
        inquiry_id=inquiry.id,
        agency_id=inquiry.agency_id,
        service_id=inquiry.service_id,
        student_id=inquiry.student_id,
        booking_amount=booking_amount,
        commission_rate=rate,
        commission_amount=commission_amount,
        status="Pending",
    )
    db.add(invoice)
    db.flush()
    return invoice


def _agency_rating_stats(db: Session, agency_id: int) -> tuple[float | None, int]:
    row = (
        db.query(func.avg(PartnerReview.rating), func.count(PartnerReview.id))
        .filter(
            PartnerReview.agency_id == agency_id,
            PartnerReview.moderation_status == "visible",
        )
        .first()
    )
    avg_r = round(float(row[0]), 2) if row and row[0] is not None else None
    cnt = int(row[1]) if row and row[1] is not None else 0
    return avg_r, cnt


def _service_rating_stats(db: Session, service_id: int) -> tuple[float | None, int]:
    row = (
        db.query(func.avg(PartnerReview.rating), func.count(PartnerReview.id))
        .filter(
            PartnerReview.service_id == service_id,
            PartnerReview.moderation_status == "visible",
        )
        .first()
    )
    avg_r = round(float(row[0]), 2) if row and row[0] is not None else None
    cnt = int(row[1]) if row and row[1] is not None else 0
    return avg_r, cnt


def serialize_agency(db: Session, agency: PartnerAgency) -> PartnerAgencyOut:
    owner = agency.user or db.get(User, agency.user_id)
    avg_r, cnt = _agency_rating_stats(db, agency.id)
    return PartnerAgencyOut(
        id=agency.id,
        user_id=agency.user_id,
        owner_name=owner.name if owner else None,
        business_name=agency.business_name,
        categories=agency.categories,
        contact_email=agency.contact_email,
        contact_phone=agency.contact_phone,
        website=agency.website,
        service_areas=agency.service_areas,
        description=agency.description,
        supporting_document_url=agency.supporting_document_url,
        supporting_document_name=agency.supporting_document_name,
        has_uploaded_document=bool(agency.supporting_document_path),
        verification_status=agency.verification_status,
        verification_note=agency.verification_note,
        verified_at=agency.verified_at,
        profile_views=agency.profile_views,
        average_rating=avg_r,
        review_count=cnt,
        created_at=agency.created_at,
        updated_at=agency.updated_at,
    )


def serialize_service(db: Session, service: PartnerService) -> PartnerServiceOut:
    agency = service.agency or db.get(PartnerAgency, service.agency_id)
    avg_r, cnt = _service_rating_stats(db, service.id)
    return PartnerServiceOut(
        id=service.id,
        agency_id=service.agency_id,
        business_name=agency.business_name if agency else "Partner Agency",
        agency_verified=bool(agency and agency.verification_status == "approved"),
        agency_verification_status=agency.verification_status if agency else "pending",
        agency_categories=agency.categories if agency else "",
        agency_service_areas=agency.service_areas if agency else "",
        title=service.title,
        category=service.category,
        destination_country=service.destination_country,
        description=service.description,
        price_usd=service.price_usd,
        duration_label=service.duration_label,
        deliverables=service.deliverables,
        is_active=service.is_active,
        is_sponsored=service.is_sponsored,
        sponsored_label=service.sponsored_label if service.is_sponsored else None,
        moderation_status=service.moderation_status,
        moderation_note=service.moderation_note,
        view_count=service.view_count,
        average_rating=avg_r,
        review_count=cnt,
        created_at=service.created_at,
        updated_at=service.updated_at,
    )


def serialize_review(db: Session, review: PartnerReview) -> PartnerReviewOut:
    student = review.student or db.get(User, review.student_id)
    service = review.service or db.get(PartnerService, review.service_id)
    agency = review.agency or db.get(PartnerAgency, review.agency_id)
    return PartnerReviewOut(
        id=review.id,
        inquiry_id=review.inquiry_id,
        service_id=review.service_id,
        service_title=service.title if service else None,
        agency_id=review.agency_id,
        business_name=agency.business_name if agency else None,
        student_id=review.student_id,
        student_name=student.name if student else "Student",
        rating=review.rating,
        review_text=review.review_text,
        moderation_status=review.moderation_status,
        moderation_note=review.moderation_note,
        created_at=review.created_at,
    )


def serialize_invoice(db: Session, invoice: CommissionInvoice) -> CommissionInvoiceOut:
    agency = invoice.agency or db.get(PartnerAgency, invoice.agency_id)
    service = invoice.service or db.get(PartnerService, invoice.service_id)
    student = invoice.student or db.get(User, invoice.student_id)
    return CommissionInvoiceOut(
        id=invoice.id,
        invoice_number=invoice.invoice_number,
        inquiry_id=invoice.inquiry_id,
        agency_id=invoice.agency_id,
        business_name=agency.business_name if agency else "Partner Agency",
        service_id=invoice.service_id,
        service_title=service.title if service else "Service",
        student_id=invoice.student_id,
        student_name=student.name if student else "Student",
        booking_amount=invoice.booking_amount,
        commission_rate=invoice.commission_rate,
        commission_amount=invoice.commission_amount,
        status=invoice.status,
        admin_note=invoice.admin_note,
        issued_at=invoice.issued_at,
        paid_at=invoice.paid_at,
        updated_at=invoice.updated_at,
    )


def serialize_inquiry(
    db: Session,
    inquiry: PartnerInquiry,
    viewer_role: str = "student",
) -> PartnerInquiryOut:
    service = inquiry.service or db.get(PartnerService, inquiry.service_id)
    agency = inquiry.agency or db.get(PartnerAgency, inquiry.agency_id)
    student = inquiry.student or db.get(User, inquiry.student_id)

    messages_out = []
    for msg in inquiry.messages:
        sender = msg.sender or db.get(User, msg.sender_user_id)
        messages_out.append(
            PartnerMessageOut(
                id=msg.id,
                inquiry_id=msg.inquiry_id,
                sender_user_id=msg.sender_user_id,
                sender_name=sender.name if sender else msg.sender_role.title(),
                sender_role=msg.sender_role,
                body=msg.body,
                created_at=msg.created_at,
            )
        )

    review_out = serialize_review(db, inquiry.review) if inquiry.review else None
    invoice_out = serialize_invoice(db, inquiry.invoice) if inquiry.invoice else None
    can_review = (
        viewer_role == "student"
        and inquiry.status == "Completed"
        and inquiry.review is None
    )

    return PartnerInquiryOut(
        id=inquiry.id,
        service_id=inquiry.service_id,
        service_title=service.title if service else "Service",
        service_category=service.category if service else "",
        agency_id=inquiry.agency_id,
        business_name=agency.business_name if agency else "Partner Agency",
        agency_verified=bool(agency and agency.verification_status == "approved"),
        student_id=inquiry.student_id,
        student_name=student.name if student else "Student",
        student_email=student.email if student else "",
        request_type=inquiry.request_type,
        status=inquiry.status,
        destination_country=inquiry.destination_country,
        preferred_timeline=inquiry.preferred_timeline,
        initial_message=inquiry.initial_message,
        quoted_price_usd=inquiry.quoted_price_usd,
        booked_at=inquiry.booked_at,
        completed_at=inquiry.completed_at,
        created_at=inquiry.created_at,
        updated_at=inquiry.updated_at,
        messages=messages_out,
        review=review_out,
        invoice=invoice_out,
        can_review=can_review,
    )


def compute_agency_analytics(db: Session, agency: PartnerAgency) -> PartnerAnalyticsOut:
    services = db.query(PartnerService).filter(PartnerService.agency_id == agency.id).all()
    service_views = sum(int(s.view_count or 0) for s in services)
    total_services = len(services)
    active_services = sum(
        1 for s in services if s.is_active and s.moderation_status == "approved"
    )

    inquiries = db.query(PartnerInquiry).filter(PartnerInquiry.agency_id == agency.id).all()
    total_inquiries = len(inquiries)
    new_leads = sum(1 for i in inquiries if i.status == "New")
    contacted_leads = sum(1 for i in inquiries if i.status == "Contacted")
    booked_leads = sum(1 for i in inquiries if i.status == "Booked")
    completed_leads = sum(1 for i in inquiries if i.status == "Completed")
    lost_leads = sum(1 for i in inquiries if i.status == "Lost")
    total_bookings = booked_leads + completed_leads

    booking_conv = round((total_bookings / total_inquiries) * 100.0, 1) if total_inquiries > 0 else 0.0
    completion_conv = round((completed_leads / total_inquiries) * 100.0, 1) if total_inquiries > 0 else 0.0
    gross_revenue = round(
        sum(float(i.quoted_price_usd or 0) for i in inquiries if i.status == "Completed"),
        2,
    )

    invoices = db.query(CommissionInvoice).filter(CommissionInvoice.agency_id == agency.id).all()
    comm_pending = round(sum(float(inv.commission_amount or 0) for inv in invoices if inv.status == "Pending"), 2)
    comm_paid = round(sum(float(inv.commission_amount or 0) for inv in invoices if inv.status == "Paid"), 2)
    comm_cancelled = round(sum(float(inv.commission_amount or 0) for inv in invoices if inv.status == "Cancelled"), 2)

    avg_r, rev_cnt = _agency_rating_stats(db, agency.id)

    return PartnerAnalyticsOut(
        agency_id=agency.id,
        business_name=agency.business_name,
        verification_status=agency.verification_status,
        profile_views=int(agency.profile_views or 0),
        service_views=service_views,
        total_services=total_services,
        active_services=active_services,
        total_inquiries=total_inquiries,
        new_leads=new_leads,
        contacted_leads=contacted_leads,
        booked_leads=booked_leads,
        completed_leads=completed_leads,
        lost_leads=lost_leads,
        total_bookings=total_bookings,
        booking_conversion_rate=booking_conv,
        completion_conversion_rate=completion_conv,
        gross_completed_revenue=gross_revenue,
        current_commission_rate=get_commission_rate(db),
        total_commission_pending=comm_pending,
        total_commission_paid=comm_paid,
        total_commission_cancelled=comm_cancelled,
        average_rating=avg_r,
        review_count=rev_cnt,
    )
