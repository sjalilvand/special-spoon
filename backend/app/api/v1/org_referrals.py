import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.api.v1.cases import generate_case_number
from app.core.dates import normalize_digits
from app.db.session import get_db
from app.models.appointment import Appointment, AppointmentStatus
from app.models.case import Case, CaseAssignment, CaseStatus
from app.models.integration import SmsOutbox, SmsOutboxStatus
from app.models.org_contract import Contract, Organization
from app.models.org_referral import (
    CaseTestAssignment,
    OrgReferralVoucher,
    OrgReferralVoucherRow,
    VoucherStatus,
)
from app.models.people import Applicant, Counselor
from app.models.psych_test import PsychAttempt, PsychStatus, PsychTest
from app.models.user import User
from app.schemas.org_referral import (
    CaseTestAssignCreate,
    VoucherBookAndConvert,
    VoucherCreate,
    VoucherRowConsume,
)
from app.services.audit import record_audit
from app.services.otp import normalize_mobile

router = APIRouter(tags=["org-referrals"])

STAFF_ROLES = ("SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR")
ALL_CLINICAL_ROLES = (*STAFF_ROLES, "COUNSELOR")

RELATION_LABELS = {
    "self": "خود همکار",
    "spouse": "همسر",
    "child": "فرزند",
    "parent": "والدین",
    "other": "سایر بستگان",
}


def _voucher_out(db: Session, v: OrgReferralVoucher) -> dict:
    org = db.get(Organization, v.organization_id)
    case = db.get(Case, v.case_id) if v.case_id else None
    rows_out = []
    for r in v.rows:
        c = db.get(Counselor, r.counselor_id) if r.counselor_id else None
        rows_out.append({
            "id": str(r.id),
            "row_number": r.row_number,
            "service_kind": r.service_kind,
            "service_date": r.service_date.isoformat(),
            "appointment_id": str(r.appointment_id) if r.appointment_id else None,
            "session_id": str(r.session_id) if r.session_id else None,
            "psych_attempt_id": str(r.psych_attempt_id) if r.psych_attempt_id else None,
            "counselor_name": f"{c.first_name} {c.last_name}" if c else None,
            "counselor_confirmed_at": r.counselor_confirmed_at.isoformat() if r.counselor_confirmed_at else None,
            "client_confirmed_at": r.client_confirmed_at.isoformat() if r.client_confirmed_at else None,
            "gross_amount": float(r.gross_amount or 0),
            "org_share_amount": float(r.org_share_amount or 0),
            "applicant_share_amount": float(r.applicant_share_amount or 0),
            "status": r.status,
            "note": r.note,
        })
    return {
        "id": str(v.id),
        "organization_id": str(v.organization_id),
        "organization_name": org.name if org else None,
        "contract_id": str(v.contract_id) if v.contract_id else None,
        "voucher_number": v.voucher_number,
        "issue_date": v.issue_date.isoformat(),
        "expiry_date": v.expiry_date.isoformat() if v.expiry_date else None,
        "employee_national_id": v.employee_national_id,
        "employee_personnel_code": v.employee_personnel_code,
        "employee_full_name": v.employee_full_name,
        "patient_full_name": v.patient_full_name,
        "patient_relation": v.patient_relation,
        "patient_relation_label": RELATION_LABELS.get(v.patient_relation, v.patient_relation),
        "patient_mobile": v.patient_mobile,
        "applicant_id": str(v.applicant_id) if v.applicant_id else None,
        "case_id": str(v.case_id) if v.case_id else None,
        "case_number": case.case_number if case else None,
        "max_sessions": v.max_sessions,
        "used_sessions": v.used_sessions,
        "remaining_sessions": max(0, v.max_sessions - v.used_sessions),
        "max_tests": v.max_tests,
        "used_tests": v.used_tests,
        "remaining_tests": max(0, v.max_tests - v.used_tests),
        "status": v.status,
        "sms_sent_at": v.sms_sent_at.isoformat() if v.sms_sent_at else None,
        "reception_verified_at": v.reception_verified_at.isoformat() if v.reception_verified_at else None,
        "note": v.note,
        "rows": rows_out,
        "created_at": v.created_at.isoformat() if v.created_at else None,
    }


