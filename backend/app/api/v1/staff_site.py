"""عملیات پنلی مرتبط با سایت عمومی — فاز ۱۰"""
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.db.session import get_db
from app.models.consultation import ConsultationRequest
from app.models.people import Counselor
from app.models.user import User, UserStatus
from app.models.org_contract import Organization  # فاز ۱۱۳ — نام سازمان مبدأ
from app.services.audit import record_audit
from app.services import rosepro_sync
from app.services.consult_status import (
    ALL_STATUSES as CONSULT_LIST_STATUSES,
    CONVERTIBLE,
    InvalidTransition,
    transition_consultation,
)
from app.models.case import Case, CaseAssignment, CaseStatus
from app.models.people import Applicant
from app.api.v1.cases import generate_case_number
from datetime import date as date_type
from app.models.appointment import Appointment
from datetime import datetime as rdt, timezone as rtz
from app.services.case_access import counselor_can_access
from app.services.notifications import notify_user
from app.models.forms import FormResponse, CaseTaskAssignment
from app.models.psych_test import PsychAttempt
from app.models.user import Role, ActivationToken
from app.core.security import generate_activation_token
from app.core.config import get_settings
from datetime import timedelta
from app.models.notification import Notification
from app.models.psych_test import PsychTest
from app.models.forms import FormTemplate

router = APIRouter(tags=["site-ops"])

PHOTO_MAX = 2 * 1024 * 1024


def _detect_image(data: bytes) -> str | None:
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:4] == b"\x89PNG":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


@router.post("/counselors/{counselor_id}/photo", status_code=201)
async def upload_counselor_photo(
    counselor_id: uuid.UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor=Depends(require_roles("ORG_MANAGER", "SYSTEM_ADMIN")),
) -> dict:
    c = db.get(Counselor, counselor_id)
    if c is None:
        raise HTTPException(status_code=404, detail="مشاور یافت نشد")
    data = await file.read()
    if len(data) > PHOTO_MAX:
        raise HTTPException(status_code=422, detail="حجم عکس باید کمتر از ۲ مگابایت باشد")
    ext = _detect_image(data)
    if ext is None:
        raise HTTPException(status_code=422, detail="فقط تصویر JPEG/PNG/WebP پذیرفته می‌شود")

    # رفع ۱۳۳: ریشه از settings.upload_dir (env: UPLOAD_DIR) نه CWD — هم‌راستا با endpoint عکس عمومی
    base = Path(get_settings().upload_dir)
    folder = base / "counselor_photos"
    folder.mkdir(parents=True, exist_ok=True)
    fname = f"{uuid.uuid4().hex}.{ext}"
    (folder / fname).write_bytes(data)

    # حذف عکس قبلی (best-effort)
    if c.photo_path:
        old = base / c.photo_path
        try:
            if old.is_file():
                old.unlink()
        except OSError:
            pass

    c.photo_path = f"counselor_photos/{fname}"
    db.commit()
    record_audit(db, action="counselor.photo_uploaded", actor_user_id=actor.id,
                 entity_type="counselor", entity_id=str(c.id))
    # فاز ۱۳۲ — همگام‌سازی خودکار عکس مشاور با کارتابل رزپرو (fail-soft)
    rosepro_sync.fire_photo(c)
    return {"photo_url": f"/api/v1/public/counselors/{c.id}/photo"}


class ConsultStatusUpdate(BaseModel):
    # فاز ۱۱۹ — P1-02: واژگان کامل چرخهٔ پذیرش (بند ۴-۱ سند توسعه v2)
    status: str = Field(pattern="^(new|in_review|needs_info|accepted|assignment_pending|"
                                "converted|referred|declined|cancelled|archived)$")
    reception_note: str | None = Field(default=None, max_length=2000)
    add_contact_attempt: bool = False
    reason_code: str | None = Field(default=None, max_length=60)


