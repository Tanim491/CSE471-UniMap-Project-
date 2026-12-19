from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


# ==============================================================================
# AUTH SCHEMAS
# ==============================================================================
class StudentRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(..., min_length=5, max_length=40)
    country_of_residence: str = Field(..., min_length=2, max_length=100)
    password: str = Field(..., min_length=6, max_length=128)


class MentorApplyRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    university: str = Field(..., min_length=2, max_length=200)
    program: str = Field(..., min_length=2, max_length=200)
    graduation_year: int = Field(..., ge=1980, le=2035)
    institutional_email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    phone: str | None = None
    country_of_residence: str | None = None
    university: str | None = None
    program: str | None = None
    graduation_year: int | None = None
    institutional_email: str | None = None
    mentor_status: str | None = None
    mentor_review_note: str | None = None
    is_verified: bool
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class RegisterResponse(BaseModel):
    message: str
    user: UserOut
    dev_verification_link: str | None = None


class MentorDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(approved|rejected)$")
    review_note: str | None = None


# ==============================================================================
# REFERENCE DATA SCHEMAS
# ==============================================================================
class CountryCreate(BaseModel):
    name: str
    iso_code: str
    currency: str
    language: str | None = None
    capital: str | None = None


class CountryOut(CountryCreate):
    id: int
    last_verified_at: datetime
    model_config = {"from_attributes": True}


class CityCreate(BaseModel):
    country_id: int
    name: str
    monthly_rent: float = 0.0
    monthly_food: float = 0.0
    monthly_transport: float = 0.0
    health_insurance: float = 0.0
    misc_cost: float = 0.0


class CityOut(CityCreate):
    id: int
    last_verified_at: datetime
    model_config = {"from_attributes": True}


class UniversityCreate(BaseModel):
    name: str
    country_id: int
    city_id: int | None = None
    website: str | None = None
    ranking: int | None = None
    latitude: float | None = None
    longitude: float | None = None


class UniversityOut(UniversityCreate):
    id: int
    last_verified_at: datetime
    model_config = {"from_attributes": True}


class ProgramCreate(BaseModel):
    university_id: int
    name: str
    degree_level: str
    field: str
    tuition_fee: float = 0.0
    application_fee: float = 0.0
    deadline: str | None = None
    requirements: str | None = None
    language: str = "English"


class ProgramOut(ProgramCreate):
    id: int
    last_verified_at: datetime
    university_name: str | None = None
    country_name: str | None = None
    currency: str | None = None
    tuition_fee_bdt: float | None = None
    application_fee_bdt: float | None = None
    exchange_rate_to_bdt: float | None = None
    model_config = {"from_attributes": True}


class ScholarshipCreate(BaseModel):
    country_id: int
    name: str
    degree_level: str
    amount: float = 0.0
    deadline: str | None = None
    eligibility_criteria: str | None = None
    is_combinable: bool = False


class ScholarshipOut(ScholarshipCreate):
    id: int
    last_verified_at: datetime
    model_config = {"from_attributes": True}


class VisaRuleCreate(BaseModel):
    country_id: int
    nationality: str = "All"
    visa_type: str
    processing_time: str | None = None
    required_documents: str | None = None
    part_time_work_rules: str | None = None
    post_study_work_rules: str | None = None
    official_source_url: str | None = None


class VisaRuleOut(VisaRuleCreate):
    id: int
    last_verified_at: datetime
    model_config = {"from_attributes": True}


class ProofOfFundsCreate(BaseModel):
    country_id: int
    min_funds_amount: float = Field(..., gt=0)
    currency: str = Field(..., min_length=3, max_length=3)
    holding_period_months: int = Field(default=0, ge=0, le=120)
    accepted_sponsors: str | None = None
    blocked_account_required: bool = False
    loan_accepted: bool = True
    depreciation_buffer_percent: float = Field(default=5.0, ge=0, le=50)
    official_source_url: str | None = None

    @field_validator("currency")
    @classmethod
    def currency_code(cls, value: str) -> str:
        code = value.strip().upper()
        if len(code) != 3 or not code.isalpha():
            raise ValueError("Currency must be a 3-letter code such as EUR.")
        return code


class ProofOfFundsOut(ProofOfFundsCreate):
    id: int
    last_verified_at: datetime
    model_config = {"from_attributes": True}


