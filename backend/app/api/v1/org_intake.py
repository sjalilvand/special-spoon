"""فاز ۱۱۲ — API پذیرش سازمانی (سند فرایند پذیرش/رزرو/خدمات مشاوره).

مسیرها (بند ۱۲ سند — با حفظ الگوی مسیرهای موجود):

- GET/PUT ``/organizations/{org_id}/intake-policy``          — قواعد پذیرش سازمان (بند ۱۰)
- GET  ``/organizations/{org_id}/referrals``                 — فهرست معرفی‌نامه‌ها
- POST ``/organizations/{org_id}/referrals``                 — ثبت معرفی‌نامه + یافتن/ساخت متقاضی
- GET  ``/organization-referrals``                           — کارتابل معرفی‌نامه‌ها (چند سازمانی)
- GET  ``/organization-referrals/{id}``                      — جزئیات + تاریخچهٔ کنترل مدارک
- POST ``/organization-referrals/{id}/file``                 — بارگذاری اسکن معرفی‌نامه (اسکن AV)
- POST ``/organization-referrals/{id}/verify``               — ثبت نتیجهٔ کنترل کارت ملی/پیامک/معرفی‌نامه
- POST ``/organization-referrals/{id}/accept``               — تأیید پذیرش سازمانی → اتصال به درخواست مشاوره
- POST ``/organization-referrals/{id}/reject``               — رد معرفی‌نامه با ثبت علت
- GET/POST ``/organizations/{org_id}/service-records``       — رکورد اداری خدمت ارائه‌شده
- GET  ``/organizations/{org_id}/service-report``            — گزارش تجمیعی سازمانی (بدون محتوای بالینی)

محرمانگی (بند ۱۴ سند): این ماژول فقط دادهٔ اداری حمل می‌کند؛ یادداشت
بالینی در پرونده/جلسه می‌ماند و در گزارش سازمانی بازتاب ندارد.
"""
from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Response,
    UploadFile,
)
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.appointment import Appointment
from app.models.case import Case
from app.models.consultation import ConsultationRequest
from app.models.org_contract import Contract, ContractCounselor, ContractLocation, ContractTest, Organization
from app.models.org_intake import (
    INTAKE_TYPES,
    REFERRAL_METHODS,
    SERVICE_RECORD_STATUSES,
    VERIFY_METHODS,
    VERIFY_RESULTS,
    OrganizationIntakePolicy,
    OrganizationReferral,
    OrganizationServiceRecord,
    ReferralVerification,
)
from app.models.people import Applicant, Counselor, ServiceLocation
from app.models.psych_test import PsychTest
from app.models.user import User, UserStatus
from app.services.audit import record_audit
from app.services import av_scan
from app.services import object_storage as objstore

router = APIRouter()

WRITE_ROLES = {"SYSTEM_ADMIN", "RECEPTION", "ORG_OFFICER", "ORG_MANAGER"}
READ_ROLES = WRITE_ROLES | {"TECHNICAL_SUPERVISOR", "FINANCE_OFFICER"}


def _roles(actor: User) -> set[str]:
    return {r.code for r in actor.roles}


def _require_read(actor: User) -> None:
    if not (_roles(actor) & READ_ROLES):
        raise HTTPException(status_code=403, detail="دسترسی به پذیرش سازمانی مجاز نیست")


def _require_write(actor: User) -> None:
    if not (_roles(actor) & WRITE_ROLES):
        raise HTTPException(status_code=403, detail="ثبت/ویرایش پذیرش سازمانی برای نقش شما مجاز نیست")


def _org_scope_ok(actor: User, org_id: uuid.UUID) -> None:
    """فاز ۷۴ — ایزولاسیون سازمانی: مدیر سازمان فقط سازمان خودش."""
    roles = _roles(actor)
    if "SYSTEM_ADMIN" in roles:
        return
    if actor.organization_id is not None and actor.organization_id == org_id:
        return
    if "ORG_MANAGER" in roles or "ORG_OFFICER" in roles:
        raise HTTPException(status_code=403, detail="این سازمان در محدودهٔ دسترسی شما نیست")
    # پذیرش/سایر نقش‌های مجاز به همهٔ سازمان‌ها دسترسی مرکزی دارند
    return


def _get_org_or_404(db: Session, org_id: uuid.UUID) -> Organization:
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="سازمان یافت نشد")
    return org


def _get_policy(db: Session, org_id: uuid.UUID) -> OrganizationIntakePolicy:
    policy = db.scalar(select(OrganizationIntakePolicy).where(OrganizationIntakePolicy.organization_id == org_id))
    if policy is None:
        policy = OrganizationIntakePolicy(organization_id=org_id)
        db.add(policy)
        db.commit()
        db.refresh(policy)
    return policy


def _referral_out(db: Session, r: OrganizationReferral) -> dict:
    applicant = db.get(Applicant, r.applicant_id) if r.applicant_id else None
    org = db.get(Organization, r.organization_id)
    # فاز ۱۱۳ — شفافیت زنجیرهٔ خدمت: وضعیت درخواست مشاوره، پرونده و نوبت
    cr = db.get(ConsultationRequest, r.consultation_request_id) if r.consultation_request_id else None
    case = db.get(Case, cr.case_id) if cr is not None and cr.case_id else None
    booking = _booking_out(db, cr.case_id) if cr is not None and cr.case_id else None
    consult_status = cr.status if cr is not None else None
    return {
        "id": str(r.id),
        "organization_id": str(r.organization_id),
        "organization_name": org.name if org else None,
        "applicant_id": str(r.applicant_id) if r.applicant_id else None,
        "applicant_name": f"{applicant.first_name} {applicant.last_name}".strip() if applicant else None,
        "applicant_national_id": applicant.national_id if applicant else None,
        "applicant_mobile": applicant.mobile if applicant else None,
        "consultation_request_id": str(r.consultation_request_id) if r.consultation_request_id else None,
        "consultation_status": consult_status,
        "case_id": str(case.id) if case else None,
        "case_number": case.case_number if case else None,
        "booking": booking,
        "next_step": _next_step(r, consult_status, booking),
        "referral_no": r.referral_no,
        "referral_date": r.referral_date.isoformat() if r.referral_date else None,
        "valid_until": r.valid_until.isoformat() if r.valid_until else None,
        "file_name": r.file_name,
        "has_file": bool(r.file_path),
        "file_scan_status": r.file_scan_status,
        "status": r.status,
        "verify_note": r.verify_note,
        "verified_at": r.verified_at.isoformat() if r.verified_at else None,
        "accepted_at": r.accepted_at.isoformat() if r.accepted_at else None,
        "created_at": r.created_at.isoformat() if r.created_at else None,
    }


