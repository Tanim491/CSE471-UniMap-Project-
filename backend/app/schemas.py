from datetime import datetime
from pydantic import BaseModel, EmailStr, Field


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
    min_funds_amount: float
    currency: str
    holding_period_months: int = 0
    accepted_sponsors: str | None = None
    blocked_account_required: bool = False
    loan_accepted: bool = True
    official_source_url: str | None = None


class ProofOfFundsOut(ProofOfFundsCreate):
    id: int
    last_verified_at: datetime
    model_config = {"from_attributes": True}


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
    degree_level: str | None = None
    deadline: str | None = None
    requirements: str | None = None
    tasks: list[RoadmapTaskOut] = []
    model_config = {"from_attributes": True}