@router.get("/org-vouchers")
def list_vouchers(
    q: str = Query(default="", max_length=100),
    status: str = Query(default="", max_length=30),
    organization_id: uuid.UUID | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*ALL_CLINICAL_ROLES)),
) -> dict:
    stmt = select(OrgReferralVoucher)
    if organization_id is not None:
        stmt = stmt.where(OrgReferralVoucher.organization_id == organization_id)
    if status:
        stmt = stmt.where(OrgReferralVoucher.status == status)
    if q.strip():
        term = f"%{normalize_digits(q.strip())}%"
        stmt = stmt.where(
            or_(
                OrgReferralVoucher.voucher_number.ilike(term),
                OrgReferralVoucher.employee_national_id.ilike(term),
                OrgReferralVoucher.employee_full_name.ilike(term),
                OrgReferralVoucher.patient_full_name.ilike(term),
                OrgReferralVoucher.patient_mobile.ilike(term),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = db.scalars(
        stmt.order_by(OrgReferralVoucher.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return {"items": [_voucher_out(db, v) for v in items], "total": total, "page": page, "page_size": page_size}


@router.post("/org-vouchers", status_code=201)
def create_voucher(
    payload: VoucherCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*STAFF_ROLES)),
) -> dict:
    org = db.get(Organization, payload.organization_id)
    if org is None:
        raise HTTPException(status_code=404, detail="سازمان یافت نشد")

    vno = normalize_digits(payload.voucher_number.strip())
    if db.scalar(select(OrgReferralVoucher.id).where(OrgReferralVoucher.voucher_number == vno)) is not None:
        raise HTTPException(status_code=409, detail="این شماره معرفی‌نامه قبلاً ثبت شده است")

    mobile = normalize_mobile(payload.patient_mobile)
    emp_nid = normalize_digits(payload.employee_national_id.strip())

    contract_id = payload.contract_id
    if contract_id is None:
        active_contract = db.scalar(
            select(Contract)
            .where(Contract.organization_id == org.id, Contract.status == "active")
            .order_by(Contract.valid_from.desc())
            .limit(1)
        )
        if active_contract:
            contract_id = active_contract.id

    now = datetime.now(timezone.utc)
    v = OrgReferralVoucher(
        organization_id=org.id,
        contract_id=contract_id,
        voucher_number=vno,
        issue_date=payload.issue_date,
        expiry_date=payload.expiry_date,
        employee_national_id=emp_nid,
        employee_personnel_code=payload.employee_personnel_code,
        employee_full_name=payload.employee_full_name.strip(),
        patient_full_name=payload.patient_full_name.strip(),
        patient_relation=payload.patient_relation,
        patient_mobile=mobile,
        max_sessions=payload.max_sessions,
        max_tests=payload.max_tests,
        status=VoucherStatus.CONTACTED if payload.send_welcome_sms else VoucherStatus.REGISTERED,
        sms_sent_at=now if payload.send_welcome_sms else None,
        note=payload.note,
        created_by=actor.id,
    )
    db.add(v)
    db.flush()

    if payload.send_welcome_sms:
        msg = (
            f"{v.patient_full_name} گرامی، معرفی‌نامه خدمات روان‌شناختی {org.name} "
            f"(شماره {v.voucher_number} - سقف {v.max_sessions} جلسه) در مرکز مشاوره رز ثبت شد. "
            f"جهت هماهنگی زمان جلسه با پذیرش کلینیک تماس بگیرید."
        )
        db.add(SmsOutbox(
            recipient_mobile=mobile,
            body=msg,
            purpose="org_voucher_welcome",
            status=SmsOutboxStatus.PENDING,
        ))

    db.commit()
    record_audit(db, action="org_voucher.created", actor_user_id=actor.id, entity_type="org_voucher", entity_id=str(v.id))
    return _voucher_out(db, v)


@router.post("/org-vouchers/{voucher_id}/verify-and-book")
def verify_and_book_voucher(
    voucher_id: uuid.UUID,
    payload: VoucherBookAndConvert,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*STAFF_ROLES)),
) -> dict:
    v = db.get(OrgReferralVoucher, voucher_id)
    if v is None:
        raise HTTPException(status_code=404, detail="معرفی‌نامه یافت نشد")
    if v.status in (VoucherStatus.CANCELLED, VoucherStatus.EXPIRED, VoucherStatus.SETTLED):
        raise HTTPException(status_code=409, detail="این معرفی‌نامه قابل فعال‌سازی نیست")
    if v.expiry_date and v.expiry_date < date.today():
        v.status = VoucherStatus.EXPIRED
        db.commit()
        raise HTTPException(status_code=409, detail="مهلت اعتبار معرفی‌نامه به پایان رسیده است")

    counselor = db.get(Counselor, payload.counselor_id)
    if counselor is None or counselor.status != "active":
        raise HTTPException(status_code=422, detail="مشاور انتخابی معتبر یا فعال نیست")

    applicant = db.scalar(select(Applicant).where(Applicant.mobile == v.patient_mobile).limit(1))
    if applicant is None:
        # فاز ۱۲۴c — کارمندِ بازگشتی با همان کد ملی: رکورد تکراری نساز (500 نشود)
        if v.patient_relation == "self":
            applicant = db.scalar(select(Applicant).where(Applicant.national_id == v.employee_national_id).limit(1))
        if applicant is not None:
            applicant.organization_id = v.organization_id
            # موبایل معرفی‌نامهٔ جدید ملاک است (ممکن است شمارهٔ کارمند به‌روز شده باشد)
            applicant.mobile = v.patient_mobile
    if applicant is None:
        parts = v.patient_full_name.strip().split(" ", 1)
        applicant = Applicant(
            first_name=parts[0],
            last_name=parts[1] if len(parts) > 1 else "—",
            national_id=v.employee_national_id if v.patient_relation == "self" else None,
            mobile=v.patient_mobile,
            organization_id=v.organization_id,
            status="active",
            record_source="org_voucher",
        )
        db.add(applicant)
        db.flush()
    else:
        applicant.organization_id = v.organization_id

    case = db.get(Case, v.case_id) if v.case_id else None
    if case is None:
        case = Case(
            case_number=generate_case_number(db),
            applicant_id=applicant.id,
            acceptance_date=date.today(),
            service_location_id=payload.service_location_id,
            service_type="مشاوره سازمانی (معرفی‌نامه)",
            primary_counselor_id=counselor.id,
            status=CaseStatus.ACTIVE,
            created_by=actor.id,
        )
        db.add(case)
        db.flush()
        db.add(CaseAssignment(
            case_id=case.id,
            counselor_id=counselor.id,
            role_in_case="primary",
            reason=f"پذیرش با معرفی‌نامه سازمانی {v.voucher_number}",
        ))
    else:
        case.primary_counselor_id = counselor.id
        case.status = CaseStatus.ACTIVE

    try:
        sched_dt = datetime.fromisoformat(payload.scheduled_at.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=422, detail="فرمت زمان نوبت نامعتبر است")

    # فاز ۱۲۲ — idempotent: اگر همین نوبت (مشاور+زمان، وضعیت scheduled) از قبل
    # ثبت شده (مثلاً پاسخ اول گم شده و کلاینت همان درخواست را دوباره فرستاده)،
    # نوبت تکراری نساز — با قید یکتای uq_appointments_active_slot (فاز ۱۱۸) سازگار است
    dup_appt = db.scalar(
        select(Appointment).where(
            Appointment.counselor_id == counselor.id,
            Appointment.scheduled_at == sched_dt,
            Appointment.status == AppointmentStatus.SCHEDULED,
        )
    )
    appt_final = dup_appt
    if dup_appt is None:
        # فاز ۱۲۴b — نوع مشاورهٔ نوبت؛ «online» ساخت گفتگوی چت متصل را فعال می‌کند
        stv = payload.session_type if payload.session_type in ("in_person", "phone", "online") else None
        appt_final = Appointment(
            case_id=case.id,
            counselor_id=counselor.id,
            scheduled_at=sched_dt,
            duration_minutes=payload.duration_minutes,
            location=payload.location,
            status=AppointmentStatus.SCHEDULED,
            session_type=stv,
            note=payload.note or f"معرفی‌نامه سازمانی شماره {v.voucher_number}",
            created_by=actor.id,
        )
        db.add(appt_final)
        db.flush()

    # فاز ۱۲۴ — گفتگوی چت متصل به نوبت آنلاین معرفی‌نامه (سپر داخلی)
    if appt_final is not None:
        from app.services.chat_session import ensure_chat_for_appointment
        ensure_chat_for_appointment(db, appt_final)

    now = datetime.now(timezone.utc)
    v.applicant_id = applicant.id
    v.case_id = case.id
    v.status = VoucherStatus.ACTIVE
    if v.reception_verified_at is None:
        v.reception_verified_at = now
        v.reception_verified_by = actor.id

    db.commit()
    record_audit(db, action="org_voucher.verified_booked", actor_user_id=actor.id, entity_type="org_voucher", entity_id=str(v.id))
    return _voucher_out(db, v)