class ProofOfFundsPublicOut(ProofOfFundsOut):
    country_name: str


class FundingSourceIn(BaseModel):
    source_type: str
    amount: float = Field(..., gt=0)
    currency: str
    holding_period_months: int = Field(default=0, ge=0, le=120)
    sponsor_name: str | None = None
    label: str | None = Field(default=None, max_length=80)

    @field_validator("source_type")
    @classmethod
    def source_type_ok(cls, value: str) -> str:
        normalized = value.strip().lower()
        allowed = {"savings", "loan", "sponsor", "scholarship"}
        if normalized not in allowed:
            raise ValueError("Source type must be savings, loan, sponsor, or scholarship.")
        return normalized

    @field_validator("currency")
    @classmethod
    def source_currency_ok(cls, value: str) -> str:
        code = value.strip().upper()
        if len(code) != 3 or not code.isalpha():
            raise ValueError("Currency must be a 3-letter code such as USD.")
        return code

    @model_validator(mode="after")
    def sponsor_name_required(self):
        if self.source_type == "sponsor" and not (self.sponsor_name or "").strip():
            raise ValueError("Enter the sponsor, for example Parents or Employer.")
        if self.sponsor_name:
            self.sponsor_name = self.sponsor_name.strip()
        if self.label:
            self.label = self.label.strip() or None
        return self


class StressTestIn(BaseModel):
    currency_fall_percent: float = Field(default=0, ge=0, le=90)
    living_cost_rise_percent: float = Field(default=0, ge=0, le=200)


class ProofOfFundsSimulateIn(BaseModel):
    country_id: int
    program_id: int | None = None
    uses_blocked_account: bool = False
    sources: list[FundingSourceIn] = Field(..., min_length=1, max_length=12)
    stress: StressTestIn | None = None


# ==============================================================================
# MODERATION, LOGS & ALERTS SCHEMAS
# ==============================================================================
class PolicyChangeCreate(BaseModel):
    country_id: int
    title: str
    category: str = "visa_cap"
    summary: str
    official_source_url: str | None = None


class PolicyChangeOut(PolicyChangeCreate):
    id: int
    status: str
    detected_at: datetime
    published_at: datetime | None = None
    model_config = {"from_attributes": True}


class CountryTipCreate(BaseModel):
    country_id: int
    content: str = Field(..., min_length=5)


class CountryTipOut(CountryTipCreate):
    id: int
    author_id: int | None = None
    status: str
    created_at: datetime
    model_config = {"from_attributes": True}


class AdmissionOutcomeCreate(BaseModel):
    program_id: int
    gpa: float = Field(..., ge=0.0, le=5.0)
    test_score: str | None = None
    admission_year: int
    decision: str = Field(..., pattern="^(admitted|rejected)$")


class AdmissionOutcomeOut(AdmissionOutcomeCreate):
    id: int
    status: str
    created_at: datetime
    model_config = {"from_attributes": True}


class ModerationDecisionRequest(BaseModel):
    status: str = Field(..., pattern="^(approved|rejected|published)$")


class ChangeLogOut(BaseModel):
    id: int
    entity_type: str
    entity_id: int
    field_changed: str
    old_value: str | None = None
    new_value: str | None = None
    changed_by_admin_id: int | None = None
    created_at: datetime
    model_config = {"from_attributes": True}


class AlertOut(BaseModel):
    id: int
    user_id: int
    title: str
    message: str
    entity_type: str
    entity_id: int
    is_read: bool
    created_at: datetime
    model_config = {"from_attributes": True}


class RoadmapTaskCreate(BaseModel):
    shortlist_id: int
    title: str = Field(..., min_length=2, max_length=200)
    description: str | None = None
    due_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class RoadmapTaskUpdate(BaseModel):
    is_completed: bool | None = None
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = None
    due_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class RoadmapTaskOut(BaseModel):
    id: int
    shortlist_id: int
    task_type: str
    title: str
    description: str | None = None
    due_date: str | None = None
    offset_days: int
    is_completed: bool
    is_custom: bool
    created_at: datetime
    program_id: int | None = None
    program_name: str | None = None
    university_name: str | None = None
    program_deadline: str | None = None
    holiday_warning: str | None = None
    model_config = {"from_attributes": True}