def _out(db: Session, r: ConsultationRequest) -> dict:
    handler = db.get(User, r.handled_by) if r.handled_by else None
    pc = db.get(Counselor, r.preferred_counselor_id) if r.preferred_counselor_id else None
    # فاز ۹۰ — پیوند پروندهٔ حاصل از تبدیل؛ پذیرش با یک نگاه می‌بیند کدام درخواست
    # پرونده شده و با کلیک به پرونده می‌رود (جست‌وجوی پرونده از همین صفحه)
    case = db.get(Case, r.case_id) if r.case_id else None
    # فاز ۱۱۳ — نوع پذیرش و سازمان مبدأ برای شفافیت صف پذیرش
    org = db.get(Organization, r.organization_id) if r.organization_id else None
    return {
        "id": str(r.id),
        "full_name": r.full_name,
        "mobile": r.mobile,
        "topic": r.topic,
        "preferred_date": r.preferred_date.isoformat() if r.preferred_date else None,
        "preferred_slot": r.preferred_slot,
        "message": r.message,
        "status": r.status,
        "created_at": r.created_at.isoformat() if r.created_at else None,
        "handled_by_name": handler.display_name if handler else None,
        "reception_note": r.reception_note,
        "contact_attempts": r.contact_attempts or 0,
        "city": r.city,
        "referral_source": r.referral_source,
        "preferred_counselor_id": str(r.preferred_counselor_id) if r.preferred_counselor_id else None,
        # فاز ۱۱۴ — نام مشاور انتخابی مراجع + نوع مشاوره
        "preferred_counselor_name": (f"{pc.first_name} {pc.last_name}".strip() if pc else None),
        "session_type": r.session_type,
        "preferred_start_at": r.preferred_start_at.isoformat() if r.preferred_start_at else None,
        # فاز ۶۹: وضعیت پرداخت آنلاین رزرو (زرین‌پال) برای پذیرش
        "payment_status": r.payment_status,
        "paid_at": r.paid_at.isoformat() if r.paid_at else None,
        # فاز ۹۰: پروندهٔ مرتبط
        "case_id": str(r.case_id) if r.case_id else None,
        "case_number": case.case_number if case else None,
        # فاز ۱۱۳: نوع پذیرش (آزاد/سازمانی/معرفی‌شده) + سازمان
        "request_type": r.request_type,
        "intake_type": r.intake_type,
        "organization_id": str(r.organization_id) if r.organization_id else None,
        "organization_name": org.name if org else None,
    }