def _booking_out(db: Session, case_id: uuid.UUID | None) -> dict | None:
    """فاز ۱۱۳ — وضعیت نوبت از زنجیرهٔ درخواست ← پرونده ← نوبت."""
    if case_id is None:
        return None
    appt = db.scalar(
        select(Appointment)
        .where(Appointment.case_id == case_id)
        .order_by(Appointment.scheduled_at.desc())
        .limit(1)
    )
    if appt is None:
        return {"has_booking": False, "status": None, "scheduled_at": None, "counselor": None}
    counselor_name = None
    if appt.counselor_id:
        c = db.get(Counselor, appt.counselor_id)
        if c:
            counselor_name = f"{c.first_name} {c.last_name}".strip()
    return {
        "has_booking": True,
        "status": appt.status,
        "scheduled_at": appt.scheduled_at.isoformat() if appt.scheduled_at else None,
        "duration_minutes": appt.duration_minutes,
        "location": appt.location,
        "counselor": counselor_name,
    }


def _next_step(r: OrganizationReferral, consult_status: str | None, booking: dict | None) -> str:
    """فاز ۱۱۳ — راهنمای گام بعدی برای کاهش خطای کاربر (بند ۶ سند)."""
    if r.status == "pending":
        return "کنترل مدارک (کارت ملی/پیامک/معرفی‌نامه) را انجام دهید؛ سپس تأیید پذیرش فعال می‌شود."
    if r.status == "mismatch":
        return "مغایرت مدارک ثبت شده است — پس از رفع، کنترل مدارک را تکرار کنید."
    if r.status == "verified":
        return "کنترل مدارک موفق است — «تأیید پذیرش» را ثبت کنید تا درخواست مشاوره ساخته شود."
    if r.status in ("rejected", "cancelled"):
        return "این معرفی‌نامه بسته شده است."
    # accepted
    if consult_status in ("new", "in_review"):
        return "درخواست مشاوره ساخته شده — از صفحهٔ «درخواست‌های مشاوره» به پرونده تبدیل و نوبت رزرو کنید."
    if consult_status == "converted":
        if booking and booking.get("has_booking") and booking.get("status") == "scheduled":
            return "نوبت رزرو شده است — منتظر جلسه؛ پس از جلسه، خدمت را در تب «خدمات و گزارش» ثبت کنید."
        return "پرونده ساخته شده است ولی نوبت رزرو نشده — از پرونده برای این متقاضی نوبت ثبت کنید."
    if consult_status == "archived":
        return "درخواست بایگانی شده است."
    return "در انتظار پیگیری پذیرش."


def _policy_out(p: OrganizationIntakePolicy) -> dict:
    return {
        "organization_id": str(p.organization_id),
        "referral_method": p.referral_method,
        "booking_required": p.booking_required,
        "require_id_card": p.require_id_card,
        "require_sms_match": p.require_sms_match,
        "require_file": p.require_file,
        "referral_validity_days": p.referral_validity_days,
        "session_cap": p.session_cap,
        "note": p.note,
    }


def _latest_contract(db: Session, org_id: uuid.UUID) -> tuple[Contract | None, bool]:
    """فاز ۱۱۳ب — قرارداد ملاک مجوز: اول قرارداد فعال؛ نبود، آخرین قرارداد
    غیرملغی (حتی پیش‌نویس) تا کاربر ببیند آزمون‌ها ثبت شده ولی قرارداد
    فعال نشده. خروجی: (قرارداد، آیا فعال است)."""
    today = date.today()
    contract = db.scalar(
        select(Contract).where(
            Contract.organization_id == org_id,
            Contract.status == "active",
            Contract.valid_from <= today,
            or_(Contract.valid_to.is_(None), Contract.valid_to >= today),
        )
    )
    if contract is not None:
        return contract, True
    contract = db.scalar(
        select(Contract)
        .where(Contract.organization_id == org_id, Contract.status != "terminated")
        .order_by(Contract.created_at.desc())
        .limit(1)
    )
    return contract, False


def _contract_scope_out(db: Session, org_id: uuid.UUID) -> dict:
    """فاز ۱۱۳ب — دامنهٔ قرارداد برای قواعد پذیرش و تخصیص:

    - tests: آزمون‌های مجاز (خالی = همه باز)؛
    - info: وضعیت قرارداد ملاک (None = قراردادی ثبت نشده)؛
    - counselors/locations: مشاوران و شعبه‌های درگیر (خالی = بدون محدودیت).
    """
    contract, is_active = _latest_contract(db, org_id)
    if contract is None:
        return {"tests": [], "info": None, "counselors": [], "locations": []}
    test_rows = db.scalars(
        select(PsychTest)
        .join(ContractTest, ContractTest.test_id == PsychTest.id)
        .where(ContractTest.contract_id == contract.id)
        .order_by(PsychTest.title)
    ).all()
    counselor_rows = db.scalars(
        select(Counselor)
        .join(ContractCounselor, ContractCounselor.counselor_id == Counselor.id)
        .where(ContractCounselor.contract_id == contract.id)
        .order_by(Counselor.last_name)
    ).all()
    location_rows = db.scalars(
        select(ServiceLocation)
        .join(ContractLocation, ContractLocation.service_location_id == ServiceLocation.id)
        .where(ContractLocation.contract_id == contract.id)
        .order_by(ServiceLocation.title)
    ).all()
    return {
        "tests": [{"id": str(t.id), "slug": t.slug, "title": t.title} for t in test_rows],
        "info": {
            "id": str(contract.id),
            "title": contract.title,
            "status": contract.status,
            "is_active": is_active,
            "valid_from": str(contract.valid_from),
            "valid_to": str(contract.valid_to) if contract.valid_to else None,
        },
        "counselors": [
            {"id": str(c.id), "name": f"{c.first_name} {c.last_name}".strip()}
            for c in counselor_rows
        ],
        "locations": [{"id": str(l.id), "title": l.title} for l in location_rows],
    }


