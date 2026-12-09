import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class AppointmentCreate(BaseModel):
    case_id: uuid.UUID
    counselor_id: uuid.UUID | None = None
    scheduled_at: datetime
    duration_minutes: int | None = Field(default=None, ge=5, le=480)
    location: str | None = Field(default=None, max_length=200)
    note: str | None = Field(default=None, max_length=500)
    # فاز ۱۱۴ - نوع مشاوره: in_person | phone | online (صوتی/تصویری)
    session_type: str | None = Field(default=None, max_length=20)
    # فاز ۲۸ - B06/B07: خدمت (باید فعال باشد) + snapshot قیمت خودکار از تعرفه
    service_id: uuid.UUID | None = None


class AppointmentUpdate(BaseModel):
    scheduled_at: datetime | None = None
    # فاز ۱۱۴ - نوع مشاوره
    session_type: str | None = Field(default=None, max_length=20)
    duration_minutes: int | None = Field(default=None, ge=5, le=480)
    location: str | None = Field(default=None, max_length=200)
    note: str | None = Field(default=None, max_length=500)
    status: str | None = Field(default=None, pattern="^(done|cancelled|no_show)$")
    # فاز ۱۱۸ — علت تغییر نوبت (بند ۵-۳ سند فرایند؛ در audit ثبت می‌شود)
    reschedule_reason: str | None = Field(default=None, max_length=300)


class SessionCreate(BaseModel):
    occurred_at: datetime
    appointment_id: uuid.UUID | None = None
    content: dict[str, Any] = Field(default_factory=dict)


class SessionNoteUpdate(BaseModel):
    content: dict[str, Any] = Field(default_factory=dict)
    expected_version: int | None = None