class ShortlistCreate(BaseModel):
    program_id: int
    status: str = Field(default="interested", pattern="^(interested|preparing|applied)$")
    notes: str | None = None


class ShortlistUpdate(BaseModel):
    status: str | None = Field(default=None, pattern="^(interested|preparing|applied)$")
    notes: str | None = None


class ShortlistOut(BaseModel):
    id: int
    student_id: int
    program_id: int
    status: str
    notes: str | None = None
    reminder_14d_sent: bool = False
    reminder_3d_sent: bool = False
    created_at: datetime
    program_name: str | None = None
    university_name: str | None = None
    country_name: str | None = None
    country_iso: str | None = None
    degree_level: str | None = None
    deadline: str | None = None
    requirements: str | None = None
    currency: str | None = None
    tuition_fee: float | None = None
    tuition_fee_bdt: float | None = None
    application_fee: float | None = None
    application_fee_bdt: float | None = None
    university_image_url: str | None = None
    university_summary: str | None = None
    university_website: str | None = None
    deadline_holiday_warning: str | None = None
    upcoming_holidays: list[dict] = []
    tasks: list[RoadmapTaskOut] = []
    model_config = {"from_attributes": True}


# ==============================================================================
# MENTOR MATCHING, SLOTS, SESSIONS, RATINGS & PAID SERVICES SCHEMAS
# ==============================================================================
class MentorProfileUpsert(BaseModel):
    country: str = Field(..., min_length=2, max_length=120)
    university: str = Field(..., min_length=2, max_length=200)
    field: str = Field(..., min_length=2, max_length=120)
    degree_level: str = Field(default="Masters", pattern="^(Bachelor|Masters|PhD)$")
    background: str = Field(..., min_length=5, max_length=2000)
    bio: str | None = Field(default=None, max_length=2000)
    languages: str | None = Field(default="English", max_length=120)
    is_accepting_bookings: bool = True


class MentorProfileOut(MentorProfileUpsert):
    id: int
    mentor_id: int
    updated_at: datetime
    model_config = {"from_attributes": True}


class MentorSlotCreate(BaseModel):
    start_time: datetime
    end_time: datetime
    timezone_name: str = Field(default="UTC", max_length=64)
    topic: str | None = Field(default=None, max_length=200)


class MentorSlotOut(BaseModel):
    id: int
    mentor_id: int
    start_time: datetime
    end_time: datetime
    timezone_name: str
    topic: str | None = None
    is_booked: bool
    created_at: datetime
    model_config = {"from_attributes": True}


class MentorBookingCreate(BaseModel):
    slot_id: int
    applicant_country: str | None = Field(default=None, max_length=120)
    applicant_field: str | None = Field(default=None, max_length=120)
    applicant_degree_level: str | None = Field(default=None, max_length=50)
    applicant_background: str | None = Field(default=None, max_length=2000)
    topic_note: str | None = Field(default=None, max_length=1000)


class MentorBookingReschedule(BaseModel):
    new_start_time: datetime
    new_end_time: datetime
    mentor_note: str | None = Field(default=None, max_length=1000)


class MentorBookingAction(BaseModel):
    mentor_note: str | None = Field(default=None, max_length=1000)