class PolicyIn(BaseModel):
    referral_method: str = Field(default="paper")
    booking_required: bool = True
    require_id_card: bool = True
    require_sms_match: bool = False
    # فاز ۱۱۳ — الزام بارگذاری اسکن معرفی‌نامه پیش از تأیید پذیرش
    require_file: bool = False
    referral_validity_days: int | None = Field(default=None, ge=0, le=3650)
    session_cap: int | None = Field(default=None, ge=0, le=1000)
    note: str | None = Field(default=None, max_length=1000)


class ReferralIn(BaseModel):
    # فاز ۱۱۳ — شماره اختیاری است؛ خالی بماند سامانه شمارهٔ یکتا می‌سازد
    referral_no: str = Field(default="", max_length=80)
    referral_date: date | None = None
    valid_until: date | None = None
    # متقاضی — با کد ملی یافته یا ساخته می‌شود (بند ۱۴: جلوگیری از فرد تکراری)
    national_id: str | None = Field(default=None, max_length=20)
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    mobile: str | None = Field(default=None, max_length=20)
    consultation_request_id: uuid.UUID | None = None


class VerifyIn(BaseModel):
    method: str
    result: str
    note: str | None = Field(default=None, max_length=1000)


class RejectIn(BaseModel):
    note: str | None = Field(default=None, max_length=1000)


class ServiceRecordIn(BaseModel):
    service_date: date
    service_type: str = Field(min_length=1, max_length=100)
    applicant_id: uuid.UUID | None = None
    referral_id: uuid.UUID | None = None
    consultation_request_id: uuid.UUID | None = None
    case_id: uuid.UUID | None = None
    counselor_id: uuid.UUID | None = None
    service_id: uuid.UUID | None = None
    session_no: int | None = Field(default=None, ge=1, le=1000)
    duration_min: int | None = Field(default=None, ge=0, le=1440)
    status: str = "done"
    note: str | None = Field(default=None, max_length=1000)