@router.post("/org-vouchers/{voucher_id}/consume-row")
def consume_voucher_row(
    voucher_id: uuid.UUID,
    payload: VoucherRowConsume,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*ALL_CLINICAL_ROLES)),
) -> dict:
    v = db.get(OrgReferralVoucher, voucher_id)
    if v is None:
        raise HTTPException(status_code=404, detail="معرفی‌نامه یافت نشد")
    if v.status not in (VoucherStatus.ACTIVE, VoucherStatus.CONTACTED):
        raise HTTPException(status_code=409, detail="معرفی‌نامه در وضعیت فعال نیست")

    if payload.service_kind == "counseling" and v.used_sessions >= v.max_sessions:
        raise HTTPException(status_code=409, detail=f"سقف {v.max_sessions} جلسه این معرفی‌نامه تکمیل شده است")
    if payload.service_kind == "psych_test" and v.used_tests >= v.max_tests:
        raise HTTPException(status_code=409, detail=f"سقف {v.max_tests} آزمون روان‌شناختی این معرفی‌نامه تکمیل شده است")

    next_row_num = (max((r.row_number for r in v.rows), default=0)) + 1
    counselor = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
    now = datetime.now(timezone.utc)

    row = OrgReferralVoucherRow(
        voucher_id=v.id,
        row_number=next_row_num,
        service_kind=payload.service_kind,
        service_date=payload.service_date or date.today(),
        appointment_id=payload.appointment_id,
        session_id=payload.session_id,
        psych_attempt_id=payload.psych_attempt_id,
        counselor_id=counselor.id if counselor else None,
        counselor_confirmed_at=now,
        client_confirmed_at=now if payload.client_confirmed else None,
        gross_amount=Decimal(str(payload.gross_amount)),
        org_share_amount=Decimal(str(payload.org_share_amount)),
        applicant_share_amount=Decimal(str(payload.applicant_share_amount)),
        status="confirmed",
        note=payload.note,
    )
    db.add(row)

    if payload.service_kind == "counseling":
        v.used_sessions += 1
    else:
        v.used_tests += 1

    if v.used_sessions >= v.max_sessions and v.used_tests >= v.max_tests:
        v.status = VoucherStatus.COMPLETED

    db.commit()
    db.refresh(v)
    record_audit(db, action="org_voucher.row_consumed", actor_user_id=actor.id, entity_type="org_voucher", entity_id=str(v.id))
    return _voucher_out(db, v)