class MentorReviewCreate(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    feedback: str | None = Field(default=None, max_length=1500)
    was_helpful: bool = True


class MentorReviewOut(BaseModel):
    id: int
    booking_id: int
    mentor_id: int
    student_id: int
    rating: int
    feedback: str | None = None
    was_helpful: bool
    created_at: datetime
    model_config = {"from_attributes": True}


class MentorBookingOut(BaseModel):
    id: int
    slot_id: int
    mentor_id: int
    student_id: int
    mentor_name: str
    mentor_university: str | None = None
    mentor_country: str | None = None
    mentor_field: str | None = None
    student_name: str
    student_email: str
    status: str
    scheduled_start: datetime
    scheduled_end: datetime
    applicant_country: str | None = None
    applicant_field: str | None = None
    applicant_degree_level: str | None = None
    applicant_background: str | None = None
    topic_note: str | None = None
    mentor_note: str | None = None
    calendar_provider: str
    google_event_id: str | None = None
    calendar_event_url: str | None = None
    meeting_link: str
    ics_download_url: str
    is_free: bool = True
    can_rate: bool = False
    review: MentorReviewOut | None = None
    created_at: datetime
    updated_at: datetime


class MentorMatchOut(BaseModel):
    mentor_id: int
    name: str
    university: str
    program: str | None = None
    graduation_year: int | None = None
    country: str
    field: str
    degree_level: str
    background: str
    bio: str | None = None
    languages: str | None = None
    average_rating: float | None = None
    review_count: int = 0
    match_score: int
    match_reasons: list[str]
    is_free: bool = True
    open_slots: list[MentorSlotOut]


class PaidServiceOut(BaseModel):
    id: int
    title: str
    category: str
    description: str
    price_usd: float
    badge_label: str
    cta_note: str | None = None
    model_config = {"from_attributes": True}


# ==============================================================================
# CENTRALIZED APPLICATION VAULT SCHEMAS
# ==============================================================================
class VaultDocumentOut(BaseModel):
    id: int
    student_id: int
    doc_type: str
    title: str
    original_filename: str
    storage_backend: str
    mime_type: str
    file_extension: str
    file_size_bytes: int
    page_count: int | None = None
    legibility_status: str
    legibility_note: str | None = None
    test_type: str | None = None
    test_date: str | None = None
    validity_status: str
    validity_note: str | None = None
    is_shared: bool
    uploaded_at: datetime
    model_config = {"from_attributes": True}


class VaultSharingUpdate(BaseModel):
    is_shared: bool


class SignedUrlOut(BaseModel):
    doc_id: int
    signed_url: str
    expires_in_seconds: int


class ProgramDocumentRuleCreate(BaseModel):
    program_id: int
    doc_type: str = Field(..., min_length=2, max_length=50)
    title: str = Field(..., min_length=2, max_length=200)
    is_required: bool = True
    allowed_format: str = "pdf"
    max_size_mb: float = Field(default=5.0, gt=0, le=50)
    max_pages: int | None = Field(default=None, ge=1, le=200)
    naming_pattern: str = "{student}_{doc_type}"


class ProgramDocumentRuleOut(ProgramDocumentRuleCreate):
    id: int
    last_verified_at: datetime
    program_name: str | None = None
    university_name: str | None = None
    model_config = {"from_attributes": True}


class VaultChecklistItemOut(BaseModel):
    rule_id: int
    doc_type: str
    title: str
    is_required: bool
    allowed_format: str
    max_size_mb: float
    max_pages: int | None = None
    naming_pattern: str
    is_uploaded: bool
    matched_document_id: int | None = None
    matched_filename: str | None = None
    target_filename: str | None = None
    auto_fix_notes: list[str] = []
    warnings: list[str] = []


class ProgramReadinessOut(BaseModel):
    program_id: int
    program_name: str
    university_name: str
    deadline: str | None = None
    completed_required: int
    total_required: int
    readiness_score: int
    can_build_cleanly: bool
    auto_fix_count: int
    warning_count: int
    checklist: list[VaultChecklistItemOut]


# ==============================================================================
# REAL NET COST ESTIMATOR SCHEMAS (Module 2, Feature 1)
# ==============================================================================
LIVING_STYLE_PATTERN = "^(shared_flat|studio|dorm)$"


class PartTimeIn(BaseModel):
    """Part-time work inputs. Empty values fall back to the country's typical values."""
    enabled: bool = True
    hours_per_week: float | None = Field(None, ge=0, le=60)
    hourly_wage: float | None = Field(None, ge=0, le=200)
    working_weeks: int | None = Field(None, ge=0, le=52)


class EstimateCreate(BaseModel):
    program_id: int
    currency: str = Field("BDT", min_length=3, max_length=3)
    living_style: str = Field("shared_flat", pattern=LIVING_STYLE_PATTERN)
    scholarship_id: int | None = None
    part_time: PartTimeIn = PartTimeIn()


class EstimateUpdate(BaseModel):
    """Only the fields that are sent are changed ("Recalculate" button)."""
    currency: str | None = Field(None, min_length=3, max_length=3)
    living_style: str | None = Field(None, pattern=LIVING_STYLE_PATTERN)
    scholarship_id: int | None = None
    remove_scholarship: bool = False
    part_time: PartTimeIn | None = None


# ==============================================================================
# RECOMMENDATIONS & ADMISSION CHANCE SCHEMAS (Module 1, Feature 2)
# ==============================================================================
class AcademicProfileIn(BaseModel):
    qualification: str = Field(..., pattern="^(HSC|Bachelors|Masters)$")
    gpa: float = Field(..., ge=0, le=4)
    ielts: float = Field(..., ge=0, le=9)
    field: str = Field(..., min_length=2, max_length=120)
    preferred_countries: list[str] = Field(..., min_length=1, max_length=10)  # ISO codes, e.g. ["DE", "CA"]
    budget_per_year_eur: float = Field(..., gt=0)


class AnonymousOutcomeIn(BaseModel):
    """A past applicant's result. No student id is stored with it."""
    program_id: int
    gpa: float = Field(..., ge=0, le=4)
    ielts: float = Field(..., ge=0, le=9)
    year: int = Field(..., ge=2000, le=2100)
    admitted: bool


# ==============================================================================
# PARTNER AGENCY SERVICE MARKETPLACE, LEAD PIPELINE & REFERRAL BILLING SCHEMAS
# ==============================================================================
class PartnerRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    phone: str = Field(..., min_length=5, max_length=40)
    business_name: str = Field(..., min_length=2, max_length=200)
    categories: str = Field(..., min_length=2, max_length=300)
    service_areas: str = Field(..., min_length=2, max_length=300)
    website: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=2000)
    supporting_document_url: str | None = Field(default=None, max_length=500)
    supporting_document_name: str | None = Field(default=None, max_length=255)