# ---------------------------------------------------------------- قواعد پذیرش
@router.get("/organizations/{org_id}/intake-policy")
def get_intake_policy_real(
    org_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_read(actor)
    _org_scope_ok(actor, org_id)
    _get_org_or_404(db, org_id)
    scope = _contract_scope_out(db, org_id)
    return {
        **_policy_out(_get_policy(db, org_id)),
        "contract_tests": scope["tests"],
        "contract_info": scope["info"],
        "contract_counselors": scope["counselors"],
        "contract_locations": scope["locations"],
    }


@router.put("/organizations/{org_id}/intake-policy")
def put_intake_policy(
    org_id: uuid.UUID,
    payload: PolicyIn,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_write(actor)
    _org_scope_ok(actor, org_id)
    _get_org_or_404(db, org_id)
    if payload.referral_method not in REFERRAL_METHODS:
        raise HTTPException(status_code=422, detail="روش معرفی نامعتبر است")
    policy = _get_policy(db, org_id)
    policy.referral_method = payload.referral_method
    policy.booking_required = payload.booking_required
    policy.require_id_card = payload.require_id_card
    policy.require_sms_match = payload.require_sms_match
    policy.require_file = payload.require_file
    policy.referral_validity_days = payload.referral_validity_days
    policy.session_cap = payload.session_cap
    policy.note = payload.note
    db.commit()
    record_audit(
        db,
        action="org_intake.policy_updated",
        actor_user_id=actor.id,
        entity_type="organization",
        entity_id=str(org_id),
    )
    scope = _contract_scope_out(db, org_id)
    return {
        **_policy_out(policy),
        "contract_tests": scope["tests"],
        "contract_info": scope["info"],
        "contract_counselors": scope["counselors"],
        "contract_locations": scope["locations"],
    }


# ---------------------------------------------------------------- معرفی‌نامه‌ها
@router.get("/organizations/{org_id}/referrals")
def list_org_referrals(
    org_id: uuid.UUID,
    status: str = "",
    search: str = "",
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_read(actor)
    _org_scope_ok(actor, org_id)
    _get_org_or_404(db, org_id)
    q = select(OrganizationReferral).where(OrganizationReferral.organization_id == org_id)
    if status.strip():
        q = q.where(OrganizationReferral.status == status.strip())
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.where(or_(OrganizationReferral.referral_no.ilike(like), OrganizationReferral.verify_note.ilike(like)))
    rows = db.scalars(q.order_by(OrganizationReferral.created_at.desc()).limit(500)).all()
    return {"items": [_referral_out(db, r) for r in rows]}


@router.get("/organization-referrals")
def list_referrals_worklist(
    status: str = "",
    search: str = "",
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """کارتابل مرکزی پذیرش — همهٔ سازمان‌ها برای نقش‌های مرکزی."""
    _require_read(actor)
    q = select(OrganizationReferral)
    if _roles(actor) & {"ORG_MANAGER", "ORG_OFFICER"} and "SYSTEM_ADMIN" not in _roles(actor):
        if actor.organization_id is None:
            return {"items": []}
        q = q.where(OrganizationReferral.organization_id == actor.organization_id)
    if status.strip():
        q = q.where(OrganizationReferral.status == status.strip())
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.where(OrganizationReferral.referral_no.ilike(like))
    rows = db.scalars(q.order_by(OrganizationReferral.created_at.desc()).limit(500)).all()
    return {"items": [_referral_out(db, r) for r in rows]}


@router.get("/organization-referrals/{referral_id}")
def get_referral(
    referral_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_read(actor)
    r = db.get(OrganizationReferral, referral_id)
    if r is None:
        raise HTTPException(status_code=404, detail="معرفی‌نامه یافت نشد")
    _org_scope_ok(actor, r.organization_id)
    verifications = db.scalars(
        select(ReferralVerification)
        .where(ReferralVerification.referral_id == r.id)
        .order_by(ReferralVerification.checked_at.desc())
    ).all()
    # فاز ۱۱۳ — خدمات ثبت‌شدهٔ همین معرفی‌نامه + نوبت‌های پروندهٔ مرتبط
    services = db.scalars(
        select(OrganizationServiceRecord)
        .where(OrganizationServiceRecord.referral_id == r.id)
        .order_by(OrganizationServiceRecord.service_date.desc())
        .limit(100)
    ).all()
    cr = db.get(ConsultationRequest, r.consultation_request_id) if r.consultation_request_id else None
    case = db.get(Case, cr.case_id) if cr is not None and cr.case_id else None
    appointments: list[Appointment] = []
    if case is not None:
        appointments = db.scalars(
            select(Appointment)
            .where(Appointment.case_id == case.id)
            .order_by(Appointment.scheduled_at.desc())
            .limit(20)
        ).all()
    return {
        **_referral_out(db, r),
        "verifications": [
            {
                "id": str(v.id),
                "method": v.method,
                "result": v.result,
                "note": v.note,
                "checked_by": str(v.checked_by) if v.checked_by else None,
                "checked_at": v.checked_at.isoformat() if v.checked_at else None,
            }
            for v in verifications
        ],
        "services": [
            {
                "id": str(s.id),
                "service_date": s.service_date.isoformat(),
                "service_type": s.service_type,
                "session_no": s.session_no,
                "duration_min": s.duration_min,
                "status": s.status,
                "note": s.note,
            }
            for s in services
        ],
        "appointments": [
            {
                "id": str(a.id),
                "scheduled_at": a.scheduled_at.isoformat() if a.scheduled_at else None,
                "status": a.status,
                "duration_minutes": a.duration_minutes,
                "location": a.location,
                "note": a.note,
            }
            for a in appointments
        ],
    }


def _find_or_create_applicant(db: Session, payload: ReferralIn, org_id: uuid.UUID) -> Applicant:
    """یافتن متقاضی با کد ملی یا ساخت حساب جدید — بدون فرد تکراری (بند ۱۴)."""
    national_id = (payload.national_id or "").strip()
    applicant: Applicant | None = None
    if national_id:
        applicant = db.scalar(select(Applicant).where(Applicant.national_id == national_id))
    if applicant is None:
        applicant = Applicant(
            first_name=payload.first_name.strip(),
            last_name=payload.last_name.strip(),
            national_id=national_id or None,
            mobile=(payload.mobile or "").strip() or None,
            organization_id=org_id,
            status="active",
            record_source="manual",
        )
        db.add(applicant)
        db.flush()
    else:
        # اتصال به سازمان معرفی‌کننده اگر خالی است + بروزرسانی موبایل
        if applicant.organization_id is None:
            applicant.organization_id = org_id
        if payload.mobile and applicant.mobile != payload.mobile.strip():
            applicant.mobile = payload.mobile.strip()
        db.flush()
    return applicant


def _generate_referral_no(db: Session, org_id: uuid.UUID) -> str:
    """فاز ۱۱۳ — شمارهٔ خودکار معرفی‌نامه: ORG-YYYYMM-XXXXXX (یکتا در سازمان)."""
    from datetime import datetime as _dt

    prefix = f"ORG-{_dt.now().strftime('%Y%m')}-"
    for _ in range(5):
        candidate = f"{prefix}{uuid.uuid4().hex[:6].upper()}"
        dup = db.scalar(
            select(OrganizationReferral).where(
                OrganizationReferral.organization_id == org_id,
                OrganizationReferral.referral_no == candidate,
            )
        )
        if dup is None:
            return candidate
    return f"{prefix}{uuid.uuid4().hex[:8].upper()}"


@router.post("/organizations/{org_id}/referrals", status_code=201)
def create_referral(
    org_id: uuid.UUID,
    payload: ReferralIn,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_write(actor)
    _org_scope_ok(actor, org_id)
    _get_org_or_404(db, org_id)

    referral_no = payload.referral_no.strip() or _generate_referral_no(db, org_id)
    # هشدار ثبت دوبارهٔ شمارهٔ معرفی‌نامه (بند ۱۴ سند) → خطای ۴۰۹
    dup = db.scalar(
        select(OrganizationReferral).where(
            OrganizationReferral.organization_id == org_id,
            OrganizationReferral.referral_no == referral_no,
        )
    )
    if dup is not None:
        raise HTTPException(status_code=409, detail="این شمارهٔ معرفی‌نامه قبلاً در همین سازمان ثبت شده است")

    applicant = _find_or_create_applicant(db, payload, org_id)

    cr_id = None
    if payload.consultation_request_id is not None:
        cr = db.get(ConsultationRequest, payload.consultation_request_id)
        if cr is None:
            raise HTTPException(status_code=404, detail="درخواست مشاورهٔ مرجع یافت نشد")
        cr_id = cr.id
        if cr.organization_id is None:
            cr.organization_id = org_id
        if cr.intake_type == "open":
            cr.intake_type = "organizational"

    r = OrganizationReferral(
        organization_id=org_id,
        applicant_id=applicant.id,
        consultation_request_id=cr_id,
        referral_no=referral_no,
        referral_date=payload.referral_date,
        valid_until=payload.valid_until,
        status="pending",
        created_by=actor.id,
    )
    db.add(r)
    db.commit()
    db.refresh(r)
    record_audit(
        db,
        action="org_intake.referral_created",
        actor_user_id=actor.id,
        entity_type="organization_referral",
        entity_id=str(r.id),
        detail={"org": str(org_id), "no": r.referral_no},
    )
    return _referral_out(db, r)


@router.post("/organization-referrals/{referral_id}/file")
def upload_referral_file(
    referral_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """بارگذاری اسکن معرفی‌نامه — ذخیره‌سازی امن + اسکن AV (بند ۱۴ سند)."""
    _require_write(actor)
    r = db.get(OrganizationReferral, referral_id)
    if r is None:
        raise HTTPException(status_code=404, detail="معرفی‌نامه یافت نشد")
    _org_scope_ok(actor, r.organization_id)

    data = file.file.read()
    if not data:
        raise HTTPException(status_code=422, detail="فایل خالی است")
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="حجم فایل بیش از ۱۵ مگابایت است")
    settings = get_settings()
    mime = (file.content_type or "application/octet-stream").split(";")[0].strip()
    name = (file.filename or "معرفی‌نامه")[:255]
    allowed = settings.allowed_mime_list
    scan = av_scan.scan_bytes(name, mime, data, allowed)
    if scan.status != "clean":
        raise HTTPException(
            status_code=422,
            detail=f"فایل از نظر امنیتی تأیید نشد ({scan.status}): {scan.detail}",
        )
    provider, storage_key, sha, _fallback = objstore.store(data, settings)
    r.file_path = storage_key
    r.file_name = name
    r.file_size = len(data)
    r.file_scan_status = scan.status
    db.commit()
    record_audit(
        db,
        action="org_intake.referral_file_uploaded",
        actor_user_id=actor.id,
        entity_type="organization_referral",
        entity_id=str(r.id),
        detail={"sha256": sha[:16], "scan": scan.status, "storage": provider},
    )
    return {"ok": True, "file_name": r.file_name, "file_scan_status": r.file_scan_status}


@router.post("/organization-referrals/{referral_id}/verify")
def verify_referral(
    referral_id: uuid.UUID,
    payload: VerifyIn,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """ثبت نتیجهٔ کنترل مدارک (بند ۶ـ۲) — مغایرت، پذیرش را مسدود می‌کند."""
    _require_write(actor)
    r = db.get(OrganizationReferral, referral_id)
    if r is None:
        raise HTTPException(status_code=404, detail="معرفی‌نامه یافت نشد")
    _org_scope_ok(actor, r.organization_id)
    if r.status in ("accepted", "rejected", "cancelled"):
        raise HTTPException(status_code=409, detail="این معرفی‌نامه در وضعیت پایانی است و قابل کنترل نیست")
    if payload.method not in VERIFY_METHODS:
        raise HTTPException(status_code=422, detail="روش کنترل نامعتبر است (id_card | sms | letter)")
    if payload.result not in VERIFY_RESULTS:
        raise HTTPException(status_code=422, detail="نتیجهٔ کنترل نامعتبر است (match | mismatch | pending)")

    v = ReferralVerification(
        referral_id=r.id,
        method=payload.method,
        result=payload.result,
        note=payload.note,
        checked_by=actor.id,
    )
    db.add(v)
    if payload.result == "mismatch":
        # بند ۶ـ۲: در صورت مغایرت کد ملی یا مشخصات کلیدی، پذیرش مسدود و
        # درخواست به وضعیت «نیازمند بررسی مغایرت» می‌رود
        r.status = "mismatch"
        r.verify_note = payload.note
        r.verified_by = actor.id
        r.verified_at = datetime.now(timezone.utc)
    elif payload.result == "match":
        r.status = "verified"
        r.verify_note = payload.note
        r.verified_by = actor.id
        r.verified_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(r)
    record_audit(
        db,
        action="org_intake.referral_verified",
        actor_user_id=actor.id,
        entity_type="organization_referral",
        entity_id=str(r.id),
        detail={"method": payload.method, "result": payload.result, "to": r.status},
    )
    return _referral_out(db, r)


@router.post("/organization-referrals/{referral_id}/accept")
def accept_referral(
    referral_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """تأیید پذیرش سازمانی — فقط پس از کنترل‌های الزامی قواعد سازمان (بند ۶ـ۲)."""
    _require_write(actor)
    r = db.get(OrganizationReferral, referral_id)
    if r is None:
        raise HTTPException(status_code=404, detail="معرفی‌نامه یافت نشد")
    _org_scope_ok(actor, r.organization_id)
    if r.status == "accepted":
        return _referral_out(db, r)  # idempotent
    if r.status == "mismatch":
        raise HTTPException(status_code=409, detail="مغایرت مدارک ثبت شده است؛ پذیرش مسدود است — به مدیر پذیرش ارجاع دهید")
    if r.status != "verified":
        raise HTTPException(status_code=409, detail="پذیرش فقط پس از کنترل موفق مدارک ممکن است")

    policy = _get_policy(db, r.organization_id)
    verifications = db.scalars(select(ReferralVerification).where(ReferralVerification.referral_id == r.id)).all()
    results = {(v.method, v.result) for v in verifications}
    # کنترل‌های الزامی طبق قواعد سازمان (بند ۱۰)
    if policy.require_id_card and ("id_card", "match") not in results:
        raise HTTPException(status_code=409, detail="طبق قواعد سازمان، کنترل کارت ملی (تطبیق) الزامی است")
    if policy.require_sms_match and ("sms", "match") not in results:
        raise HTTPException(status_code=409, detail="طبق قواعد سازمان، تطبیق پیامک معرفی/تأیید الزامی است")
    # فاز ۱۱۳ — الزام اسکن معرفی‌نامه طبق قواعد سازمان (کاهش خطای فرایند)
    if policy.require_file and not r.file_path:
        raise HTTPException(
            status_code=409,
            detail="طبق قواعد این سازمان، پیش از تأیید پذیرش باید اسکن معرفی‌نامه بارگذاری شود",
        )
    # policy.booking_required در سطح نوبت‌دهی (appointments) اعمال می‌شود؛
    # در این مرحله درخواست سازمانی به‌طور خودکار ساخته/اتصال داده می‌شود تا
    # زنجیرهٔ «معرفی‌نامه ← درخواست ← نوبت» کامل بماند.
    if r.valid_until is not None and r.valid_until < date.today():
        raise HTTPException(status_code=409, detail="اعتبار معرفی‌نامه به پایان رسیده است")

    # اتصال به درخواست مشاوره — ساخت در صورت نبود (بند ۶ و ۱۱ سند)
    cr = db.get(ConsultationRequest, r.consultation_request_id) if r.consultation_request_id else None
    if cr is None:
        applicant = db.get(Applicant, r.applicant_id) if r.applicant_id else None
        cr = ConsultationRequest(
            full_name=f"{applicant.first_name} {applicant.last_name}".strip() if applicant else r.referral_no,
            mobile=(applicant.mobile or "")[:20] if applicant else "",
            topic="پذیرش سازمانی",
            message=f"معرفی‌نامهٔ سازمانی شمارهٔ {r.referral_no}",
            status="new",
            intake_type="organizational",
            organization_id=r.organization_id,
            request_type="in_person",
        )
        db.add(cr)
        db.flush()
        r.consultation_request_id = cr.id
    else:
        if cr.organization_id is None:
            cr.organization_id = r.organization_id
        if cr.intake_type == "open":
            cr.intake_type = "organizational"

    r.status = "accepted"
    r.accepted_by = actor.id
    r.accepted_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(r)
    record_audit(
        db,
        action="org_intake.referral_accepted",
        actor_user_id=actor.id,
        entity_type="organization_referral",
        entity_id=str(r.id),
        detail={"consultation_request_id": str(r.consultation_request_id)},
    )
    return _referral_out(db, r)


@router.post("/organization-referrals/{referral_id}/reject")
def reject_referral(
    referral_id: uuid.UUID,
    payload: RejectIn,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_write(actor)
    r = db.get(OrganizationReferral, referral_id)
    if r is None:
        raise HTTPException(status_code=404, detail="معرفی‌نامه یافت نشد")
    _org_scope_ok(actor, r.organization_id)
    if r.status == "accepted":
        raise HTTPException(status_code=409, detail="معرفی‌نامهٔ پذیرفته‌شده قابل رد نیست")
    r.status = "rejected"
    r.verify_note = payload.note
    db.commit()
    record_audit(
        db,
        action="org_intake.referral_rejected",
        actor_user_id=actor.id,
        entity_type="organization_referral",
        entity_id=str(r.id),
        detail={"note": payload.note},
    )
    return _referral_out(db, r)


# ---------------------------------------------------------------- رکورد خدمت
@router.get("/organizations/{org_id}/service-records")
def list_service_records(
    org_id: uuid.UUID,
    referral_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_read(actor)
    _org_scope_ok(actor, org_id)
    _get_org_or_404(db, org_id)
    q = select(OrganizationServiceRecord).where(OrganizationServiceRecord.organization_id == org_id)
    # فاز ۱۱۳ — فیلتر بر پایهٔ معرفی‌نامه برای نمایش خدمات همان پذیرش
    if referral_id is not None:
        q = q.where(OrganizationServiceRecord.referral_id == referral_id)
    rows = db.scalars(
        q.order_by(OrganizationServiceRecord.service_date.desc(), OrganizationServiceRecord.created_at.desc())
        .limit(500)
    ).all()
    # فاز ۱۱۷ — مشخصات کسانی که خدمت گرفته‌اند (نام، کد ملی) + نام مشاور
    names = _svc_names(db, rows)
    return {
        "items": [
            {
                "id": str(s.id),
                "service_date": s.service_date.isoformat(),
                "service_type": s.service_type,
                "session_no": s.session_no,
                "duration_min": s.duration_min,
                "status": s.status,
                "note": s.note,
                "applicant_id": str(s.applicant_id) if s.applicant_id else None,
                "referral_id": str(s.referral_id) if s.referral_id else None,
                "consultation_request_id": str(s.consultation_request_id) if s.consultation_request_id else None,
                "counselor_id": str(s.counselor_id) if s.counselor_id else None,
                "applicant_name": names[str(s.id)][0],
                "counselor_name": names[str(s.id)][1],
                "applicant_national_id": names[str(s.id)][2],
            }
            for s in rows
        ]
    }


@router.post("/organizations/{org_id}/service-records", status_code=201)
def create_service_record(
    org_id: uuid.UUID,
    payload: ServiceRecordIn,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_write(actor)
    _org_scope_ok(actor, org_id)
    _get_org_or_404(db, org_id)
    if payload.status not in SERVICE_RECORD_STATUSES:
        raise HTTPException(status_code=422, detail="وضعیت خدمت نامعتبر است (done | cancelled | no_show)")
    s = OrganizationServiceRecord(
        organization_id=org_id,
        applicant_id=payload.applicant_id,
        referral_id=payload.referral_id,
        consultation_request_id=payload.consultation_request_id,
        case_id=payload.case_id,
        counselor_id=payload.counselor_id,
        service_id=payload.service_id,
        service_date=payload.service_date,
        service_type=payload.service_type.strip(),
        session_no=payload.session_no,
        duration_min=payload.duration_min,
        status=payload.status,
        note=payload.note,
        created_by=actor.id,
    )
    db.add(s)
    db.commit()
    db.refresh(s)
    record_audit(
        db,
        action="org_intake.service_record_created",
        actor_user_id=actor.id,
        entity_type="organization_service_record",
        entity_id=str(s.id),
        detail={"org": str(org_id), "type": s.service_type, "status": s.status},
    )
    return {"id": str(s.id), "status": s.status}


@router.get("/organizations/{org_id}/service-report")
def service_report(
    org_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """گزارش تجمیعی خدمات سازمان — فقط دادهٔ اداری، بدون محتوای بالینی (بند ۱۵)."""
    _require_read(actor)
    _org_scope_ok(actor, org_id)
    _get_org_or_404(db, org_id)

    ref_status = dict(
        db.execute(
            select(OrganizationReferral.status, func.count())
            .where(OrganizationReferral.organization_id == org_id)
            .group_by(OrganizationReferral.status)
        ).all()
    )
    svc_status = dict(
        db.execute(
            select(OrganizationServiceRecord.status, func.count())
            .where(OrganizationServiceRecord.organization_id == org_id)
            .group_by(OrganizationServiceRecord.status)
        ).all()
    )
    svc_type = dict(
        db.execute(
            select(OrganizationServiceRecord.service_type, func.count())
            .where(OrganizationServiceRecord.organization_id == org_id)
            .group_by(OrganizationServiceRecord.service_type)
        ).all()
    )
    distinct_applicants = db.scalar(
        select(func.count(func.distinct(OrganizationServiceRecord.applicant_id))).where(
            OrganizationServiceRecord.organization_id == org_id
        )
    ) or 0
    total_sessions = db.scalar(
        select(func.count()).where(
            OrganizationServiceRecord.organization_id == org_id,
            OrganizationServiceRecord.status == "done",
        )
    ) or 0
    org = db.get(Organization, org_id)
    return {
        "organization": {"id": str(org_id), "name": org.name, "slug": org.slug},
        "referrals_by_status": {k: int(v) for k, v in ref_status.items()},
        "service_records_by_status": {k: int(v) for k, v in svc_status.items()},
        "service_records_by_type": {k: int(v) for k, v in svc_type.items()},
        "distinct_recipients": int(distinct_applicants),
        "completed_sessions": int(total_sessions),
        # یادآوری محرمانگی — خروجی سازمانی محتوای بالینی ندارد
        "clinical_note": "این گزارش فقط دادهٔ اداری است؛ محتوای بالینی در آن افشا نمی‌شود.",
    }


# ---------------------------------------------------------------------------
# فاز ۱۱۷ — خدمات: مشخصات گیرندگان + خروجی اکسل + مکاتبه اداری
# ---------------------------------------------------------------------------

def _jalali_text(gd: date) -> str:
    """میلادی → رشتهٔ شمسی «۱۴۰۵/۰۹/۱۸» (الگوریتم JDN استاندارد)."""
    gy, gm, gd_ = gd.year, gd.month, gd.day
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy + 1 if gm > 2 else gy
    days = 355666 + (365 * gy) + ((gy2 + 3) // 4) - ((gy2 + 99) // 100) \
        + ((gy2 + 399) // 400) + gd_ + g_d_m[gm - 1]
    jy = -1595 + (33 * (days // 12053))
    days %= 12053
    jy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        jy += (days - 1) // 365
        days = (days - 1) % 365
    if days < 186:
        jm = 1 + (days // 31)
        jd = 1 + (days % 31)
    else:
        jm = 7 + ((days - 186) // 30)
        jd = 1 + ((days - 186) % 30)
    fa = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
    return f"{jy:04d}/{jm:02d}/{jd:02d}".translate(fa)


def _svc_names(db: Session, rows: list[OrganizationServiceRecord]) -> dict[str, tuple[str | None, str | None]]:
    """نام + کد ملی گیرندهٔ خدمت و نام مشاور برای هر رکورد (دسته‌ای)."""
    app_ids = {r.applicant_id for r in rows if r.applicant_id}
    cou_ids = {r.counselor_id for r in rows if r.counselor_id}
    from app.models.people import Applicant, Counselor
    apps = {}
    if app_ids:
        apps = {a.id: a for a in db.scalars(select(Applicant).where(Applicant.id.in_(app_ids))).all()}
    cous = {}
    if cou_ids:
        cous = {c.id: c for c in db.scalars(select(Counselor).where(Counselor.id.in_(cou_ids))).all()}
    out = {}
    for r in rows:
        a = apps.get(r.applicant_id) if r.applicant_id else None
        c = cous.get(r.counselor_id) if r.counselor_id else None
        a_name = f"{a.first_name} {a.last_name}".strip() if a else None
        c_name = c.full_name if c else None
        out[str(r.id)] = (a_name, c_name, (a.national_id if a else None))
    return out


def _load_service_records(db: Session, org_id: uuid.UUID, referral_id: uuid.UUID | None):
    q = select(OrganizationServiceRecord).where(OrganizationServiceRecord.organization_id == org_id)
    if referral_id is not None:
        q = q.where(OrganizationServiceRecord.referral_id == referral_id)
    return db.scalars(
        q.order_by(OrganizationServiceRecord.service_date.desc(),
                   OrganizationServiceRecord.created_at.desc()).limit(2000)
    ).all()


_SERVICE_STATUS_FA = {"done": "انجام‌شده", "cancelled": "لغو‌شده", "no_show": "بی"}


@router.get("/organizations/{org_id}/service-records/export.xlsx")
def export_service_records_xlsx(
    org_id: uuid.UUID,
    referral_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
):
    """فاز ۱۱۷ — خروجی اکسل خدمات ارائه‌شده با مشخصات کامل گیرندگان."""
    _require_read(actor)
    _org_scope_ok(actor, org_id)
    org = _get_org_or_404(db, org_id)
    rows = _load_service_records(db, org_id, referral_id)
    names = _svc_names(db, rows)

    from io import BytesIO
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = "خدمات ارائه‌شده"
    ws.sheet_view.rightToLeft = True
    headers = ["ردیف", "تاریخ (شمسی)", "تاریخ (میلادی)", "گیرندهٔ خدمت", "کد ملی",
               "نوع خدمت", "شمارهٔ جلسه", "مدت (دقیقه)", "وضعیت", "مشاور", "یادداشت اداری"]
    ws.append(headers)
    head_fill = PatternFill("solid", fgColor="8E1B4B")
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = head_fill
        c.alignment = Alignment(horizontal="center", vertical="center")
    status_fa = {"done": "انجام‌شده", "cancelled": "لغوشده", "no_show": "عدم حضور"}
    total_min = 0
    for i, s in enumerate(rows, start=1):
        a_name, c_name, nid = names[str(s.id)]
        total_min += s.duration_min or 0
        ws.append([
            i, _jalali_text(s.service_date), s.service_date.isoformat(),
            a_name or "—", nid or "—", s.service_type,
            s.session_no or "—", s.duration_min if s.duration_min is not None else "—",
            status_fa.get(s.status, s.status), c_name or "—", s.note or "",
        ])
    ws.append([])
    ws.append(["جمع", f"{len(rows):n} رکورد", "", "", "", "", "", total_min, "", "", ""])
    for c in ws[ws.max_row]:
        c.font = Font(bold=True)
    widths = [7, 13, 13, 24, 15, 26, 10, 11, 12, 22, 36]
    for idx, w in enumerate(widths, start=1):
        ws.column_dimensions[ws.cell(row=1, column=idx).column_letter].width = w
    ws.freeze_panes = "A2"
    buf = BytesIO()
    wb.save(buf)
    buf.seek(0)
    fname = f"service-records-{org_id}.xlsx"
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f"attachment; filename=\"{fname}\"; filename*=UTF-8''{fname}",
        },
    )


@router.get("/organizations/{org_id}/service-records/letter")
def service_records_letter(
    org_id: uuid.UUID,
    referral_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
):
    """فاز ۱۱۷ — مکاتبهٔ اداری: نامهٔ رسمی گزارش خدمات ارائه‌شده به سازمان (چاپ‌آمیز)."""
    _require_read(actor)
    _org_scope_ok(actor, org_id)
    org = _get_org_or_404(db, org_id)
    rows = _load_service_records(db, org_id, referral_id)
    names = _svc_names(db, rows)
    today = date.today()
    status_fa = {"done": "انجام‌شده", "cancelled": "لغوشده", "no_show": "عدم حضور"}
    total_min = sum(s.duration_min or 0 for s in rows)
    letter_no = f"RZ/SR/{today.year}/{len(rows):04d}"

    trs = ""
    for i, s in enumerate(rows, start=1):
        a_name, c_name, nid = names[str(s.id)]
        trs += (
            "<tr>"
            f"<td>{i:n}</td><td>{_jalali_text(s.service_date)}</td>"
            f"<td>{a_name or '—'}</td><td>{nid or '—'}</td>"
            f"<td>{s.service_type}</td><td>{s.session_no if s.session_no else '—'}</td>"
            f"<td>{s.duration_min if s.duration_min is not None else '—'}</td>"
            f"<td>{status_fa.get(s.status, s.status)}</td><td>{c_name or '—'}</td>"
            "</tr>"
        )

    html = f"""<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<title>نامهٔ اداری — گزارش خدمات ارائه‌شده</title>
<style>
  @page {{ size: A4; margin: 18mm 16mm; }}
  body {{ font-family: Vazirmatn, Tahoma, "Iran Sans", sans-serif; color: #222; margin: 0; }}
  .head {{ text-align: center; border-bottom: 3px double #8E1B4B; padding-bottom: 10px; }}
  .head h1 {{ font-size: 20px; margin: 0 0 4px; color: #8E1B4B; }}
  .head p {{ margin: 0; font-size: 12px; color: #555; }}
  .meta {{ display: flex; justify-content: space-between; font-size: 13px; margin-top: 18px; }}
  h2 {{ font-size: 15px; text-align: center; text-decoration: underline; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 12px; }}
  th, td {{ border: 1px solid #999; padding: 5px 6px; text-align: center; }}
  th {{ background: #f3e6ee; }}
  .sum {{ font-size: 13px; margin-top: 12px; line-height: 2; }}
  .sign {{ display: flex; justify-content: space-between; margin-top: 46px; font-size: 13px; }}
  .print {{ position: fixed; top: 10px; left: 12px; }}
  .print button {{ font-family: inherit; padding: 8px 22px; cursor: pointer; }}
  @media print {{ .print {{ display: none; }} }}
</style></head><body>
<div class="print"><button onclick="window.print()">چاپ نامه</button></div>
<div class="head">
  <h1>شرکت رز — کلینیک‌های مشاوره و خدمات روان‌شناسی</h1>
  <p>روابط سازمانی و پذیرش سازمانی | تلفن: ۰۳۱-۳۸۳۶۹۰۲۰ | rosedoctor.ir</p>
</div>
<div class="meta">
  <span>شمارهٔ نامه: {letter_no}</span>
  <span>تاریخ: {_jalali_text(today)}</span>
  <span>پیوست: فهرست خدمات</span>
</div>
<h2>موضوع: گزارش خدمات ارائه‌شده به {org.name}</h2>
<p style="font-size:13px; line-height:2;">مدیریت محترم {org.name} — سلام و احترام؛
به پیوست، فهرست خدمات ارائه‌شده به کارکنان معرفی‌شده از سوی سازمانِ جنابعالی طی دورهٔ اخیر به شرح جدول زیر تقدیم می‌گردد.
جمع مدت خدمات در جدول برحسب دقیقه درج شده است. هرگونه مغایرت ظرف یک هفته به روابط سازمانی شرکت رز اعلام گردد.</p>
<table>
<thead><tr><th>ردیف</th><th>تاریخ</th><th>گیرندهٔ خدمت</th><th>کد ملی</th>
<th>نوع خدمت</th><th>جلسه</th><th>مدت (دقیقه)</th><th>وضعیت</th><th>مشاور</th></tr></thead>
<tbody>{trs if trs else '<tr><td colspan="9">موردی ثبت نشده است</td></tr>'}</tbody>
</table>
<div class="sum">
  تعداد کل رکوردها: {len(rows):n} &nbsp;|&nbsp; جمع مدت خدمات: {total_min:n} دقیقه
  ({total_min // 60:n} ساعت و {total_min % 60:n} دقیقه)
</div>
<div class="sign"><span>با احترام — روابط سازمانی شرکت رز</span><span>مهر و امضا</span></div>
</body></html>"""
    return Response(content=html, media_type="text/html; charset=utf-8")
