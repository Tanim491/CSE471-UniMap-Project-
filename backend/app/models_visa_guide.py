"""Tables of the Visa Pathway Guide (leftover feature 1)."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models import utcnow


class VisaChecklistItem(Base):
    """One step of a student's visa checklist for one destination country."""
    __tablename__ = "visa_checklist_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    country_id: Mapped[int] = mapped_column(ForeignKey("countries.id", ondelete="CASCADE"), nullable=False)
    item: Mapped[str] = mapped_column(String(255), nullable=False)
    is_done: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_custom: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class EmbassyCache(Base):
    """Embassies/consulates of a destination in the student's home country (OpenStreetMap), saved 30 days."""
    __tablename__ = "embassy_cache"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    home_code: Mapped[str] = mapped_column(String(2), nullable=False)
    destination_code: Mapped[str] = mapped_column(String(2), nullable=False)
    data_json: Mapped[str] = mapped_column(Text, nullable=False)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
