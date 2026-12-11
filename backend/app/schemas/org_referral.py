import uuid
from datetime import date
from pydantic import BaseModel, Field


class VoucherCreate(BaseModel):
    organization_id: uuid.UUID
    contract_id: uuid.UUID | None = None
    voucher_number: str = Field(min_length=2, max_length=80)
    issue_date: date
    expiry_date: date | None = None
    employee_national_id: str = Field(min_length=10, max_length=20)
    employee_personnel_code: str | None = Field(default=None, max_length=50)
    employee_full_name: str = Field(min_length=2, max_length=200)
    patient_full_name: str = Field(min_length=2, max_length=200)
    patient_relation: str = Field(default="self", pattern="^(self|spouse|child|parent|other)$")
    patient_mobile: str = Field(min_length=10, max_length=20)
    max_sessions: int = Field(default=10, ge=1, le=50)
    max_tests: int = Field(default=2, ge=0, le=20)
    send_welcome_sms: bool = True
    note: str | None = Field(default=None, max_length=2000)


class VoucherBookAndConvert(BaseModel):
    counselor_id: uuid.UUID
    service_location_id: uuid.UUID | None = None
    scheduled_at: str
    duration_minutes: int = Field(default=45, ge=15, le=180)
    location: str | None = Field(default=None, max_length=200)
    note: str | None = Field(default=None, max_length=500)
    # فاز ۱۲۴b — نوع مشاورهٔ نوبت معرفی‌نامه؛ «online» گفتگوی چت را متصل می‌کند
    session_type: str | None = Field(default=None, max_length=20)


class VoucherRowConsume(BaseModel):
    service_kind: str = Field(default="counseling", pattern="^(counseling|psych_test)$")
    service_date: date | None = None
    appointment_id: uuid.UUID | None = None
    session_id: uuid.UUID | None = None
    psych_attempt_id: uuid.UUID | None = None
    gross_amount: float = Field(default=0, ge=0)
    org_share_amount: float = Field(default=0, ge=0)
    applicant_share_amount: float = Field(default=0, ge=0)
    client_confirmed: bool = True
    note: str | None = Field(default=None, max_length=500)


class CaseTestAssignCreate(BaseModel):
    test_id: uuid.UUID
    voucher_id: uuid.UUID | None = None
    execution_mode: str = Field(default="in_clinic", pattern="^(in_clinic|online_link)$")
    counselor_note: str | None = Field(default=None, max_length=1000)