class PartnerProfileUpdate(BaseModel):
    business_name: str = Field(..., min_length=2, max_length=200)
    categories: str = Field(..., min_length=2, max_length=300)
    contact_email: EmailStr
    contact_phone: str = Field(..., min_length=5, max_length=60)
    website: str | None = Field(default=None, max_length=255)
    service_areas: str = Field(..., min_length=2, max_length=300)
    description: str | None = Field(default=None, max_length=2000)
    supporting_document_url: str | None = Field(default=None, max_length=500)
    supporting_document_name: str | None = Field(default=None, max_length=255)


class PartnerAgencyOut(BaseModel):
    id: int
    user_id: int
    owner_name: str | None = None
    business_name: str
    categories: str
    contact_email: str
    contact_phone: str
    website: str | None = None
    service_areas: str
    description: str | None = None
    supporting_document_url: str | None = None
    supporting_document_name: str | None = None
    has_uploaded_document: bool = False
    verification_status: str
    verification_note: str | None = None
    verified_at: datetime | None = None
    profile_views: int = 0
    average_rating: float | None = None
    review_count: int = 0
    created_at: datetime
    updated_at: datetime


class PartnerVerificationDecision(BaseModel):
    decision: str = Field(..., pattern="^(approved|rejected|suspended|pending)$")
    verification_note: str | None = Field(default=None, max_length=1000)


class PartnerServiceCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    category: str = Field(..., min_length=2, max_length=80)
    destination_country: str = Field(..., min_length=2, max_length=120)
    description: str = Field(..., min_length=10, max_length=3000)
    price_usd: float = Field(..., gt=0, le=100000)
    duration_label: str | None = Field(default=None, max_length=100)
    deliverables: str | None = Field(default=None, max_length=2000)
    is_active: bool = True
    is_sponsored: bool = False
    sponsored_label: str | None = Field(default="Sponsored", max_length=80)


class PartnerServiceModerationRequest(BaseModel):
    moderation_status: str = Field(..., pattern="^(approved|flagged|removed)$")
    moderation_note: str | None = Field(default=None, max_length=1000)
    is_sponsored: bool | None = None
    sponsored_label: str | None = Field(default=None, max_length=80)


class PartnerServiceOut(BaseModel):
    id: int
    agency_id: int
    business_name: str
    agency_verified: bool
    agency_verification_status: str
    agency_categories: str
    agency_service_areas: str
    title: str
    category: str
    destination_country: str
    description: str
    price_usd: float
    duration_label: str | None = None
    deliverables: str | None = None
    is_active: bool
    is_sponsored: bool
    sponsored_label: str | None = None
    moderation_status: str
    moderation_note: str | None = None
    view_count: int = 0
    average_rating: float | None = None
    review_count: int = 0
    created_at: datetime
    updated_at: datetime