@router.get("/cases/{case_id}/org-voucher")
def get_case_voucher(
    case_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*ALL_CLINICAL_ROLES)),
) -> dict:
    v = db.scalar(
        select(OrgReferralVoucher)
        .where(OrgReferralVoucher.case_id == case_id)
        .order_by(OrgReferralVoucher.created_at.desc())
        .limit(1)
    )
    return {"voucher": _voucher_out(db, v) if v else None}


@router.get("/cases/{case_id}/test-assignments")
def list_case_test_assignments(
    case_id: uuid.UUID,
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles(*ALL_CLINICAL_ROLES)),
) -> dict:
    rows = db.execute(
        select(CaseTestAssignment, PsychTest, PsychAttempt)
        .join(PsychTest, CaseTestAssignment.test_id == PsychTest.id)
        .outerjoin(PsychAttempt, CaseTestAssignment.attempt_id == PsychAttempt.id)
        .where(CaseTestAssignment.case_id == case_id)
        .order_by(CaseTestAssignment.assigned_at.desc())
    ).all()
    items = []
    for cta, pt, att in rows:
        items.append({
            "id": str(cta.id),
            "case_id": str(cta.case_id),
            "test_id": str(cta.test_id),
            "test_title": pt.title,
            "test_slug": pt.slug,
            "estimated_minutes": pt.estimated_minutes,
            "execution_mode": cta.execution_mode,
            "status": cta.status,
            "counselor_note": cta.counselor_note,
            "assigned_at": cta.assigned_at.isoformat() if cta.assigned_at else None,
            "completed_at": cta.completed_at.isoformat() if cta.completed_at else None,
            "attempt_score": float(att.score) if att else None,
            "attempt_label": att.interpretation_label if att else None,
        })
    return {"items": items}


@router.post("/cases/{case_id}/test-assignments", status_code=201)
def assign_test_to_case(
    case_id: uuid.UUID,
    payload: CaseTestAssignCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("COUNSELOR", "TECHNICAL_SUPERVISOR", "ORG_MANAGER", "SYSTEM_ADMIN")),
) -> dict:
    case = db.get(Case, case_id)
    if case is None:
        raise HTTPException(status_code=404, detail="پرونده یافت نشد")
    test = db.get(PsychTest, payload.test_id)
    if test is None or test.status != PsychStatus.PUBLISHED:
        raise HTTPException(status_code=422, detail="آزمون انتخاب‌شده معتبر یا منتشرشده نیست")

    cta = CaseTestAssignment(
        case_id=case.id,
        test_id=test.id,
        voucher_id=payload.voucher_id,
        assigned_by=actor.id,
        execution_mode=payload.execution_mode,
        status="assigned",
        counselor_note=payload.counselor_note,
    )
    db.add(cta)
    db.commit()
    record_audit(db, action="case.test_assigned", actor_user_id=actor.id, entity_type="case", entity_id=str(case.id))
    return {"id": str(cta.id), "status": cta.status, "test_title": test.title, "test_slug": test.slug}
