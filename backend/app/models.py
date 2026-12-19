from datetime import datetime, timezone
from sqlalchemy import (
    String, Integer, Float, Boolean, Text, DateTime, ForeignKey, UniqueConstraint
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ==============================================================================
# 1. USERS & AUTH
# ==============================================================================
class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # student | mentor | admin

    # Student-specific fields
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    country_of_residence: Mapped[str | None] = mapped_column(String(100), nullable=True)

    # Mentor-specific fields
    university: Mapped[str | None] = mapped_column(String(200), nullable=True)
    program: Mapped[str | None] = mapped_column(String(200), nullable=True)
    graduation_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    institutional_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    mentor_status: Mapped[str | None] = mapped_column(String(20), nullable=True)  # pending | approved | rejected
    mentor_review_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Verification & status
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    shortlists: Mapped[list["StudentShortlist"]] = relationship("StudentShortlist", back_populates="student", cascade="all, delete-orphan")
    alerts: Mapped[list["Alert"]] = relationship("Alert", back_populates="user", cascade="all, delete-orphan")


# ==============================================================================
# 2. ADMIN REFERENCE DATA (All track last_verified_at)
# ==============================================================================
class Country(Base):
    __tablename__ = "countries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    iso_code: Mapped[str] = mapped_column(String(10), unique=True, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False)
    language: Mapped[str | None] = mapped_column(String(100), nullable=True)
    capital: Mapped[str | None] = mapped_column(String(100), nullable=True)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    cities: Mapped[list["City"]] = relationship("City", back_populates="country", cascade="all, delete-orphan")
    universities: Mapped[list["University"]] = relationship("University", back_populates="country")


class City(Base):
    __tablename__ = "cities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    monthly_rent: Mapped[float] = mapped_column(Float, default=0.0)
    monthly_food: Mapped[float] = mapped_column(Float, default=0.0)
    monthly_transport: Mapped[float] = mapped_column(Float, default=0.0)
    health_insurance: Mapped[float] = mapped_column(Float, default=0.0)
    misc_cost: Mapped[float] = mapped_column(Float, default=0.0)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    country: Mapped["Country"] = relationship("Country", back_populates="cities")


class University(Base):
    __tablename__ = "universities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False)
    city_id: Mapped[int | None] = mapped_column(ForeignKey("cities.id", ondelete="SET NULL"), nullable=True)
    website: Mapped[str | None] = mapped_column(String(255), nullable=True)
    ranking: Mapped[int | None] = mapped_column(Integer, nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    country: Mapped["Country"] = relationship("Country", back_populates="universities")
    programs: Mapped[list["Program"]] = relationship("Program", back_populates="university", cascade="all, delete-orphan")


class Program(Base):
    __tablename__ = "programs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    university_id: Mapped[int] = mapped_column(ForeignKey("universities.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    degree_level: Mapped[str] = mapped_column(String(50), nullable=False)  # Bachelors | Masters | PhD
    field: Mapped[str] = mapped_column(String(120), nullable=False)
    tuition_fee: Mapped[float] = mapped_column(Float, default=0.0)
    application_fee: Mapped[float] = mapped_column(Float, default=0.0)
    deadline: Mapped[str | None] = mapped_column(String(50), nullable=True)  # YYYY-MM-DD
    requirements: Mapped[str | None] = mapped_column(Text, nullable=True)
    language: Mapped[str] = mapped_column(String(60), default="English")
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    university: Mapped["University"] = relationship("University", back_populates="programs")


class Scholarship(Base):
    __tablename__ = "scholarships"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    degree_level: Mapped[str] = mapped_column(String(50), nullable=False)
    amount: Mapped[float] = mapped_column(Float, default=0.0)
    deadline: Mapped[str | None] = mapped_column(String(50), nullable=True)
    eligibility_criteria: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_combinable: Mapped[bool] = mapped_column(Boolean, default=False)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class VisaRule(Base):
    __tablename__ = "visa_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False)
    nationality: Mapped[str] = mapped_column(String(100), default="All")
    visa_type: Mapped[str] = mapped_column(String(120), nullable=False)
    processing_time: Mapped[str | None] = mapped_column(String(100), nullable=True)
    required_documents: Mapped[str | None] = mapped_column(Text, nullable=True)
    part_time_work_rules: Mapped[str | None] = mapped_column(Text, nullable=True)
    post_study_work_rules: Mapped[str | None] = mapped_column(Text, nullable=True)
    official_source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ProofOfFundsRule(Base):
    __tablename__ = "proof_of_funds_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False)
    min_funds_amount: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False)
    holding_period_months: Mapped[int] = mapped_column(Integer, default=0)
    accepted_sponsors: Mapped[str | None] = mapped_column(Text, nullable=True)
    blocked_account_required: Mapped[bool] = mapped_column(Boolean, default=False)
    loan_accepted: Mapped[bool] = mapped_column(Boolean, default=True)
    depreciation_buffer_percent: Mapped[float] = mapped_column(Float, default=5.0, nullable=False)
    official_source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ==============================================================================
# 3. MODERATION QUEUES (Policy Changes, Tips, Admission Outcomes)
# ==============================================================================
class PolicyChange(Base):
    __tablename__ = "policy_changes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)  # work_rights | visa_cap | financial_threshold | language
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    official_source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | published | rejected
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CountryTip(Base):
    __tablename__ = "country_tips"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False)
    author_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | approved | rejected
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AdmissionOutcome(Base):
    __tablename__ = "admission_outcomes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"), nullable=False)
    gpa: Mapped[float] = mapped_column(Float, nullable=False)
    test_score: Mapped[str | None] = mapped_column(String(100), nullable=True)
    admission_year: Mapped[int] = mapped_column(Integer, nullable=False)
    decision: Mapped[str] = mapped_column(String(20), nullable=False)  # admitted | rejected
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | approved | rejected
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ==============================================================================
# 4. SHORTLISTS, ROADMAP TASKS, CHANGE LOGGING & ALERTS
# ==============================================================================
class StudentShortlist(Base):
    __tablename__ = "student_shortlists"
    __table_args__ = (UniqueConstraint("student_id", "program_id", name="uq_student_program"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="interested")  # interested | preparing | applied
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reminder_14d_sent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    reminder_3d_sent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    student: Mapped["User"] = relationship("User", back_populates="shortlists")
    program: Mapped["Program"] = relationship("Program")
    roadmap_tasks: Mapped[list["RoadmapTask"]] = relationship(
        "RoadmapTask",
        back_populates="shortlist",
        cascade="all, delete-orphan",
    )


class RoadmapTask(Base):
    __tablename__ = "roadmap_tasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shortlist_id: Mapped[int] = mapped_column(
        ForeignKey("student_shortlists.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    task_type: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    due_date: Mapped[str | None] = mapped_column(String(50), nullable=True)  # YYYY-MM-DD
    offset_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_custom: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    shortlist: Mapped["StudentShortlist"] = relationship("StudentShortlist", back_populates="roadmap_tasks")


class ChangeLog(Base):
    __tablename__ = "change_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    field_changed: Mapped[str] = mapped_column(String(100), nullable=False)
    old_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    new_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    changed_by_admin_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False)
    entity_id: Mapped[int] = mapped_column(Integer, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    user: Mapped["User"] = relationship("User", back_populates="alerts")


# ==============================================================================
# 5. MENTOR MATCHING, SLOTS, SESSIONS, RATINGS & LABELED PAID SERVICES
# ==============================================================================
class MentorProfile(Base):
    __tablename__ = "mentor_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    mentor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    country: Mapped[str] = mapped_column(String(120), nullable=False)
    university: Mapped[str] = mapped_column(String(200), nullable=False)
    field: Mapped[str] = mapped_column(String(120), nullable=False)
    degree_level: Mapped[str] = mapped_column(String(50), default="Masters", nullable=False)
    background: Mapped[str] = mapped_column(Text, nullable=False)
    bio: Mapped[str | None] = mapped_column(Text, nullable=True)
    languages: Mapped[str | None] = mapped_column(String(120), default="English", nullable=True)
    is_accepting_bookings: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    mentor: Mapped["User"] = relationship("User", foreign_keys=[mentor_id])


class MentorSlot(Base):
    __tablename__ = "mentor_slots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    mentor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    timezone_name: Mapped[str] = mapped_column(String(64), default="UTC", nullable=False)
    topic: Mapped[str | None] = mapped_column(String(200), nullable=True)
    is_booked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    mentor: Mapped["User"] = relationship("User", foreign_keys=[mentor_id])


class MentorBooking(Base):
    __tablename__ = "mentor_bookings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    slot_id: Mapped[int] = mapped_column(ForeignKey("mentor_slots.id", ondelete="CASCADE"), nullable=False)
    mentor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)  # pending | confirmed | rescheduled | cancelled | completed
    scheduled_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    scheduled_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    applicant_country: Mapped[str | None] = mapped_column(String(120), nullable=True)
    applicant_field: Mapped[str | None] = mapped_column(String(120), nullable=True)
    applicant_degree_level: Mapped[str | None] = mapped_column(String(50), nullable=True)
    applicant_background: Mapped[str | None] = mapped_column(Text, nullable=True)
    topic_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    mentor_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    calendar_provider: Mapped[str] = mapped_column(String(30), default="ics_fallback", nullable=False)
    google_event_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    calendar_event_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    meeting_link: Mapped[str] = mapped_column(String(500), nullable=False)
    ics_sequence: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    slot: Mapped["MentorSlot"] = relationship("MentorSlot", foreign_keys=[slot_id])
    mentor: Mapped["User"] = relationship("User", foreign_keys=[mentor_id])
    student: Mapped["User"] = relationship("User", foreign_keys=[student_id])
    review: Mapped["MentorReview | None"] = relationship("MentorReview", back_populates="booking", uselist=False, cascade="all, delete-orphan")


class MentorReview(Base):
    __tablename__ = "mentor_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("mentor_bookings.id", ondelete="CASCADE"), unique=True, nullable=False)
    mentor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    was_helpful: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    booking: Mapped["MentorBooking"] = relationship("MentorBooking", back_populates="review")


class PaidService(Base):
    __tablename__ = "paid_services"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    price_usd: Mapped[float] = mapped_column(Float, nullable=False)
    badge_label: Mapped[str] = mapped_column(String(60), default="Labeled Paid Service", nullable=False)
    cta_note: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


# ==============================================================================
# 6. CENTRALIZED APPLICATION VAULT & ADMIN DOCUMENT FORMATTING RULES
# ==============================================================================
class VaultDocument(Base):
    __tablename__ = "vault_documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    doc_type: Mapped[str] = mapped_column(String(50), nullable=False)  # transcript | test_score | passport | sop | cv | recommendation_letter | other
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_backend: Mapped[str] = mapped_column(String(30), default="local", nullable=False)  # local | supabase
    storage_key: Mapped[str] = mapped_column(String(500), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(120), nullable=False)
    file_extension: Mapped[str] = mapped_column(String(20), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    page_count: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Automated verification checks
    legibility_status: Mapped[str] = mapped_column(String(20), default="passed", nullable=False)  # passed | warning | failed
    legibility_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    test_type: Mapped[str | None] = mapped_column(String(40), nullable=True)  # IELTS | TOEFL | GRE | GMAT | SAT
    test_date: Mapped[str | None] = mapped_column(String(20), nullable=True)  # YYYY-MM-DD
    validity_status: Mapped[str] = mapped_column(String(20), default="n/a", nullable=False)  # n/a | valid | expiring_soon | expired
    validity_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Privacy: shared with no one unless student chooses
    is_shared: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    student: Mapped["User"] = relationship("User", foreign_keys=[student_id])


class ProgramDocumentRule(Base):
    __tablename__ = "program_document_rules"
    __table_args__ = (UniqueConstraint("program_id", "doc_type", name="uq_program_doc_rule"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"), nullable=False, index=True)
    doc_type: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    is_required: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    allowed_format: Mapped[str] = mapped_column(String(80), default="pdf", nullable=False)  # e.g. "pdf" or "pdf,jpg,png"
    max_size_mb: Mapped[float] = mapped_column(Float, default=5.0, nullable=False)
    max_pages: Mapped[int | None] = mapped_column(Integer, nullable=True)
    naming_pattern: Mapped[str] = mapped_column(String(160), default="{student}_{doc_type}", nullable=False)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    program: Mapped["Program"] = relationship("Program", foreign_keys=[program_id])


# ==============================================================================
# 7. REAL NET COST ESTIMATOR (Module 2, Feature 1)
# ==============================================================================
class OneTimeCost(Base):
    """A cost paid once, in year 1 only (visa fee, flight, language test, setup).

    Stored per country, in that country's currency (Country.currency).
    is_hidden marks costs that university pages usually leave out.
    """
    __tablename__ = "one_time_costs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    note: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class ExchangeRate(Base):
    """Cache of Frankfurter rates: 1 base = rate target. One row per currency pair."""
    __tablename__ = "exchange_rates"
    __table_args__ = (UniqueConstraint("base", "target", name="uq_exchange_rate_pair"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    base: Mapped[str] = mapped_column(String(3), nullable=False)
    target: Mapped[str] = mapped_column(String(3), nullable=False)
    rate: Mapped[float] = mapped_column(Float, nullable=False)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CostEstimate(Base):
    """A student's saved cost estimate for one program.

    The inputs are stored so the estimate can be recalculated later.
    The two totals are cached results, in the program country's currency.
    """
    __tablename__ = "cost_estimates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"), nullable=False)
    scholarship_id: Mapped[int | None] = mapped_column(ForeignKey("scholarships.id", ondelete="SET NULL"), nullable=True)
    living_style: Mapped[str] = mapped_column(String(20), default="shared_flat", nullable=False)  # shared_flat | studio | dorm
    currency: Mapped[str] = mapped_column(String(3), default="BDT", nullable=False)  # student's display currency

    part_time_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    hours_per_week: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    hourly_wage: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    working_weeks: Mapped[int] = mapped_column(Integer, default=40, nullable=False)

    total_cost_year1: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    real_net_cost_year1: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    program: Mapped["Program"] = relationship("Program")
    scholarship: Mapped["Scholarship | None"] = relationship("Scholarship")


# ==============================================================================
# 8. PERSONALIZED RECOMMENDATIONS & ADMISSION CHANCE (Module 1, Feature 2)
# ==============================================================================
class AcademicProfile(Base):
    """One academic profile per student, used to recommend programs."""
    __tablename__ = "academic_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    qualification: Mapped[str] = mapped_column(String(20), nullable=False)  # HSC | Bachelors | Masters
    gpa: Mapped[float] = mapped_column(Float, nullable=False)  # 4.0 scale
    ielts: Mapped[float] = mapped_column(Float, nullable=False)
    field: Mapped[str] = mapped_column(String(120), nullable=False)
    preferred_countries: Mapped[str] = mapped_column(String(120), nullable=False)  # ISO codes, e.g. "DE,CA"
    budget_per_year_eur: Mapped[float] = mapped_column(Float, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    student: Mapped["User"] = relationship("User")


# ==============================================================================
# 9. PARTNER AGENCY SERVICE MARKETPLACE, LEAD PIPELINE & REFERRAL BILLING
# ==============================================================================
class PlatformSetting(Base):
    __tablename__ = "platform_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    key: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    value: Mapped[str] = mapped_column(String(255), nullable=False)
    updated_by_admin_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class PartnerAgency(Base):
    __tablename__ = "partner_agencies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    business_name: Mapped[str] = mapped_column(String(200), nullable=False)
    categories: Mapped[str] = mapped_column(String(300), nullable=False)
    contact_email: Mapped[str] = mapped_column(String(255), nullable=False)
    contact_phone: Mapped[str] = mapped_column(String(60), nullable=False)
    website: Mapped[str | None] = mapped_column(String(255), nullable=True)
    service_areas: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    supporting_document_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    supporting_document_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    supporting_document_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    verification_status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)  # pending | approved | rejected | suspended
    verification_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    profile_views: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user: Mapped["User"] = relationship("User", foreign_keys=[user_id])
    services: Mapped[list["PartnerService"]] = relationship("PartnerService", back_populates="agency", cascade="all, delete-orphan")
    inquiries: Mapped[list["PartnerInquiry"]] = relationship("PartnerInquiry", back_populates="agency", cascade="all, delete-orphan")
    invoices: Mapped[list["CommissionInvoice"]] = relationship("CommissionInvoice", back_populates="agency", cascade="all, delete-orphan")
    reviews: Mapped[list["PartnerReview"]] = relationship("PartnerReview", back_populates="agency", cascade="all, delete-orphan")


class PartnerService(Base):
    __tablename__ = "partner_services"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    agency_id: Mapped[int] = mapped_column(ForeignKey("partner_agencies.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    destination_country: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    price_usd: Mapped[float] = mapped_column(Float, nullable=False)
    duration_label: Mapped[str | None] = mapped_column(String(100), nullable=True)
    deliverables: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_sponsored: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sponsored_label: Mapped[str | None] = mapped_column(String(80), default="Sponsored", nullable=True)
    moderation_status: Mapped[str] = mapped_column(String(20), default="approved", nullable=False)  # approved | flagged | removed
    moderation_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    view_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    agency: Mapped["PartnerAgency"] = relationship("PartnerAgency", back_populates="services")
    inquiries: Mapped[list["PartnerInquiry"]] = relationship("PartnerInquiry", back_populates="service", cascade="all, delete-orphan")
    reviews: Mapped[list["PartnerReview"]] = relationship("PartnerReview", back_populates="service", cascade="all, delete-orphan")


class PartnerInquiry(Base):
    __tablename__ = "partner_inquiries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    service_id: Mapped[int] = mapped_column(ForeignKey("partner_services.id", ondelete="CASCADE"), nullable=False, index=True)
    agency_id: Mapped[int] = mapped_column(ForeignKey("partner_agencies.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    request_type: Mapped[str] = mapped_column(String(20), default="inquiry", nullable=False)  # inquiry | booking
    status: Mapped[str] = mapped_column(String(20), default="New", nullable=False)  # New | Contacted | Booked | Completed | Lost
    destination_country: Mapped[str | None] = mapped_column(String(120), nullable=True)
    preferred_timeline: Mapped[str | None] = mapped_column(String(100), nullable=True)
    initial_message: Mapped[str] = mapped_column(Text, nullable=False)
    quoted_price_usd: Mapped[float] = mapped_column(Float, nullable=False)
    booked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    service: Mapped["PartnerService"] = relationship("PartnerService", back_populates="inquiries")
    agency: Mapped["PartnerAgency"] = relationship("PartnerAgency", back_populates="inquiries")
    student: Mapped["User"] = relationship("User", foreign_keys=[student_id])
    messages: Mapped[list["PartnerInquiryMessage"]] = relationship(
        "PartnerInquiryMessage",
        back_populates="inquiry",
        cascade="all, delete-orphan",
        order_by="PartnerInquiryMessage.created_at.asc()",
    )
    review: Mapped["PartnerReview | None"] = relationship("PartnerReview", back_populates="inquiry", uselist=False, cascade="all, delete-orphan")
    invoice: Mapped["CommissionInvoice | None"] = relationship("CommissionInvoice", back_populates="inquiry", uselist=False, cascade="all, delete-orphan")


class PartnerInquiryMessage(Base):
    __tablename__ = "partner_inquiry_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inquiry_id: Mapped[int] = mapped_column(ForeignKey("partner_inquiries.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    sender_role: Mapped[str] = mapped_column(String(20), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    inquiry: Mapped["PartnerInquiry"] = relationship("PartnerInquiry", back_populates="messages")
    sender: Mapped["User"] = relationship("User", foreign_keys=[sender_user_id])


class PartnerReview(Base):
    __tablename__ = "partner_reviews"
    __table_args__ = (UniqueConstraint("inquiry_id", name="uq_partner_review_inquiry"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    inquiry_id: Mapped[int] = mapped_column(ForeignKey("partner_inquiries.id", ondelete="CASCADE"), unique=True, nullable=False)
    service_id: Mapped[int] = mapped_column(ForeignKey("partner_services.id", ondelete="CASCADE"), nullable=False, index=True)
    agency_id: Mapped[int] = mapped_column(ForeignKey("partner_agencies.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    review_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    moderation_status: Mapped[str] = mapped_column(String(20), default="visible", nullable=False)  # visible | hidden | removed
    moderation_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    inquiry: Mapped["PartnerInquiry"] = relationship("PartnerInquiry", back_populates="review")
    service: Mapped["PartnerService"] = relationship("PartnerService", back_populates="reviews")
    agency: Mapped["PartnerAgency"] = relationship("PartnerAgency", back_populates="reviews")
    student: Mapped["User"] = relationship("User", foreign_keys=[student_id])


class CommissionInvoice(Base):
    __tablename__ = "commission_invoices"
    __table_args__ = (UniqueConstraint("inquiry_id", name="uq_commission_invoice_inquiry"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    invoice_number: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    inquiry_id: Mapped[int] = mapped_column(ForeignKey("partner_inquiries.id", ondelete="CASCADE"), unique=True, nullable=False)
    agency_id: Mapped[int] = mapped_column(ForeignKey("partner_agencies.id", ondelete="CASCADE"), nullable=False, index=True)
    service_id: Mapped[int] = mapped_column(ForeignKey("partner_services.id", ondelete="CASCADE"), nullable=False)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    booking_amount: Mapped[float] = mapped_column(Float, nullable=False)
    commission_rate: Mapped[float] = mapped_column(Float, nullable=False)
    commission_amount: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="Pending", nullable=False)  # Pending | Paid | Cancelled
    admin_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    inquiry: Mapped["PartnerInquiry"] = relationship("PartnerInquiry", back_populates="invoice")
    agency: Mapped["PartnerAgency"] = relationship("PartnerAgency", back_populates="invoices")
    service: Mapped["PartnerService"] = relationship("PartnerService", foreign_keys=[service_id])
    student: Mapped["User"] = relationship("User", foreign_keys=[student_id])


# ==============================================================================
# 10. CITY LIFE COMPARISON (Module 1, Feature 4) - Kamran
# ==============================================================================
class CityLifeSnapshot(Base):
    """Public "starting standard" data for one city, from free open APIs.

    The first students see real living standards (climate, shops, transport,
    healthcare near campus) before any student has reviewed the city.
    Refreshed when older than 30 days.
    """
    __tablename__ = "city_life_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    city_id: Mapped[int] = mapped_column(ForeignKey("cities.id", ondelete="CASCADE"), unique=True, nullable=False)
    # Climate of the last full year (Open-Meteo archive API)
    avg_temp_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    warmest_month_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    coldest_month_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    rainy_days_per_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Places within 2 km of the main campus (OpenStreetMap Overpass API)
    supermarkets: Mapped[int | None] = mapped_column(Integer, nullable=True)
    transit_stops: Mapped[int | None] = mapped_column(Integer, nullable=True)
    healthcare_places: Mapped[int | None] = mapped_column(Integer, nullable=True)
    source: Mapped[str] = mapped_column(String(255), default="")
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CityCostReport(Base):
    """A student's own monthly costs in a city (one report per student per city),
    in the city's local currency. Shown as an average once 5 reports exist."""
    __tablename__ = "city_cost_reports"
    __table_args__ = (UniqueConstraint("student_id", "city_id", name="uq_city_cost_report"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    city_id: Mapped[int] = mapped_column(ForeignKey("cities.id", ondelete="CASCADE"), nullable=False, index=True)
    monthly_rent: Mapped[float] = mapped_column(Float, nullable=False)
    monthly_food: Mapped[float] = mapped_column(Float, nullable=False)
    monthly_transport: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


# ==============================================================================
# 11. APPLICATION DECISION & OFFER TRACKER (Module 3, Feature 4) - Kamran
# ==============================================================================
class ApplicationDecision(Base):
    """The result of one application: waiting, admitted, waitlisted or rejected.

    scholarship_offer = money per year the university offered with the admit,
    in the program country's currency. reply_by = last day to accept the offer.
    """
    __tablename__ = "application_decisions"
    __table_args__ = (UniqueConstraint("student_id", "program_id", name="uq_decision_student_program"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    program_id: Mapped[int] = mapped_column(ForeignKey("programs.id", ondelete="CASCADE"), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="waiting", nullable=False)  # waiting | admitted | waitlisted | rejected
    decided_on: Mapped[str | None] = mapped_column(String(10), nullable=True)  # YYYY-MM-DD
    reply_by: Mapped[str | None] = mapped_column(String(10), nullable=True)  # YYYY-MM-DD
    scholarship_offer: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    outcome_shared: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    program: Mapped["Program"] = relationship("Program")