class PartnerInquiryCreate(BaseModel):
    service_id: int
    request_type: str = Field(default="inquiry", pattern="^(inquiry|booking)$")
    destination_country: str | None = Field(default=None, max_length=120)
    preferred_timeline: str | None = Field(default=None, max_length=100)
    message: str = Field(..., min_length=5, max_length=2000)


class PartnerInquiryStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(New|Contacted|Booked|Completed|Lost)$")


class PartnerMessageCreate(BaseModel):
    body: str = Field(..., min_length=1, max_length=2000)


class PartnerMessageOut(BaseModel):
    id: int
    inquiry_id: int
    sender_user_id: int
    sender_name: str
    sender_role: str
    body: str
    created_at: datetime


class PartnerReviewCreate(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    review_text: str | None = Field(default=None, max_length=1500)


class PartnerReviewModerationRequest(BaseModel):
    moderation_status: str = Field(..., pattern="^(visible|hidden|removed)$")
    moderation_note: str | None = Field(default=None, max_length=1000)


class PartnerReviewOut(BaseModel):
    id: int
    inquiry_id: int
    service_id: int
    service_title: str | None = None
    agency_id: int
    business_name: str | None = None
    student_id: int
    student_name: str
    rating: int
    review_text: str | None = None
    moderation_status: str
    moderation_note: str | None = None
    created_at: datetime


class CommissionRateUpdate(BaseModel):
    commission_rate: float = Field(..., ge=0.0, le=50.0)


class CommissionInvoiceStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(Pending|Paid|Cancelled)$")
    admin_note: str | None = Field(default=None, max_length=1000)


class CommissionInvoiceOut(BaseModel):
    id: int
    invoice_number: str
    inquiry_id: int
    agency_id: int
    business_name: str
    service_id: int
    service_title: str
    student_id: int
    student_name: str
    booking_amount: float
    commission_rate: float
    commission_amount: float
    status: str
    admin_note: str | None = None
    issued_at: datetime
    paid_at: datetime | None = None
    updated_at: datetime


class PartnerInquiryOut(BaseModel):
    id: int
    service_id: int
    service_title: str
    service_category: str
    agency_id: int
    business_name: str
    agency_verified: bool
    student_id: int
    student_name: str
    student_email: str
    request_type: str
    status: str
    destination_country: str | None = None
    preferred_timeline: str | None = None
    initial_message: str
    quoted_price_usd: float
    booked_at: datetime | None = None
    completed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    messages: list[PartnerMessageOut] = []
    review: PartnerReviewOut | None = None
    invoice: CommissionInvoiceOut | None = None
    can_review: bool = False


class PartnerAnalyticsOut(BaseModel):
    agency_id: int
    business_name: str
    verification_status: str
    profile_views: int
    service_views: int
    total_services: int
    active_services: int
    total_inquiries: int
    new_leads: int
    contacted_leads: int
    booked_leads: int
    completed_leads: int
    lost_leads: int
    total_bookings: int
    booking_conversion_rate: float
    completion_conversion_rate: float
    gross_completed_revenue: float
    current_commission_rate: float
    total_commission_pending: float
    total_commission_paid: float
    total_commission_cancelled: float
    average_rating: float | None = None
    review_count: int


# ==============================================================================
# CITY LIFE COMPARISON (Module 1, Feature 4) - Kamran
# ==============================================================================
class CityCostReportIn(BaseModel):
    """My real monthly costs in a city, in the city's local currency."""
    monthly_rent: float = Field(..., gt=0, le=20000)
    monthly_food: float = Field(..., gt=0, le=10000)
    monthly_transport: float = Field(..., ge=0, le=5000)


# ==============================================================================
# APPLICATION DECISION & OFFER TRACKER (Module 3, Feature 4) - Kamran
# ==============================================================================
class DecisionIn(BaseModel):
    status: str = Field(..., pattern="^(waiting|admitted|waitlisted|rejected)$")
    decided_on: str | None = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    reply_by: str | None = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    scholarship_offer: float = Field(0.0, ge=0, le=1_000_000)  # per year, local currency
    notes: str | None = Field(None, max_length=1000)