@router.get("/consultation-requests")
def list_consultation_requests(
    status: str = Query(default="", max_length=20),
    # فاز ۹۰ — جست‌وجو در درخواست‌ها (نام/موبایل/موضوع/شهر/شمارهٔ پروندهٔ حاصل)
    search: str = Query(default="", max_length=100),
    page: int = Query(default=1, ge=1, le=1_000_000),
    page_size: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
    _actor=Depends(require_roles("ORG_MANAGER", "RECEPTION", "SYSTEM_ADMIN", "COUNSELOR")),
) -> dict:
    q = select(ConsultationRequest)
    # فاز ۱۱۶ — مشاور فقط درخواست‌های خودش را می‌بیند (سایر نقش‌ها همه)
    _roles = {rc.code for rc in _actor.roles}
    if "COUNSELOR" in _roles and not (_roles & {"ORG_MANAGER", "SYSTEM_ADMIN", "RECEPTION"}):
        _c = db.scalar(select(Counselor).where(Counselor.user_id == _actor.id))
        if _c is None:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        _my_case_ids = select(Case.id).where(
            or_(
                Case.primary_counselor_id == _c.id,
                Case.id.in_(select(CaseAssignment.case_id).where(CaseAssignment.counselor_id == _c.id)),
            )
        )
        q = q.where(or_(
            ConsultationRequest.preferred_counselor_id == _c.id,
            ConsultationRequest.case_id.in_(_my_case_ids),
        ))
    # فاز ۱۱۹ — P1-02: فیلتر وضعیت روی واژگان کامل چرخهٔ پذیرش
    if status in CONSULT_LIST_STATUSES:
        q = q.where(ConsultationRequest.status == status)
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.where(or_(
            ConsultationRequest.full_name.ilike(like),
            ConsultationRequest.mobile.ilike(like),
            ConsultationRequest.topic.ilike(like),
            ConsultationRequest.city.ilike(like),
            # فاز ۱۲۴c — جست‌وجو با کد پیگیری: کدی که به مراجع داده می‌شود
            ConsultationRequest.tracking_code.ilike(like),
            # جست‌وجو با شمارهٔ پرونده: درخواستِ تبدیل‌شده را از این صفحه پیدا می‌کند
            ConsultationRequest.case_id.in_(
                select(Case.id).where(Case.case_number.ilike(like))
            ),
        ))
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    items = db.scalars(
        q.order_by(ConsultationRequest.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {"items": [_out(db, r) for r in items], "total": total, "page": page, "page_size": page_size}


@router.patch("/consultation-requests/{request_id}")
def update_consultation_request(
    request_id: uuid.UUID,
    payload: ConsultStatusUpdate,
    db: Session = Depends(get_db),
    # فاز ۹۰ — مدیر سامانه هم می‌تواند پیگیری را ثبت کند (قبلاً ۴۰۳ بی‌صدا بود)
    actor=Depends(require_roles("ORG_MANAGER", "RECEPTION", "SYSTEM_ADMIN")),
) -> dict:
    r = db.get(ConsultationRequest, request_id)
    if r is None:
        raise HTTPException(status_code=404, detail="درخواست یافت نشد")
    # فاز ۱۱۹ — P1-02: انتقال وضعیت فقط از ماشین وضعیت (ماتریس + تاریخچه)
    # رگرسیون فاز ۱۱۹ (تست فاز ۹۰): PATCH هم‌وضعیت «انتقال» نیست — به‌روزرسانی
    # فیلدهای پیگیری (یادداشت/تماس) باید بدون ۴۰۹ ممکن بماند؛ فقط تغییر واقعی
    # وضعیت از ماتریس عبور می‌کند.
    _is_transition = payload.status != r.status
    if _is_transition:
        try:
            transition_consultation(db, r, payload.status, actor,
                                    reason_code=payload.reason_code, note=payload.reception_note)
        except InvalidTransition as exc:
            db.rollback()
            raise HTTPException(status_code=409, detail=str(exc))
    if payload.reception_note is not None:
        r.reception_note = payload.reception_note
    if payload.add_contact_attempt:
        r.contact_attempts = (r.contact_attempts or 0) + 1
    r.handled_by = actor.id
    r.handled_at = datetime.now(timezone.utc)
    db.commit()
    record_audit(db, action="consultation.status_changed", actor_user_id=actor.id,
                 entity_type="consultation_request", entity_id=str(r.id),
                 detail={"status": payload.status, "reason_code": payload.reason_code,
                         "transition": _is_transition})
    return _out(db, r)


class ConvertRequest(BaseModel):
    create_case: bool = False
    counselor_id: uuid.UUID | None = None
    service_location_id: uuid.UUID | None = None
    first_appointment_at: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$")
    # فاز ۱۱۴ — نوع مشاوره؛ خالی = از درخواست مراجع
    session_type: str | None = Field(default=None, max_length=20)


@router.post("/consultation-requests/{request_id}/convert")
def convert_request(request_id: uuid.UUID, payload: ConvertRequest, db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    r = db.get(ConsultationRequest, request_id)
    if r is None:
        raise HTTPException(status_code=404, detail="درخواست یافت نشد")
    # ماتریس: مدیر سازمان/پذیرش/مدیر سامانه همیشه؛ مشاور تنها اگر به‌عنوان همکار/اصلی به یکی از پرونده‌های متقاضی تخصیص دارد
    actor_roles = {rc.code for rc in actor.roles}
    # فاز ۹۰ — SYSTEM_ADMIN هم مجاز به تبدیل است (دکمهٔ تبدیل برای او نمایش داده می‌شود)
    if not (actor_roles & {"ORG_MANAGER", "RECEPTION", "SYSTEM_ADMIN"}):
        if "COUNSELOR" not in actor_roles:
            raise HTTPException(status_code=403, detail="دسترسی مجاز نیست")
        counselor = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
        # فاز ۱۱۴ — مشاور انتخابی مراجع هم به‌عنوان مشاور مجازِ تبدیل پذیرفته می‌شود
        if counselor is None or (payload.counselor_id or r.preferred_counselor_id) != counselor.id:
            raise HTTPException(status_code=403, detail="مشاور فقط می‌تواند درخواست را با خودش به‌عنوان مشاور تبدیل کند")
    if r.status not in CONVERTIBLE:
        # فاز ۱۲۱ — تبدیل idempotent: اگر درخواست قبلاً «تبدیل» شده باشد (مثلاً
        # پاسخ موفق در مسیر CDN/WAF به کلاینت نرسیده و کلاینت همان POST را دوباره
        # فرستاده)، به‌جای ۴۰۹ گیج‌کننده، همان نتیجهٔ موفق با پرچم idempotent
        # برگردد — تلاش دوبارهٔ تبدیل همیشه امن است.
        if r.status == "converted" and r.applicant_id is not None:
            _case_number = None
            if r.case_id:
                _case = db.get(Case, r.case_id)
                _case_number = _case.case_number if _case else None
            return {
                "status": "converted",
                "idempotent": True,
                "applicant_id": str(r.applicant_id),
                "applicant_created": False,
                "user_created": False,
                "activation_path": None,
                "case_id": str(r.case_id) if r.case_id else None,
                "case_number": _case_number,
                "first_appointment_created": False,
            }
        raise HTTPException(status_code=409, detail="این درخواست قبلاً تبدیل یا بایگانی شده است")

    full_name = (r.full_name or "").strip()
    parts = full_name.split(" ", 1)
    first = parts[0] if parts else full_name
    last = parts[1] if len(parts) > 1 else "—"

    applicant = db.scalar(select(Applicant).where(Applicant.mobile == r.mobile))
    created_applicant = False
    if applicant is None:
        applicant = Applicant(
            first_name=first, last_name=last, mobile=r.mobile,
            status="active", record_source="manual",
        )
        db.add(applicant)
        db.flush()
        created_applicant = True

    # فاز ۱۱۵ — حساب کاربری «کارتابل من» برای متقاضی (فردی و سازمانی):
    # بدون حساب، مراجع به گفتگوی آنلاین/آزمون‌های من/پرسشنامه‌ها/تاریخچه دسترسی ندارد.
    user_created = False
    activation_path = None
    if applicant.user_id is None:
        uname = (r.mobile or "").strip().lower()
        existing_u = db.scalar(select(User).where(User.username == uname)) if uname else None
        if existing_u is None and uname:
            u = User(
                username=uname, display_name=full_name,
                status=UserStatus.PENDING, must_change_password=True,
                organization_id=applicant.organization_id,
            )
            u.roles.append(db.get(Role, "APPLICANT"))
            db.add(u)
            db.flush()
            applicant.user_id = u.id
            user_created = True
            _settings = get_settings()
            raw, token_hash = generate_activation_token()
            db.add(ActivationToken(
                user_id=u.id, token_hash=token_hash,
                expires_at=datetime.now(timezone.utc) + timedelta(hours=_settings.activation_token_expire_hours),
            ))
            activation_path = f"/panel/activate?token={raw}"
        elif existing_u is not None:
            applicant.user_id = existing_u.id

    case_id = None
    case_number = None
    appt_created = False
    if payload.create_case:
        # فاز ۱۱۴ — اگر پذیرش مشاور را خالی گذاشته باشد، مشاورِ انتخابی مراجع در سایت پیش‌فرض است
        counselor_id = payload.counselor_id or r.preferred_counselor_id
        if counselor_id is not None:
            cc = db.get(Counselor, counselor_id)
            if cc is None or cc.status != "active":
                raise HTTPException(status_code=422, detail="مشاور انتخاب‌شده فعال نیست")
        case = Case(
            case_number=generate_case_number(db),
            applicant_id=applicant.id,
            acceptance_date=date_type.today(),
            service_location_id=payload.service_location_id,
            service_type=r.topic,
            created_by=actor.id,
        )
        db.add(case)
        db.flush()
        if counselor_id is not None:
            db.add(CaseAssignment(
                case_id=case.id, counselor_id=counselor_id,
                reason="تبدیل از درخواست مشاوره سایت", assigned_by=actor.id, role_in_case="primary",
            ))
            case.primary_counselor_id = counselor_id
            case.status = CaseStatus.ACTIVE
        else:
            case.status = CaseStatus.AWAITING_ASSIGNMENT
        case_id = case.id
        case_number = case.case_number
        if payload.first_appointment_at:
            if counselor_id is None:
                raise HTTPException(status_code=422, detail="برای ثبت نوبت اولیه، انتخاب مشاور الزامی است")
            try:
                appt_at = rdt.fromisoformat(payload.first_appointment_at).replace(tzinfo=rtz.utc)
            except ValueError:
                raise HTTPException(status_code=422, detail="زمان نوبت اولیه نامعتبر است")
            stv = payload.session_type if payload.session_type in ("in_person", "phone", "online") else r.session_type
            _appt = Appointment(
                case_id=case.id, counselor_id=counselor_id,
                scheduled_at=appt_at, status="scheduled",
                duration_minutes=45,  # فاز ۱۲۴b — پیش‌فرض بازهٔ گفتگوی چت/نوبت اولیه
                session_type=stv,
                note="نوبت اولیه — تبدیل از درخواست سایت", created_by=actor.id,
            )
            db.add(_appt)
            db.flush()
            # فاز ۱۲۴ — گفتگوی چت متصل به نوبت آنلاین (سپر داخلی؛ خطا تبدیل را نمی‌شکند)
            from app.services.chat_session import ensure_chat_for_appointment
            ensure_chat_for_appointment(db, _appt)
            appt_created = True

    # فاز ۱۱۹ — انتقال «converted» از ماشین وضعیت (تاریخچهٔ استاندارد)
    try:
        transition_consultation(db, r, "converted", actor)
    except InvalidTransition:
        db.rollback()
        raise HTTPException(status_code=409, detail="انتقال وضعیت به «converted» مجاز نیست")
    r.applicant_id = applicant.id
    r.case_id = case_id
    r.handled_by = actor.id
    from datetime import datetime as dt, timezone as tz
    r.handled_at = dt.now(tz.utc)
    # فاز ۱۱۴ — اعلان به مشاور منتسب: درخواست به «کارتابل مشاور» می‌رود
    if payload.create_case and case_id:
        _cc = db.get(Counselor, counselor_id) if counselor_id else None
        if _cc is not None and _cc.user_id:
            notify_user(
                db,
                recipient_user_id=_cc.user_id,
                event_code="consultation.assigned",
                title="درخواست مشاوره جدید به نام شما ثبت شد",
                body=(f"مراجع: {full_name} | موضوع: {r.topic}"
                      + (" | نوبت اولیه ثبت شد" if appt_created else "")),
                category="case",
                entity_type="case",
                entity_id=str(case_id),
            )
    db.commit()
    record_audit(db, action="consultation.converted", actor_user_id=actor.id,
                 entity_type="consultation_request", entity_id=str(r.id),
                 detail={"applicant_id": str(applicant.id), "case_id": str(case_id) if case_id else None})
    return {
        "status": "converted",
        "applicant_id": str(applicant.id),
        "applicant_created": created_applicant,
        "user_created": user_created,
        "activation_path": activation_path,
        "case_id": str(case_id) if case_id else None,
        "case_number": case_number,
        "first_appointment_created": appt_created,
    }

class ManualConsultationCreate(BaseModel):
    full_name: str = Field(min_length=3, max_length=200)
    mobile: str = Field(min_length=10, max_length=20)
    topic: str = Field(min_length=2, max_length=100)
    preferred_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    preferred_slot: str | None = Field(default=None, max_length=30)
    city: str | None = Field(default=None, max_length=100)
    referral_source: str | None = Field(default=None, max_length=200)
    message: str | None = Field(default=None, max_length=2000)
    reception_note: str | None = Field(default=None, max_length=2000)
    # فاز ۸۷ — نوع درخواست: in_person (حضوری) | phone (تلفنی) | online (آنلاین)
    request_type: str | None = Field(default="in_person", max_length=20)
    # فاز ۱۱۴ — نوع مشاوره: in_person | phone | online (صوتی/تصویری)
    session_type: str | None = Field(default=None, max_length=20)


def _normalize_mobile_staff(raw: str) -> str:
    s = (raw or "").strip()
    for ch in (" ", "-", "(", ")"):
        s = s.replace(ch, "")
    if s.startswith("+98"):
        s = "0" + s[3:]
    elif s.startswith("98") and len(s) == 12:
        s = "0" + s[2:]
    return s


@router.post("/consultation-requests", status_code=201)
def create_consultation_request(payload: ManualConsultationCreate, db: Session = Depends(get_db), actor=Depends(require_roles("ORG_MANAGER", "RECEPTION", "COUNSELOR", "SYSTEM_ADMIN"))) -> dict:
    """ثبت حضوری/تلفنی درخواست مشاوره توسط کارکنان (بند ۹.۱ سند)"""
    mobile = _normalize_mobile_staff(payload.mobile)
    if not re.fullmatch(r"09\d{9}", mobile):
        raise HTTPException(status_code=422, detail="شماره موبایل معتبر نیست (نمونه: 09121234567)")
    preferred = None
    if payload.preferred_date:
        try:
            preferred = date_type.fromisoformat(payload.preferred_date)
        except ValueError:
            raise HTTPException(status_code=422, detail="تاریخ نامعتبر است")
    r = ConsultationRequest(
        full_name=payload.full_name.strip(),
        mobile=mobile,
        topic=payload.topic.strip(),
        preferred_date=preferred,
        preferred_slot=payload.preferred_slot,
        message=payload.message,
        city=payload.city,
        referral_source=payload.referral_source or "ثبت در پنل",
        reception_note=payload.reception_note,
        # فاز ۸۷ — نوع درخواست ثبت‌شده توسط پذیرش
        request_type=(payload.request_type if payload.request_type in ("in_person", "phone", "online") else "in_person"),
        # فاز ۱۱۴ — نوع مشاوره انتخابی
        session_type=(payload.session_type if payload.session_type in ("in_person", "phone", "online") else None),
        status="in_review",
    )
    db.add(r)
    db.commit()
    record_audit(db, action="consultation.created_by_staff", actor_user_id=actor.id,
                 entity_type="consultation_request", entity_id=str(r.id))
    return {
        "id": str(r.id),
        "full_name": r.full_name,
        "mobile": r.mobile,
        "status": r.status,
    }


# ================================================================ فاز ۱۱۴
class AssignPsychTestIn(BaseModel):
    test_id: uuid.UUID


@router.get("/consultation-requests/mine")
def my_assigned_consultation_requests(
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """کارتابل مشاور (فاز ۱۱۴) — درخواست‌هایی که مراجع در سایت «مشاور را
    انتخاب کرده» و به نام این مشاور ثبت شده‌اند؛ مشاور آن‌ها را می‌بیند و
    می‌تواند مستقیماً تبدیل به پرونده کند (بند بازخورد میدانی)."""
    roles = {rc.code for rc in actor.roles}
    counselor = None
    if "COUNSELOR" in roles and "SYSTEM_ADMIN" not in roles:
        counselor = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
        if counselor is None:
            return {"items": [], "counselor_id": None}
        q = select(ConsultationRequest).where(
            ConsultationRequest.preferred_counselor_id == counselor.id,
            ConsultationRequest.status.in_(("new", "in_review")),
        )
    else:
        # پذیرش/مدیر: همهٔ درخواست‌های دارای مشاور انتخابی
        q = select(ConsultationRequest).where(
            ConsultationRequest.preferred_counselor_id.isnot(None),
            ConsultationRequest.status.in_(("new", "in_review")),
        )
    items = db.scalars(q.order_by(ConsultationRequest.created_at.desc()).limit(50)).all()
    return {"items": [_out(db, r) for r in items], "counselor_id": str(counselor.id) if counselor else None}


@router.post("/cases/{case_id}/assign-psych-test", status_code=201)
def assign_psych_test(
    case_id: uuid.UUID,
    payload: AssignPsychTestIn,
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """گرفتن آزمون توسط مشاور در جلسه (فاز ۱۱۴): آزمون منتشرشده به مراجع
    اختصاص می‌یابد؛ اگر مراجع حساب کاربری فعال داشته باشد اعلان می‌گیرد و
    لینک اجرا برگردانده می‌شود تا در صورت نیاز از طریق گفتگو/SMS ارسال شود."""
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    roles = {rc.code for rc in actor.roles}
    if "SYSTEM_ADMIN" not in roles and "ORG_MANAGER" not in roles:
        counselor = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
        if counselor is None or not counselor_can_access(db, counselor.id, case):
            raise HTTPException(status_code=403, detail="دسترسی به این پرونده مجاز نیست")
    test = db.get(PsychTest, payload.test_id)
    if test is None or test.status != "published":
        raise HTTPException(status_code=404, detail="آزمون منتشرشده یافت نشد")
    applicant = db.get(Applicant, case.applicant_id) if case.applicant_id else None
    # فاز ۱۱۵ — تخصیص به‌صورت رکورد ماندگار ثبت می‌شود تا مشاور و «کارتابل من» ببینند
    db.add(CaseTaskAssignment(
        case_id=case.id, applicant_id=case.applicant_id, kind="psych_test",
        test_id=test.id, assigned_by=actor.id,
    ))
    notified = False
    if applicant is not None and applicant.user_id:
        u = db.get(User, applicant.user_id)
        if u is not None and u.status == UserStatus.ACTIVE:
            notify_user(
                db,
                recipient_user_id=applicant.user_id,
                event_code="psych.test.assigned",
                title=f"آزمون «{test.title}» برای شما ارسال شد",
                body="از پنل خود، بخش آزمون‌ها می‌توانید آزمون را اجرا کنید؛ پس از تکمیل، نتیجه در پرونده ثبت می‌شود.",
                category="assessment",
                entity_type="psych_test",
                entity_id=str(test.id),
            )
            notified = True
    record_audit(db, action="psych.test.assigned_by_counselor", actor_user_id=actor.id,
                 entity_type="case", entity_id=str(case.id),
                 detail={"test_id": str(test.id), "notified": notified})
    db.commit()
    return {
        "test_id": str(test.id),
        "test_title": test.title,
        "run_path": f"/panel/psych-tests/{test.slug}/run",
        "notified": notified,
    }


@router.post("/cases/{case_id}/satisfaction-survey", status_code=201)
def send_satisfaction_survey(
    case_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """ارسال نظرسنجی رضایت پس از مشاوره (فاز ۱۱۴): قالب نظرسنجی استاندارد
    «نظرسنجی رضایت مشاوره» را (در صورت نبود) می‌سازد و برای مراجع اعلان می‌فرستد."""
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    roles = {rc.code for rc in actor.roles}
    if "SYSTEM_ADMIN" not in roles and "ORG_MANAGER" not in roles:
        counselor = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
        if counselor is None or not counselor_can_access(db, counselor.id, case):
            raise HTTPException(status_code=403, detail="دسترسی به این پرونده مجاز نیست")

    code = "CONSULT_SATISFACTION_V1"
    tpl = db.scalar(select(FormTemplate).where(FormTemplate.code == code))
    if tpl is None:
        tpl = FormTemplate(
            code=code,
            title="نظرسنجی رضایت مشاوره",
            description="تجربهٔ شما از جلسهٔ مشاوره؛ پاسخ شما محرمانه است و فقط برای بهبود خدمات استفاده می‌شود.",
            kind="survey",
            fields=[
                {"id": "q1", "type": "rating", "label": "کیفیت جلسهٔ مشاوره", "required": True},
                {"id": "q2", "type": "rating", "label": "رفتار و برخورد مشاور", "required": True},
                {"id": "q3", "type": "rating", "label": "رضایت از نتیجهٔ جلسه", "required": True},
                {"id": "q4", "type": "text", "label": "نکتهٔ پیشنهادی شما", "required": False},
            ],
            is_active=True,
            created_by_id=actor.id,
        )
        db.add(tpl)
        db.flush()

    applicant = db.get(Applicant, case.applicant_id) if case.applicant_id else None
    notified = False
    if applicant is not None and applicant.user_id:
        u = db.get(User, applicant.user_id)
        if u is not None and u.status == UserStatus.ACTIVE:
            dup = db.scalar(
                select(func.count()).select_from(Notification).where(
                    Notification.recipient_user_id == applicant.user_id,
                    Notification.event_code == "consult.survey",
                    Notification.entity_id == str(tpl.id),
                )
            ) or 0
            if dup == 0:
                notify_user(
                    db,
                    recipient_user_id=applicant.user_id,
                    event_code="consult.survey",
                    title="نظرسنجی رضایت مشاوره — لطفاً مشارکت کنید",
                    body="تجربهٔ خود از جلسهٔ مشاوره را ثبت کنید: پنل ← فرم‌های من ← نظرسنجی رضایت مشاوره.",
                    category="system",
                    entity_type="form_template",
                    entity_id=str(tpl.id),
                )
                notified = True
    record_audit(db, action="consult.survey.sent", actor_user_id=actor.id,
                 entity_type="case", entity_id=str(case.id),
                 detail={"template_id": str(tpl.id), "notified": notified})
    db.commit()
    return {
        "template_id": str(tpl.id),
        "template_title": tpl.title,
        "notified": notified,
    }


class SendFormIn(BaseModel):
    template_id: uuid.UUID


@router.get("/cases/{case_id}/task-assignments")
def case_task_assignments(
    case_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """فاز ۱۱۵ — آزمون‌ها و پرسشنامه‌های تخصیص‌یافته به مراجع این پرونده؛
    مشاور در جلسه می‌بیند مراجع چه چیزی باید پر کند و چه چیزی تکمیل شده است."""
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    roles = {rc.code for rc in actor.roles}
    if "SYSTEM_ADMIN" not in roles and "ORG_MANAGER" not in roles:
        counselor = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
        if counselor is None or not counselor_can_access(db, counselor.id, case):
            raise HTTPException(status_code=403, detail="دسترسی به این پرونده مجاز نیست")
    applicant = db.get(Applicant, case.applicant_id) if case.applicant_id else None
    user_id = applicant.user_id if applicant else None
    rows = db.scalars(
        select(CaseTaskAssignment).where(CaseTaskAssignment.case_id == case.id)
        .order_by(CaseTaskAssignment.created_at.desc()).limit(100)
    ).all()
    items = []
    for t in rows:
        title = "—"
        status = "pending"
        path = None
        if t.kind == "psych_test":
            test = db.get(PsychTest, t.test_id) if t.test_id else None
            title = test.title if test else "—"
            path = f"/panel/psych-tests/{test.slug}/run" if test else None
            done = 0
            if user_id and t.test_id:
                done = db.scalar(
                    select(func.count()).select_from(PsychAttempt).where(
                        PsychAttempt.test_id == t.test_id, PsychAttempt.user_id == user_id
                    )
                ) or 0
            status = "completed" if done else "pending"
        else:
            tpl = db.get(FormTemplate, t.template_id) if t.template_id else None
            title = tpl.title if tpl else "—"
            path = f"/panel/form-fill/{t.template_id}" if t.template_id else None
            done = 0
            if user_id and t.template_id:
                done = db.scalar(
                    select(func.count()).select_from(FormResponse).where(
                        FormResponse.template_id == t.template_id, FormResponse.respondent_id == user_id
                    )
                ) or 0
            status = "completed" if done else "pending"
        items.append({
            "id": str(t.id),
            "kind": t.kind,
            "title": title,
            "status": status,
            "path": path,
            "created_at": t.created_at.isoformat() if t.created_at else None,
            "note": t.note,
        })
    return {"items": items}


@router.post("/cases/{case_id}/send-form", status_code=201)
def send_form_to_applicant(
    case_id: uuid.UUID,
    payload: SendFormIn,
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """فاز ۱۱۵ — ارسال پرسشنامه (فرم) به مراجع؛ در «کارتابل من» او قابل تکمیل است."""
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    roles = {rc.code for rc in actor.roles}
    if "SYSTEM_ADMIN" not in roles and "ORG_MANAGER" not in roles:
        counselor = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
        if counselor is None or not counselor_can_access(db, counselor.id, case):
            raise HTTPException(status_code=403, detail="دسترسی به این پرونده مجاز نیست")
    tpl = db.get(FormTemplate, payload.template_id)
    if tpl is None or not tpl.is_active:
        raise HTTPException(status_code=404, detail="پرسشنامه فعال یافت نشد")
    applicant = db.get(Applicant, case.applicant_id) if case.applicant_id else None
    notified = False
    if applicant is not None and applicant.user_id:
        u = db.get(User, applicant.user_id)
        if u is not None and u.status == UserStatus.ACTIVE:
            notify_user(
                db,
                recipient_user_id=applicant.user_id,
                event_code="form.assigned",
                title=f"پرسشنامه «{tpl.title}» برای شما ارسال شد",
                body="از «کارتابل من» بخش پرسشنامه‌های من می‌توانید آن را تکمیل کنید.",
                category="system",
                entity_type="form_template",
                entity_id=str(tpl.id),
            )
            notified = True
    dup = db.scalar(
        select(func.count()).select_from(CaseTaskAssignment).where(
            CaseTaskAssignment.case_id == case.id,
            CaseTaskAssignment.kind == "form",
            CaseTaskAssignment.template_id == tpl.id,
        )
    ) or 0
    if dup == 0:
        db.add(CaseTaskAssignment(
            case_id=case.id, applicant_id=case.applicant_id, kind="form",
            template_id=tpl.id, assigned_by=actor.id,
        ))
    record_audit(db, action="form.assigned_to_applicant", actor_user_id=actor.id,
                 entity_type="case", entity_id=str(case.id),
                 detail={"template_id": str(tpl.id), "notified": notified})
    db.commit()
    return {"template_id": str(tpl.id), "template_title": tpl.title, "notified": notified}
