from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.appointment import Appointment
from app.models.case import Case
from app.models.people import Applicant, Counselor, OrganizationUnit, ServiceLocation
from app.models.recommendation import Recommendation
from app.models.forms import CaseTaskAssignment, FormResponse, FormTemplate
from app.models.org_referral import CaseTestAssignment
from app.models.psych_test import PsychAttempt, PsychTest
from sqlalchemy import func

router = APIRouter(prefix="/me", tags=["me"])


def _linked_applicant(db: Session, actor) -> Applicant | None:
    if "APPLICANT" not in {r.code for r in actor.roles}:
        return None
    return db.scalar(select(Applicant).where(Applicant.user_id == actor.id))


def _require_linked(db: Session, actor) -> Applicant:
    a = _linked_applicant(db, actor)
    if a is None:
        raise HTTPException(status_code=404, detail="حساب شما به پروفایل متقاضی متصل نیست؛ از پذیرش پیگیری کنید")
    return a


@router.get("/profile")
def my_profile(db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    a = _require_linked(db, actor)
    unit = db.get(OrganizationUnit, a.unit_id) if a.unit_id else None
    loc = db.get(ServiceLocation, a.service_location_id) if a.service_location_id else None
    return {
        "first_name": a.first_name,
        "last_name": a.last_name,
        "national_id": a.national_id,
        "employee_code": a.employee_code,
        "mobile": a.mobile,
        "unit_title": unit.title if unit else None,
        "service_location_title": loc.title if loc else None,
    }


@router.get("/cases")
def my_cases(db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    """بند ۹.۳: وضعیت کلی پرونده بدون نمایش تشخیص یا محتوای بالینی."""
    a = _require_linked(db, actor)
    rows = db.execute(
        select(Case, Counselor)
        .outerjoin(Counselor, Case.primary_counselor_id == Counselor.id)
        .where(Case.applicant_id == a.id)
        .order_by(Case.created_at.desc())
    ).all()
    items = [{
        "id": str(c.id),
        "case_number": c.case_number,
        "status": c.status,
        "acceptance_date": c.acceptance_date.isoformat(),
        "counselor_name": (f"{cc.first_name} {cc.last_name}" if cc else None),
        "consent_status": c.consent_status,
        "service_type": c.service_type,
    } for c, cc in rows]
    return {"items": items}


@router.get("/appointments")
def my_appointments(db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    a = _require_linked(db, actor)
    case_ids = db.scalars(select(Case.id).where(Case.applicant_id == a.id)).all()
    if not case_ids:
        return {"items": []}
    rows = db.execute(
        select(Appointment, Case)
        .join(Case, Appointment.case_id == Case.id)
        .where(Appointment.case_id.in_(case_ids))
        .order_by(Appointment.scheduled_at.desc())
        .limit(30)
    ).all()
    items = [{
        "id": str(ap.id),
        "case_number": c.case_number,
        "scheduled_at": ap.scheduled_at.isoformat(),
        "status": ap.status,
        "location": ap.location,
        "session_type": ap.session_type,
    } for ap, c in rows]
    return {"items": items}


@router.get("/chat-session")
def my_chat_session(db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    """فاز ۱۲۴b — نشست چت آنلاین من (درخواست کارفرما).

    متقاضی در صفحهٔ گفتگو باید «از قبل» گفتگوی نوبت آنلاین خود را ببیند
    (غیرفعال) و گفتگو دقیقاً در زمان انتخاب‌شده فعال شود. خروجی:
    - نوبت آنلاین برنامه‌ریزی‌شده → گفتگوی متصل (اتصال خودکار نوبت‌های قدیمی)
    - وگرنه درخواست چت پرداخت‌شدهٔ فعال → گفتگوی متصل به درخواست
      (ساخت lazy برای رزروهای پیش از این استقرار) یا اطلاعات «در انتظار»
    """
    from app.services.chat_session import (
        ensure_chat_for_appointment, ensure_chat_for_request, request_window, window_for_conversation,
    )
    from app.models.consultation import ConsultationRequest

    a = _require_linked(db, actor)
    now = func.now()

    # ۱) نوبت آنلاین آینده/جاری روی پرونده‌های من
    appt = db.scalar(
        select(Appointment)
        .join(Case, Appointment.case_id == Case.id)
        .where(
            Case.applicant_id == a.id,
            Appointment.session_type == "online",
            Appointment.status == "scheduled",
            Appointment.scheduled_at >= now,
        )
        .order_by(Appointment.scheduled_at.asc()).limit(1)
    )
    if appt is None:
        # آخرین نوبت آنلاین (مثلاً امروز/گذشته) برای نمایش وضعیت
        appt = db.scalar(
            select(Appointment)
            .join(Case, Appointment.case_id == Case.id)
            .where(
                Case.applicant_id == a.id,
                Appointment.session_type == "online",
                Appointment.status == "scheduled",
            )
            .order_by(Appointment.scheduled_at.desc()).limit(1)
        )
    if appt is not None:
        if appt.chat_conversation_id is None:
            # اتصال lazy گفتگو به نوبت‌های ساخته‌شده پیش از فاز ۱۲۴
            ensure_chat_for_appointment(db, appt)
            db.commit()
            db.refresh(appt)
        counselor = db.get(Counselor, appt.counselor_id)
        out = {
            "conversation_id": str(appt.chat_conversation_id) if appt.chat_conversation_id else None,
            "window": window_for_conversation(db, appt.chat_conversation_id) if appt.chat_conversation_id else None,
            "counselor_name": f"{counselor.first_name} {counselor.last_name}".strip() if counselor else None,
            "appointment_status": appt.status,
            "pending": appt.chat_conversation_id is None,
        }
        return {"ok": True, **out}

    # ۲) درخواست چت آنلاین فعال (هنوز تبدیل به پرونده نشده)
    cr = db.scalar(
        select(ConsultationRequest).where(
            ConsultationRequest.session_type == "online",
            ConsultationRequest.preferred_counselor_id.is_not(None),
            ConsultationRequest.preferred_start_at.is_not(None),
            ConsultationRequest.status.in_(("new", "in_review", "needs_info", "accepted", "assignment_pending")),
            (ConsultationRequest.applicant_id == a.id) | (ConsultationRequest.mobile == a.mobile),
        )
        .order_by(ConsultationRequest.preferred_start_at.desc()).limit(1)
    )
    if cr is None:
        return {"ok": True, "conversation_id": None, "window": None, "counselor_name": None,
                "appointment_status": None, "pending": None}
    if cr.chat_conversation_id is None:
        # ساخت lazy گفتگو برای رزروهای پرداخت‌شدهٔ پیش از فاز ۱۲۴b
        ensure_chat_for_request(db, cr)
        db.commit()
        db.refresh(cr)
    counselor = db.get(Counselor, cr.preferred_counselor_id)
    start, end = request_window(db, cr)
    return {
        "ok": True,
        "conversation_id": str(cr.chat_conversation_id) if cr.chat_conversation_id else None,
        "window": window_for_conversation(db, cr.chat_conversation_id) if cr.chat_conversation_id else {
            "appointment_id": None, "start_at": start.isoformat(), "end_at": end.isoformat(),
            "duration_minutes": int((end - start).total_seconds() // 60),
            "appointment_status": None, "source": "request",
        },
        "counselor_name": f"{counselor.first_name} {counselor.last_name}".strip() if counselor else None,
        "appointment_status": None,
        "request_status": cr.status,
        "pending": cr.chat_conversation_id is None,
    }


@router.get("/recommendations")
def my_recommendations(db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    """فقط توصیه‌های صریحاً منتشرشده (بند ۹.۳)."""
    a = _require_linked(db, actor)
    case_ids = db.scalars(select(Case.id).where(Case.applicant_id == a.id)).all()
    if not case_ids:
        return {"items": []}
    rows = db.execute(
        select(Recommendation, Case)
        .join(Case, Recommendation.case_id == Case.id)
        .where(Recommendation.case_id.in_(case_ids), Recommendation.is_published.is_(True))
        .order_by(Recommendation.published_at.desc())
        .limit(30)
    ).all()
    items = [{
        "id": str(r.id),
        "case_number": c.case_number,
        "content": r.content,
        "published_at": r.published_at.isoformat() if r.published_at else None,
    } for r, c in rows]
    return {"items": items}


# ---------------------------------------------------------------------------
# فاز ۸۷ — آزمون‌های سازمانی من: کاربرِ متقاضی (عضو برنامه‌های سازمانش)
# فهرست آزمون‌های تعیین‌شدهٔ برنامه‌های فعال سازمان خودش را می‌بیند، وضعیت
# انجام هرکدام (نمره/تفسیر آخرین تلاش) و می‌تواند مستقیم آزمون را بگیرد.
# ---------------------------------------------------------------------------
@router.get("/org-exams")
def my_org_exams(db: Session = Depends(get_db), actor=Depends(get_current_user)) -> dict:
    from app.models.org_program import OrgProgram, OrgProgramMember, OrgProgramTest
    from app.models.psych_test import PsychAttempt, PsychTest

    org_id = actor.organization_id
    if org_id is None:
        return {"items": []}

    member_rows = db.scalars(
        select(OrgProgramMember).where(OrgProgramMember.user_id == actor.id)
    ).all()
    member_program_ids = {m.program_id for m in member_rows}

    programs = db.scalars(
        select(OrgProgram).where(
            OrgProgram.organization_id == org_id,
            OrgProgram.status == "active",
        ).order_by(OrgProgram.created_at.desc())
    ).all()
    # کاربرِ عضو همهٔ برنامه‌های فعال سازمانش را می‌بیند؛ اگر عضویت صریح ندارد،
    # برنامه به‌عنوان «در انتظار عضویت» نمایش داده نمی‌شود (فقط عضوها).
    items: list[dict] = []
    for p in programs:
        if p.id not in member_program_ids:
            continue
        tests = db.execute(
            select(OrgProgramTest, PsychTest)
            .join(PsychTest, OrgProgramTest.test_id == PsychTest.id)
            .where(OrgProgramTest.program_id == p.id)
            .order_by(OrgProgramTest.sort_order)
        ).all()
        test_items = []
        for pt, t in tests:
            last = db.scalar(
                select(PsychAttempt)
                .where(PsychAttempt.user_id == actor.id, PsychAttempt.test_id == t.id)
                .order_by(PsychAttempt.created_at.desc())
            )
            test_items.append({
                "test_id": str(t.id),
                "test_slug": t.slug,
                "title": pt.display_title or t.title,
                "is_required": pt.is_required,
                "done": last is not None,
                "score": int(last.score or 0) if last else None,
                "interpretation_label": last.interpretation_label if last else None,
                "completed_at": last.created_at.isoformat() if last else None,
            })
        items.append({
            "id": str(p.id),
            "title": p.title,
            "due_date": p.due_date.isoformat() if p.due_date else None,
            "tests": test_items,
        })
    return {"items": items}


@router.get("/task-assignments")
def my_task_assignments(
    db: Session = Depends(get_db),
    actor=Depends(get_current_user),
) -> dict:
    """فاز ۱۱۵ — کارتابل من: آزمون‌ها و پرسشنامه‌هایی که برای من تخصیص داده شده؛
    وضعیت تکمیل پویا از اجرای آزمون/پاسخ پرسشنامه محاسبه می‌شود (فردی و سازمانی)."""
    a = _require_linked(db, actor)
    case_ids = db.scalars(select(Case.id).where(Case.applicant_id == a.id)).all()
    if not case_ids:
        return {"items": []}
    rows = db.scalars(
        select(CaseTaskAssignment).where(CaseTaskAssignment.case_id.in_(case_ids))
        .order_by(CaseTaskAssignment.created_at.desc()).limit(50)
    ).all()
    case_numbers = dict(db.execute(
        select(Case.id, Case.case_number).where(Case.id.in_(case_ids))
    ).all() or [])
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
            if t.test_id:
                done = db.scalar(
                    select(func.count()).select_from(PsychAttempt).where(
                        PsychAttempt.test_id == t.test_id, PsychAttempt.user_id == actor.id
                    )
                ) or 0
            status = "completed" if done else "pending"
        else:
            tpl = db.get(FormTemplate, t.template_id) if t.template_id else None
            title = tpl.title if tpl else "—"
            path = f"/panel/form-fill/{t.template_id}" if t.template_id else None
            done = 0
            if t.template_id:
                done = db.scalar(
                    select(func.count()).select_from(FormResponse).where(
                        FormResponse.template_id == t.template_id, FormResponse.respondent_id == actor.id
                    )
                ) or 0
            status = "completed" if done else "pending"
        items.append({
            "id": str(t.id),
            "kind": t.kind,
            "title": title,
            "status": status,
            "path": path,
            "case_number": case_numbers.get(t.case_id) if isinstance(case_numbers, dict) else None,
            "created_at": t.created_at.isoformat() if t.created_at else None,
        })

    # فاز ۱۲۴ — تخصیص آزمون در اتاق مشاوره (فاز ۱۱۱، جدول case_test_assignments)
    # پیش‌تر فقط در کارتابل پذیرش/مشاور دیده می‌شد؛ اکنون در کارتابل متقاضی هم
    # نمایش داده می‌شود (درخواست کارفرما: «انتخاب آزمون بعد از انتخاب مشاوره
    # برای متقاضی در کارتابل متقاضی قابل رویت باشد»).
    seen_test_ids = {i["title"] for i in items}
    org_rows = db.scalars(
        select(CaseTestAssignment).where(
            CaseTestAssignment.case_id.in_(case_ids),
            CaseTestAssignment.status != "cancelled",
        ).order_by(CaseTestAssignment.assigned_at.desc()).limit(50)
    ).all()
    for t in org_rows:
        test = db.get(PsychTest, t.test_id) if t.test_id else None
        if test is None or test.title in seen_test_ids:
            continue  # تکراری با تخصیص قبلی — دوبار فهرست نمی‌شود
        seen_test_ids.add(test.title)
        done = t.attempt_id is not None or (
            db.scalar(
                select(func.count()).select_from(PsychAttempt).where(
                    PsychAttempt.test_id == t.test_id, PsychAttempt.user_id == actor.id
                )
            ) or 0
        ) > 0
        items.append({
            "id": str(t.id),
            "kind": "psych_test",
            "title": test.title,
            "status": "completed" if done else "pending",
            # آزمون در اتاق کلینیک (in_clinic) مسیر اجرای آنلاین ندارد
            "path": f"/panel/psych-tests/{test.slug}/run" if t.execution_mode == "online_link" else None,
            "case_number": case_numbers.get(t.case_id) if isinstance(case_numbers, dict) else None,
            "created_at": t.assigned_at.isoformat() if t.assigned_at else None,
        })
    return {"items": items}
