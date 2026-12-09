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
