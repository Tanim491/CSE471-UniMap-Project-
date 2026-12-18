from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models import (
    Alert,
    PartnerAgency,
    PartnerInquiry,
    PartnerInquiryMessage,
    PartnerReview,
    PartnerService,
    User,
)
from app.schemas import (
    PartnerAgencyOut,
    PartnerInquiryCreate,
    PartnerInquiryOut,
    PartnerMessageCreate,
    PartnerReviewCreate,
    PartnerReviewOut,
    PartnerServiceOut,
)
from app.services.email_service import send_partner_inquiry_email
from app.services.partner_service import (
    serialize_agency,
    serialize_inquiry,
    serialize_review,
    serialize_service,
)

router = APIRouter(prefix="/api/marketplace", tags=["Partner Service Marketplace"])
student_only = require_roles("student")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ==============================================================================
# 1. BROWSE, SEARCH & FILTER VERIFIED PARTNER SERVICES
# ==============================================================================
@router.get("/services", response_model=list[PartnerServiceOut])
def browse_marketplace_services(
    keyword: str | None = Query(default=None),
    category: str | None = Query(default=None),
    destination: str | None = Query(default=None),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    sort_by: str = Query(default="rating", pattern="^(rating|price_asc|price_desc|newest|popular)$"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = (
        db.query(PartnerService)
        .join(PartnerAgency, PartnerService.agency_id == PartnerAgency.id)
        .filter(
            PartnerAgency.verification_status == "approved",
            PartnerService.is_active.is_(True),
            PartnerService.moderation_status == "approved",
        )
    )

    if keyword:
        pattern = f"%{keyword.strip()}%"
        query = query.filter(
            or_(
                PartnerService.title.ilike(pattern),
                PartnerService.description.ilike(pattern),
                PartnerService.category.ilike(pattern),
                PartnerAgency.business_name.ilike(pattern),
            )
        )
    if category:
        query = query.filter(PartnerService.category.ilike(f"%{category.strip()}%"))
    if destination:
        dest = destination.strip()
        query = query.filter(
            or_(
                PartnerService.destination_country.ilike(f"%{dest}%"),
                PartnerService.destination_country.ilike("%All%"),
                PartnerAgency.service_areas.ilike(f"%{dest}%"),
            )
        )
    if min_price is not None:
        query = query.filter(PartnerService.price_usd >= min_price)
    if max_price is not None:
        query = query.filter(PartnerService.price_usd <= max_price)

    services = query.all()
    serialized = [serialize_service(db, s) for s in services]

    # Note: sponsored flag NEVER alters rating or rating sort order
    if sort_by == "rating":
        serialized.sort(
            key=lambda s: (s.average_rating is not None, s.average_rating or 0.0, s.review_count),
            reverse=True,
        )
    elif sort_by == "price_asc":
        serialized.sort(key=lambda s: s.price_usd)
    elif sort_by == "price_desc":
        serialized.sort(key=lambda s: s.price_usd, reverse=True)
    elif sort_by == "popular":
        serialized.sort(key=lambda s: s.view_count, reverse=True)
    else:
        serialized.sort(key=lambda s: s.created_at, reverse=True)

    return serialized


@router.get("/services/{service_id}")
def get_marketplace_service_detail(
    service_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    service = (
        db.query(PartnerService)
        .join(PartnerAgency, PartnerService.agency_id == PartnerAgency.id)
        .filter(
            PartnerService.id == service_id,
            PartnerAgency.verification_status == "approved",
            PartnerService.is_active.is_(True),
            PartnerService.moderation_status == "approved",
        )
        .first()
    )
    if not service:
        raise HTTPException(status_code=404, detail="Service not found or unavailable.")

    # Increment real DB service view count when viewed by students
    if current_user.role == "student":
        service.view_count = int(service.view_count or 0) + 1
        db.commit()
        db.refresh(service)

    reviews = (
        db.query(PartnerReview)
        .filter(
            PartnerReview.service_id == service.id,
            PartnerReview.moderation_status == "visible",
        )
        .order_by(PartnerReview.created_at.desc())
        .all()
    )

    return {
        "service": serialize_service(db, service),
        "agency": serialize_agency(db, service.agency),
        "reviews": [serialize_review(db, r) for r in reviews],
    }


@router.get("/agencies/{agency_id}")
def get_marketplace_agency_profile(
    agency_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    agency = (
        db.query(PartnerAgency)
        .filter(
            PartnerAgency.id == agency_id,
            PartnerAgency.verification_status == "approved",
        )
        .first()
    )
    if not agency:
        raise HTTPException(status_code=404, detail="Verified partner agency not found.")

    if current_user.role == "student":
        agency.profile_views = int(agency.profile_views or 0) + 1
        db.commit()
        db.refresh(agency)

    services = (
        db.query(PartnerService)
        .filter(
            PartnerService.agency_id == agency.id,
            PartnerService.is_active.is_(True),
            PartnerService.moderation_status == "approved",
        )
        .order_by(PartnerService.created_at.desc())
        .all()
    )
    reviews = (
        db.query(PartnerReview)
        .filter(
            PartnerReview.agency_id == agency.id,
            PartnerReview.moderation_status == "visible",
        )
        .order_by(PartnerReview.created_at.desc())
        .all()
    )

    return {
        "agency": serialize_agency(db, agency),
        "services": [serialize_service(db, s) for s in services],
        "reviews": [serialize_review(db, r) for r in reviews],
    }


# ==============================================================================
# 2. STUDENT INQUIRIES, BOOKING REQUESTS, MESSAGING & COMPLETED-BOOKING REVIEWS
# ==============================================================================
@router.post("/inquiries", response_model=PartnerInquiryOut, status_code=status.HTTP_201_CREATED)
def submit_service_inquiry(
    payload: PartnerInquiryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    service = (
        db.query(PartnerService)
        .join(PartnerAgency, PartnerService.agency_id == PartnerAgency.id)
        .filter(
            PartnerService.id == payload.service_id,
            PartnerAgency.verification_status == "approved",
            PartnerService.is_active.is_(True),
            PartnerService.moderation_status == "approved",
        )
        .first()
    )
    if not service:
        raise HTTPException(status_code=404, detail="Selected service is unavailable.")

    agency = service.agency
    inquiry = PartnerInquiry(
        service_id=service.id,
        agency_id=agency.id,
        student_id=current_user.id,
        request_type=payload.request_type,
        status="New",
        destination_country=(payload.destination_country or service.destination_country).strip(),
        preferred_timeline=payload.preferred_timeline.strip() if payload.preferred_timeline else None,
        initial_message=payload.message.strip(),
        quoted_price_usd=round(float(service.price_usd), 2),
    )
    db.add(inquiry)
    db.flush()

    first_msg = PartnerInquiryMessage(
        inquiry_id=inquiry.id,
        sender_user_id=current_user.id,
        sender_role="student",
        body=payload.message.strip(),
    )
    db.add(first_msg)

    db.add(
        Alert(
            user_id=agency.user_id,
            title=f"New Partner {payload.request_type.title()} Request",
            message=f"{current_user.name} submitted a {payload.request_type} for '{service.title}'.",
            entity_type="partner_inquiry",
            entity_id=inquiry.id,
        )
    )
    send_partner_inquiry_email(
        agency.contact_email,
        agency.business_name,
        f"New {payload.request_type.title()} for {service.title}",
        f"{current_user.name} ({current_user.email}) sent a {payload.request_type}: \"{payload.message.strip()}\"",
    )

    db.commit()
    db.refresh(inquiry)
    return serialize_inquiry(db, inquiry, viewer_role="student")


@router.get("/inquiries", response_model=list[PartnerInquiryOut])
def list_my_inquiries(
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    rows = (
        db.query(PartnerInquiry)
        .filter(PartnerInquiry.student_id == current_user.id)
        .order_by(PartnerInquiry.updated_at.desc())
        .all()
    )
    return [serialize_inquiry(db, inq, viewer_role="student") for inq in rows]


@router.get("/inquiries/{inquiry_id}", response_model=PartnerInquiryOut)
def get_my_inquiry_detail(
    inquiry_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    inquiry = (
        db.query(PartnerInquiry)
        .filter(PartnerInquiry.id == inquiry_id, PartnerInquiry.student_id == current_user.id)
        .first()
    )
    if not inquiry:
        raise HTTPException(status_code=404, detail="Inquiry not found.")
    return serialize_inquiry(db, inquiry, viewer_role="student")


@router.post("/inquiries/{inquiry_id}/messages", response_model=PartnerInquiryOut)
def send_student_message(
    inquiry_id: int,
    payload: PartnerMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    inquiry = (
        db.query(PartnerInquiry)
        .filter(PartnerInquiry.id == inquiry_id, PartnerInquiry.student_id == current_user.id)
        .first()
    )
    if not inquiry:
        raise HTTPException(status_code=404, detail="Inquiry not found.")

    msg = PartnerInquiryMessage(
        inquiry_id=inquiry.id,
        sender_user_id=current_user.id,
        sender_role="student",
        body=payload.body.strip(),
    )
    db.add(msg)
    inquiry.updated_at = _utcnow()

    agency = db.get(PartnerAgency, inquiry.agency_id)
    if agency:
        db.add(
            Alert(
                user_id=agency.user_id,
                title=f"New Message from {current_user.name}",
                message=payload.body.strip()[:160],
                entity_type="partner_inquiry",
                entity_id=inquiry.id,
            )
        )
        send_partner_inquiry_email(
            agency.contact_email,
            agency.business_name,
            f"Student Reply from {current_user.name}",
            f"{current_user.name} replied: \"{payload.body.strip()}\"",
        )

    db.commit()
    db.refresh(inquiry)
    return serialize_inquiry(db, inquiry, viewer_role="student")


@router.post("/inquiries/{inquiry_id}/reviews", response_model=PartnerReviewOut, status_code=status.HTTP_201_CREATED)
def submit_service_review(
    inquiry_id: int,
    payload: PartnerReviewCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(student_only),
):
    inquiry = (
        db.query(PartnerInquiry)
        .filter(PartnerInquiry.id == inquiry_id, PartnerInquiry.student_id == current_user.id)
        .first()
    )
    if not inquiry:
        raise HTTPException(status_code=404, detail="Booking/inquiry not found.")
    if inquiry.status != "Completed":
        raise HTTPException(
            status_code=400,
            detail="You can submit a review only after the booking reaches Completed status.",
        )
    if inquiry.review is not None:
        raise HTTPException(status_code=400, detail="You have already reviewed this completed booking.")

    review = PartnerReview(
        inquiry_id=inquiry.id,
        service_id=inquiry.service_id,
        agency_id=inquiry.agency_id,
        student_id=current_user.id,
        rating=payload.rating,
        review_text=payload.review_text.strip() if payload.review_text else None,
        moderation_status="visible",
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return serialize_review(db, review)
