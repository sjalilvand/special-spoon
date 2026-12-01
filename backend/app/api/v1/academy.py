"""فاز ۸۶ — آکادمی رز: ویترین عمومی دوره‌ها + سبد خرید + درگاه بانکی + پخش ویدیو.

قواعد کلیدی (سند فاز ۸۶):
- «ویدیوی جلسه هرگز در خروجی عمومی نمی‌رود» — فقط از endpoint
  ``GET /academy/videos/{session_id}`` و فقط برای واجد شرط:
  جلسهٔ رایگان (is_free) یا ثبت‌نام فعال/تکمیل‌شده با احتساب
  انتشار پلکانی (release_after_days روز پس از فعال‌سازی ثبت‌نام).
- «قیمت لحظه خرید snapshot می‌شود» (B07) — ردیف‌های
  ``academy_order_items`` قیمت هر دوره را در لحظه checkout قفل می‌کنند.
- «سبد = یک سفارش، یک پرداخت» — چند دورهٔ پولی در یک سفارش kind='course'
  جمع می‌شوند و پس از verify موفق، همهٔ ثبت‌نام‌های pending همان سفارش
  فعال می‌شوند (اثر جانبی B10؛ بدون فاکتور مضاعف).
- دورهٔ رایگان (price=0) در همان checkout بلافاصله فعال می‌شود.
- ورود کاربر سایت با OTP پیامکی (purpose='academy')؛ حساب خودکار
  username=موبایل (همان الگوی رزرو عمومی فاز ۶۹)؛ توکن دسترسی ۳۰ روز.
- درگاه: همان معماری پلاگین‌پذیر D02 (شبیه‌ساز پیش‌فرض، زرین‌پال در تولید).
"""

import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from html import escape

from typing import Literal
from zoneinfo import ZoneInfo
from zipfile import BadZipFile
from urllib.parse import quote, urlencode
from pathlib import Path
from xml.etree.ElementTree import ParseError

from openpyxl.utils.exceptions import InvalidFileException

import jwt
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from pydantic import BaseModel, Field, HttpUrl, TypeAdapter, ValidationError
from sqlalchemy import func, or_, select, tuple_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from botocore.exceptions import BotoCoreError, ClientError

from app.api.v1 import learning as learning_api
from app.api.deps import get_current_user, get_db
from app.core.config import get_settings
from app.core.dates import format_jalali
from app.core.security import create_access_token, is_https_request
from app.models.learning import (
    AcademyCertificateTemplate,
    AcademyOrderItem,
    AcademyWatchProgress,
    Certificate,
    Content,
    Course,
    CourseEnrollment,
    CourseMaterial,
    CourseSession,
    EnrollmentStatus,
    Exam,
    ExamAttempt,
    ExamQuestion,
    PublishStatus,
)
from app.models.payment import Order, OrderStatus, Payment
from app.models.topics import Topic
from app.models.user import User, UserStatus
from app.services import academy_materials as media
from app.services import av_scan, file_storage, object_storage
from app.models.audit import AuditEvent
from app.services import learning as learn
from app.services.exam_workbook import read_questions
from app.services import certificate_pdf
from PIL import Image
from pypdf.errors import PdfReadError
from app.services import otp as otp_service
from app.services import payments as pay

router = APIRouter(prefix="/academy", tags=["academy"])
admin_router = APIRouter(prefix="/academy-admin", tags=["academy-admin"])

ACADEMY_OTP_PURPOSE = "academy"
SITE_TOKEN_MINUTES = 60 * 24 * 30  # نشست سایت: ۳۰ روز

# محدودسازی نرخ درخواست کد OTP از هر IP (همان الگوی رزرو عمومی)
_academy_otp_ip: dict[str, list[float]] = {}
_OTP_RATE = 10
_OTP_WINDOW = 3600.0


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _otp_rate_ok(ip: str) -> bool:
    now = time.monotonic()
    lst = [t for t in _academy_otp_ip.get(ip, []) if now - t < _OTP_WINDOW]
    if len(lst) >= _OTP_RATE:
        _academy_otp_ip[ip] = lst
        return False
    lst.append(now)
    _academy_otp_ip[ip] = lst
    return True


def _now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------- serializers
def _episode_meta(s: CourseSession, *, has_materials: bool) -> dict:
    """متادیتای جلسه برای خروجی عمومی — video_url هرگز برنمی‌گردد."""
    return {
        "id": str(s.id),
        "title": s.title,
        "description": s.description,
        "duration_minutes": s.duration_minutes,
        "sort_order": s.sort_order,
        "is_free": bool(s.is_free),
        "is_required": s.is_required,
        "sequential": s.sequential,
        "has_page": bool(s.body_html),
        "release_after_days": int(s.release_after_days or 0),
        "has_video": bool(s.video_url),
        "has_materials": has_materials,
        "session_date": s.session_date.isoformat() if s.session_date else None,
    }


def _material_session_ids(db: Session, sessions: list[CourseSession]) -> set[uuid.UUID]:
    if not sessions:
        return set()
    return set(db.scalars(
        select(CourseMaterial.session_id).where(CourseMaterial.session_id.in_([session.id for session in sessions]),
               CourseMaterial.status == "published", CourseMaterial.scan_status == "clean")
        .distinct()
    ))


def _course_public_out(db: Session, c: Course, *, detail: bool = False) -> dict:
    topic = db.get(Topic, c.topic_id) if c.topic_id else None
    sessions = db.scalars(
        select(CourseSession)
        .where(CourseSession.course_id == c.id, CourseSession.published.is_(True))
        .order_by(CourseSession.sort_order, CourseSession.created_at, CourseSession.id)
    ).all()
    free_count = sum(1 for s in sessions if s.is_free)
    total_minutes = sum(s.duration_minutes or 0 for s in sessions)
    out = {
        "id": str(c.id),
        "slug": c.slug,
        "title": c.title,
        "summary": c.summary,
        "topic_name": topic.name if topic else None,
        "topic_slug": topic.slug if topic else None,
        "price_amount": int(c.price_amount),
        "currency": c.currency,
        "is_free": int(c.price_amount) == 0,
        "cover_image_url": c.cover_image_url,
        "episodes_count": len(sessions),
        "free_episodes_count": free_count,
        "total_minutes": total_minutes,
    }
    if detail:
        out["description"] = c.description
        out["trailer_url"] = c.trailer_url
        with_materials = _material_session_ids(db, sessions)
        out["episodes"] = [_episode_meta(s, has_materials=s.id in with_materials) for s in sessions]
        out["starts_at"] = c.starts_at.isoformat() if c.starts_at else None
    return out


def _public_courses_query(db: Session):
    """دوره‌های منتشرشدهٔ عمومی؛ دورهٔ زیر دستهٔ غیرفعال عمومی نیست (B33)."""
    return (
        select(Course)
        .outerjoin(Topic, Topic.id == Course.topic_id)
        .where(
            Course.status == PublishStatus.PUBLISHED,
            (Course.topic_id.is_(None)) | (Topic.is_active.is_(True)),
        )
    )


# ---------------------------------------------------------------- ویترین عمومی
@router.get("/courses")
def academy_courses(
    topic: str | None = Query(default=None, max_length=120),
    search: str | None = Query(default=None, max_length=120),
    course_ids: list[uuid.UUID] | None = Query(default=None, max_length=100),
    limit: int = Query(default=100, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> dict:
    q = _public_courses_query(db)
    if topic:
        q = q.where(Topic.slug == topic)
    if search and search.strip():
        term = search.strip()
        q = q.where(or_(Course.title.contains(term, autoescape=True), Course.summary.contains(term, autoescape=True)))
    if course_ids is not None:
        q = q.where(Course.id.in_(course_ids))
    items = db.scalars(q.order_by(Course.created_at.desc(), Course.id).offset(offset).limit(limit + 1)).all()
    return {
        "items": [_course_public_out(db, course) for course in items[:limit]],
        "has_more": len(items) > limit,
    }


@router.get("/topics")
def academy_topics(db: Session = Depends(get_db)) -> dict:
    rows = db.execute(
        select(Topic.slug, Topic.name).join(Course, Course.topic_id == Topic.id)
        .where(Topic.is_active.is_(True), Course.status == PublishStatus.PUBLISHED)
        .distinct().order_by(Topic.name)
    ).all()
    return {"items": [{"slug": slug, "name": name} for slug, name in rows]}


@router.get("/courses/{slug}")
def academy_course_detail(slug: str, db: Session = Depends(get_db)) -> dict:
    c = db.scalars(_public_courses_query(db).where(Course.slug == slug)).first()
    if c is None:
        raise HTTPException(status_code=404, detail="دوره یافت نشد یا منتشر نشده است")
    return _course_public_out(db, c, detail=True)


# ---------------------------------------------------------------- ورود با OTP
class AcademyOtpRequest(BaseModel):
    mobile: str = Field(min_length=10, max_length=20)


class AcademyOtpVerify(BaseModel):
    mobile: str = Field(min_length=10, max_length=20)
    code: str = Field(min_length=4, max_length=8)
    full_name: str | None = Field(default=None, max_length=200)


@router.post("/auth/request-code")
def academy_request_code(payload: AcademyOtpRequest, request: Request, db: Session = Depends(get_db)) -> dict:
    ip = _client_ip(request)
    if not _otp_rate_ok(ip):
        raise HTTPException(status_code=429, detail="تعداد درخواست کد زیاد است؛ کمی بعد تلاش کنید")
    mobile = otp_service.normalize_mobile(payload.mobile)
    if not otp_service.is_valid_mobile(mobile):
        raise HTTPException(status_code=422, detail="شماره موبایل معتبر نیست (نمونه: 09121234567)")
    res = otp_service.request_otp(db, mobile, ACADEMY_OTP_PURPOSE, ip=ip)
    if res.get("rate_limited"):
        raise HTTPException(status_code=429, detail="تعداد درخواست کد زیاد است؛ کمی بعد دوباره تلاش کنید")
    out: dict = {"status": "sent", "expires_in": otp_service.settings.otp_code_ttl_seconds}
    if res.get("dev_code") is not None:
        out["dev_code"] = res["dev_code"]
        out["dev_notice"] = res.get("dev_notice") or "حالت توسعه: کد به‌جای پیامک در پاسخ نمایش داده می‌شود"
    return out


def _get_or_create_academy_user(db: Session, mobile: str, full_name: str | None) -> User:
    u = db.scalars(select(User).where(User.username == mobile)).first()
    if u is not None:
        if full_name and not (u.display_name or "").strip():
            u.display_name = full_name.strip()[:200]
            db.commit()
            db.refresh(u)
        return u
    u = User(
        username=mobile,
        display_name=(full_name or mobile).strip()[:200] or mobile,
        mobile=mobile,
        password_hash=None,
        status=UserStatus.ACTIVE,
    )
    db.add(u)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        u = db.scalars(select(User).where(User.username == mobile)).first()
        if u is None:
            raise HTTPException(status_code=500, detail="ساخت حساب کاربری ناموفق بود")
        db.refresh(u)
    return u


@router.post("/auth/verify")
def academy_verify_code(payload: AcademyOtpVerify, request: Request, db: Session = Depends(get_db)) -> dict:
    mobile = otp_service.normalize_mobile(payload.mobile)
    if not otp_service.is_valid_mobile(mobile):
        raise HTTPException(status_code=422, detail="شماره موبایل معتبر نیست")
    res = otp_service.verify_otp(db, mobile, ACADEMY_OTP_PURPOSE, payload.code, ip=_client_ip(request))
    if res.get("reason") == "locked":
        raise HTTPException(status_code=429, detail="تلاش‌های ناموفق زیاد است؛ کد جدید درخواست کنید")
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail="کد وارد شده نادرست یا منقضی است")
    user = _get_or_create_academy_user(db, mobile, payload.full_name)
    if user.status != UserStatus.ACTIVE:
        raise HTTPException(status_code=403, detail="حساب غیرفعال است")
    token = create_access_token(
        user_id=str(user.id), auth_version=user.auth_version, expires_minutes=SITE_TOKEN_MINUTES
    )
    return {
        "access_token": token,
        "user": {"id": str(user.id), "display_name": user.display_name, "mobile": user.mobile},
    }


# ---------------------------------------------------------------- دوره‌های من
def _my_enrollment(db: Session, course_id, user_id) -> CourseEnrollment | None:
    return db.scalars(
        select(CourseEnrollment).where(
            CourseEnrollment.course_id == course_id, CourseEnrollment.user_id == user_id
        )
    ).first()


def _my_courses_out(db: Session, user: User) -> list[dict]:
    rows = db.execute(
        select(CourseEnrollment, Course)
        .join(Course, Course.id == CourseEnrollment.course_id)
        .where(CourseEnrollment.user_id == user.id)
        .order_by(CourseEnrollment.created_at.desc())
    ).all()
    items = []
    for enr, c in rows:
        order = db.get(Order, enr.order_id) if enr.order_id else None
        sessions = db.scalars(
            select(CourseSession).where(CourseSession.course_id == c.id, CourseSession.published.is_(True))
        ).all()
        watched = db.scalar(
            select(func.count()).select_from(AcademyWatchProgress).where(
                AcademyWatchProgress.user_id == user.id,
                AcademyWatchProgress.course_id == c.id,
                AcademyWatchProgress.watched.is_(True),
            )
        ) or 0
        items.append(
            {
                "enrollment_id": str(enr.id),
                "status": enr.status,
                "activated_at": enr.activated_at.isoformat() if enr.activated_at else None,
                "course": {
                    "id": str(c.id),
                    "slug": c.slug,
                    "title": c.title,
                    "summary": c.summary,
                    "cover_image_url": c.cover_image_url,
                    "price_amount": int(c.price_amount),
                    "is_free": int(c.price_amount) == 0,
                    "episodes_count": len(sessions),
                },
                "watched_count": int(watched),
                "order": (
                    {
                        "id": str(order.id),
                        "order_number": order.order_number,
                        "status": order.status,
                        "payable_amount": int(order.payable_amount),
                    }
                    if order
                    else None
                ),
            }
        )
    return items


@router.get("/me")
def academy_me(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return {
        "user": {"id": str(user.id), "display_name": user.display_name, "mobile": user.mobile},
        "courses": _my_courses_out(db, user),
    }


@router.get("/me/courses/{course_id}")
def academy_my_course(
    course_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    c = db.scalar(_public_courses_query(db).where(Course.id == course_id))
    if c is None:
        raise HTTPException(status_code=404, detail="دوره یافت نشد")
    enr = _my_enrollment(db, c.id, user.id)
    if enr is None:
        raise HTTPException(status_code=403, detail="در این دوره ثبت‌نام نکرده‌اید")
    sessions = db.scalars(
        select(CourseSession)
        .where(CourseSession.course_id == c.id, CourseSession.published.is_(True))
        .order_by(CourseSession.sort_order, CourseSession.created_at, CourseSession.id)
    ).all()
    progress = {row.session_id: row for row in db.scalars(select(AcademyWatchProgress).where(
        AcademyWatchProgress.user_id == user.id, AcademyWatchProgress.course_id == c.id,
    ))}
    base = _course_public_out(db, c, detail=False)
    base["description"] = c.description
    base["trailer_url"] = c.trailer_url
    base["enrollment_status"] = enr.status
    base["activated_at"] = enr.activated_at.isoformat() if enr.activated_at else None
    with_materials = _material_session_ids(db, sessions)
    summaries: dict[uuid.UUID, list[CourseMaterial]] = {}
    for item in db.scalars(select(CourseMaterial).where(
        CourseMaterial.course_id == c.id, CourseMaterial.status == "published", CourseMaterial.scan_status == "clean",
    ).order_by(CourseMaterial.sort_order, CourseMaterial.id)):
        summaries.setdefault(item.session_id, []).append(item)
    episodes = []
    incomplete_required = False
    for s in sessions:
        meta = _episode_meta(s, has_materials=s.id in with_materials)
        row = progress.get(s.id)
        meta["watched"] = bool(row and row.watched)
        meta["percent"] = row.percent if row else 0
        meta["seconds"] = row.seconds if row else 0
        status = _episode_access(enr, s)
        meta["access"] = "prerequisite" if s.sequential and incomplete_required and status in ("ready", "free") else status
        enrolled = enr.status in (EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED)
        released = not s.release_after_days or bool(
            enr.activated_at and _now() >= enr.activated_at + timedelta(days=s.release_after_days)
        )
        meta["materials"] = [
            {"id": str(item.id), "title": item.title, "material_type": item.material_type,
             "is_preview": item.is_preview, "is_downloadable": _can_download(item, False, enrolled),
             "availability": ("coming_soon" if item.managed and not released else meta["access"])}
            for item in summaries.get(s.id, [])
            if (enrolled or (s.is_free and (item.is_preview or not item.managed)))
            and (_can_view(item) or _can_download(item, False, enrolled))
        ]
        incomplete_required |= s.is_required and not meta["watched"]
        episodes.append(meta)
    base["episodes"] = episodes
    return base


# ---------------------------------------------------------------- سبد خرید
class CheckoutCreate(BaseModel):
    course_ids: list[uuid.UUID] = Field(min_length=1, max_length=20)


def _capacity_taken(db: Session, course_id) -> int:
    return int(
        db.scalar(
            select(func.count()).select_from(CourseEnrollment).where(
                CourseEnrollment.course_id == course_id,
                CourseEnrollment.status.in_(
                    (EnrollmentStatus.PENDING, EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED)
                ),
            )
        )
        or 0
    )


@router.post("/checkout")
def academy_checkout(
    payload: CheckoutCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    ids = list(dict.fromkeys(payload.course_ids))
    courses = {
        course.id: course for course in db.scalars(
            _public_courses_query(db).where(Course.id.in_(ids))
            .order_by(Course.id).with_for_update(of=Course)
        )
    }
    if len(courses) != len(ids):
        raise HTTPException(status_code=404, detail="یکی از دوره‌ها یافت نشد یا منتشر نشده است")
    paid_courses: list[tuple[Course, CourseEnrollment]] = []
    free_enrolled: list[dict] = []
    for cid in ids:
        c = courses[cid]
        enr = _my_enrollment(db, c.id, user.id)
        if enr is not None and enr.status in (EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED):
            raise HTTPException(status_code=409, detail=f"قبلاً در «{c.title}» ثبت‌نام کرده‌اید")
        if enr is not None and enr.status == EnrollmentStatus.PENDING:
            raise HTTPException(
                status_code=409,
                detail=f"ثبت‌نام «{c.title}» در انتظار پرداخت است؛ از «دوره‌های من» پرداخت را کامل کنید",
            )
        if c.capacity is not None and _capacity_taken(db, c.id) >= c.capacity:
            raise HTTPException(status_code=409, detail=f"ظرفیت دوره «{c.title}» تکمیل است")
        enrollment = enr or CourseEnrollment(course_id=c.id, user_id=user.id)
        enrollment.activated_at = None
        enrollment.order_id = None
        if int(c.price_amount) == 0:
            db.add(enrollment)
            enrollment.status = EnrollmentStatus.ACTIVE
            enrollment.activated_at = _now()
            free_enrolled.append({"course_id": str(c.id), "title": c.title, "status": EnrollmentStatus.ACTIVE})
        else:
            paid_courses.append((c, enrollment))

    order_dict = None
    if paid_courses:
        total = sum(int(c.price_amount) for c, _ in paid_courses)
        title = (
            f"ثبت‌نام دوره «{paid_courses[0][0].title}»"
            if len(paid_courses) == 1
            else f"خرید آکادمی رز دکتر ({len(paid_courses)} دوره)"
        )
        order = Order(
            order_number=pay.generate_order_number(db),
            owner_user_id=user.id,
            title=title[:300],
            amount=total,
            currency="IRR",
            payable_amount=total,
            status=OrderStatus.PENDING,
            kind="course",
        )
        db.add(order)
        db.flush()
        for c, enrollment in paid_courses:
            db.add(
                AcademyOrderItem(
                    order_id=order.id, course_id=c.id,
                    title=c.title[:300], price_amount=int(c.price_amount), currency="IRR",
                )
            )
            enrollment.status = EnrollmentStatus.PENDING
            enrollment.order_id = order.id
            db.add(enrollment)
        order_dict = {
            "id": str(order.id),
            "order_number": order.order_number,
            "amount": total,
            "payable_amount": total,
            "status": OrderStatus.PENDING,
            "courses": [{"id": str(c.id), "title": c.title, "price": int(c.price_amount)} for c, _ in paid_courses],
        }
    db.commit()
    return {"order": order_dict, "enrolled_free": free_enrolled}


@router.post("/orders/{order_id}/pay")
def academy_pay_order(
    order_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    order = db.get(Order, order_id, with_for_update=True)
    if order is None or order.owner_user_id != user.id:
        raise HTTPException(status_code=404, detail="سفارش یافت نشد")
    if order.kind != "course":
        raise HTTPException(status_code=422, detail="این سفارش از نوع خرید دوره نیست")
    if order.status not in (OrderStatus.PENDING, OrderStatus.FAILED):
        raise HTTPException(status_code=409, detail="سفارش در وضعیت قابل پرداخت نیست")
    settings = get_settings()
    if settings.environment == "production" and (
        settings.payment_gateway != "zarinpal" or settings.zarinpal_sandbox or not settings.zarinpal_merchant_id
    ):
        raise HTTPException(status_code=503, detail="درگاه واقعی آکادمی پیکربندی نشده است")
    existing = db.scalars(select(Payment).where(
        Payment.order_id == order.id, Payment.status == pay.INITIATED, Payment.gateway == settings.payment_gateway,
    ).order_by(Payment.created_at.desc())).first()
    if existing is not None:
        redirect = (
            pay.sandbox_pay_url(existing.authority) if existing.gateway == "sandbox"
            else pay.zarinpal_start_pay_url(existing.authority, settings.zarinpal_sandbox)
        )
        init = pay.InitiationResult(payment=existing, redirect_url=redirect)
    else:
        order.status = OrderStatus.PENDING
        try:
            init = pay.initiate_payment(db, order)
        except pay.GatewayError as exc:
            db.rollback()
            raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {
        "redirect_url": init.redirect_url,
        "authority": init.payment.authority,
        "gateway": init.payment.gateway,
        "order_number": order.order_number,
        "amount": int(order.payable_amount),
        "currency": order.currency,
    }


@router.get("/orders/{order_id}")
def academy_order_status(
    order_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    order = db.get(Order, order_id)
    if order is None or order.owner_user_id != user.id:
        raise HTTPException(status_code=404, detail="سفارش یافت نشد")
    items = db.scalars(
        select(AcademyOrderItem).where(AcademyOrderItem.order_id == order.id)
    ).all()
    payment = db.scalars(
        select(Payment).where(Payment.order_id == order.id).order_by(Payment.created_at.desc())
    ).first()
    return {
        "id": str(order.id),
        "order_number": order.order_number,
        "status": order.status,
        "kind": order.kind,
        "amount": int(order.amount),
        "payable_amount": int(order.payable_amount),
        "currency": order.currency,
        "items": [
            {"course_id": str(i.course_id), "title": i.title, "price_amount": int(i.price_amount)}
            for i in items
        ],
        "payment": (
            {
                "gateway": payment.gateway,
                "status": payment.status,
                "fail_reason": payment.fail_reason,
                "paid_at": payment.paid_at.isoformat() if payment.paid_at else None,
            }
            if payment
            else None
        ),
    }


# ---------------------------------------------------------------- ویدیو و دسترسی
def _episode_access(enr: CourseEnrollment | None, s: CourseSession) -> str:
    """وضعیت دسترسی جلسه برای نمایش UI: free | locked | coming_soon | ready."""
    if s.is_free:
        return "free"
    if enr is None or enr.status not in (EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED):
        return "locked"
    days = int(s.release_after_days or 0)
    if days <= 0:
        return "ready"
    if enr.activated_at is None:
        return "coming_soon"
    unlock_at = enr.activated_at + timedelta(days=days)
    return "ready" if _now() >= unlock_at else "coming_soon"


def _require_unlocked(db: Session, session: CourseSession, user: User) -> None:
    if not session.sequential:
        return
    completed = select(AcademyWatchProgress.session_id).where(
        AcademyWatchProgress.user_id == user.id, AcademyWatchProgress.watched.is_(True),
    )
    earlier = db.scalar(select(CourseSession.id).where(
        CourseSession.course_id == session.course_id, CourseSession.is_required.is_(True), CourseSession.published.is_(True),
        tuple_(CourseSession.sort_order, CourseSession.created_at, CourseSession.id)
        < tuple_(session.sort_order, session.created_at, session.id),
        CourseSession.id.not_in(completed),
    ).limit(1))
    if earlier:
        raise HTTPException(403, detail="ابتدا جلسه‌های اجباری قبلی را تکمیل کنید")


@router.get("/sessions/{session_id}/page")
def session_page(
    session_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    session, _, enrolled = _material_session(db, session_id, user)
    if not session.body_html:
        raise HTTPException(404, detail="صفحه آموزشی وجود ندارد")
    return {"title": session.title, "body_html": session.body_html, "can_track": enrolled}


@router.get("/videos/{session_id}")
def academy_video_access(
    session_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    s = db.get(CourseSession, session_id)
    if s is None or not s.published:
        raise HTTPException(status_code=404, detail="جلسه یافت نشد")
    course = db.scalar(_public_courses_query(db).where(Course.id == s.course_id))
    if course is None:
        raise HTTPException(status_code=404, detail="دوره منتشر نشده است")
    if not s.video_url:
        raise HTTPException(status_code=404, detail="ویدیویی برای این جلسه ثبت نشده است")
    enr = _my_enrollment(db, s.course_id, user.id)
    access = _episode_access(enr, s)
    if access == "locked":
        raise HTTPException(status_code=403, detail="این جلسه پس از خرید دوره باز می‌شود")
    if access == "coming_soon":
        raise HTTPException(status_code=403, detail="این جلسه هنوز آزاد نشده است (انتشار پلکانی)")
    _require_unlocked(db, s, user)
    url = s.video_url
    kind = "mp4" if url.lower().split("?")[0].endswith((".mp4", ".webm", ".m3u8")) else "embed"
    return {"kind": kind, "url": url, "session_id": str(s.id), "title": s.title}


class WatchUpdate(BaseModel):
    watched: bool | None = None
    percent: int | None = Field(default=None, ge=0, le=100)
    seconds: int = Field(default=0, ge=0, le=30)


@router.post("/videos/{session_id}/watched")
def academy_mark_watched(
    session_id: uuid.UUID,
    payload: WatchUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    s = db.get(CourseSession, session_id)
    if s is None or not s.published:
        raise HTTPException(status_code=404, detail="جلسه یافت نشد")
    enr = db.scalar(select(CourseEnrollment).where(
        CourseEnrollment.course_id == s.course_id, CourseEnrollment.user_id == user.id,
    ).with_for_update())
    if enr is None or enr.status not in (EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED):
        raise HTTPException(status_code=403, detail="در این دوره ثبت‌نام فعال ندارید")
    if db.scalar(_public_courses_query(db).where(Course.id == s.course_id)) is None:
        raise HTTPException(status_code=404, detail="دوره یافت نشد")
    if _episode_access(enr, s) not in ("ready", "free"):
        raise HTTPException(status_code=403, detail="این جلسه هنوز آزاد نشده است")
    _require_unlocked(db, s, user)
    row = db.scalars(
        select(AcademyWatchProgress).where(
            AcademyWatchProgress.user_id == user.id, AcademyWatchProgress.session_id == s.id
        )
    ).first()
    if row is None:
        row = AcademyWatchProgress(user_id=user.id, course_id=s.course_id, session_id=s.id, watched=False, percent=0, seconds=0)
        db.add(row)
    now = _now()
    if payload.percent is not None:
        row.percent = max(row.percent, payload.percent)
        elapsed = int((now - row.last_heartbeat_at).total_seconds()) if row.last_heartbeat_at else 0
        row.seconds += min(payload.seconds, max(0, elapsed))
        row.last_heartbeat_at = now
        if payload.percent >= 100:
            row.watched = True
    if payload.watched is not None or payload.percent is None:
        row.watched = payload.watched is not False
        row.percent = 100 if row.watched else 0
    row.updated_at = now
    db.commit()
    return {"session_id": str(s.id), "watched": row.watched, "percent": row.percent, "seconds": row.seconds}


# ---------------------------------------------------------------- private session materials
def _course_staff(course: Course, user: User) -> bool:
    return course.instructor_id == user.id or bool(
        {"SYSTEM_ADMIN", "ORG_MANAGER"}.intersection(role.code for role in user.roles)
    )


def _material_session(db: Session, session_id: uuid.UUID, user: User, *, staff_only: bool = False):
    session = db.get(CourseSession, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="جلسه یافت نشد")
    course = db.get(Course, session.course_id)
    staff = _course_staff(course, user)
    if staff:
        return session, True, True
    if staff_only:
        raise HTTPException(status_code=403, detail="مدرس این دوره یا مدیر می‌تواند فایل بارگذاری کند")
    if not session.published:
        raise HTTPException(404, detail="جلسه منتشر نشده است")
    if db.scalar(_public_courses_query(db).where(Course.id == course.id)) is None:
        raise HTTPException(status_code=404, detail="دوره منتشر نشده است")
    enrollment = _my_enrollment(db, course.id, user.id)
    if _episode_access(enrollment, session) not in ("ready", "free"):
        raise HTTPException(status_code=403, detail="این جلسه هنوز برای شما باز نشده است")
    enrolled = enrollment is not None and enrollment.status in (EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED)
    _require_unlocked(db, session, user)
    return session, False, enrolled


def _can_download(material: CourseMaterial, staff: bool, enrolled: bool) -> bool:
    return material.source_type == "uploaded" and (
        staff or material.download_access == "viewers" or (enrolled and material.download_access == "enrolled")
    )


def _can_view(material: CourseMaterial) -> bool:
    return material.source_type == "external_link" or material.media_type.startswith(("audio/", "video/", "image/")) or (
        material.managed and material.media_type == "application/pdf"
    )


def _material_out(material: CourseMaterial, *, staff: bool, enrolled: bool) -> dict:
    return {
        "id": str(material.id), "title": material.title, "description": material.description,
        "filename": material.filename, "media_type": material.media_type,
        "material_type": material.material_type, "source_type": material.source_type,
        "is_preview": material.is_preview, "can_download": _can_download(material, staff, enrolled),
        "is_downloadable": _can_download(material, staff, enrolled),
        "can_view": _can_view(material),
        "download_access": material.download_access if staff else None,
    }


def _admin_material_out(material: CourseMaterial) -> dict:
    return {
        **_material_out(material, staff=True, enrolled=True),
        "external_url": material.external_url, "scan_status": material.scan_status,
        "status": material.status, "sort_order": material.sort_order, "size_bytes": material.size_bytes,
        "is_downloadable": material.download_access != "staff", "managed": material.managed,
    }


def _material_audit(db: Session, material: CourseMaterial, user: User, action: str) -> None:
    db.add(AuditEvent(action=f"academy.material.{action}", actor_user_id=user.id,
                      entity_type="course_material", entity_id=str(material.id), result="success",
                      detail={"status": material.status, "scan_status": material.scan_status}))


def _listed_materials(db: Session, session_id: uuid.UUID):
    return select(CourseMaterial).where(CourseMaterial.session_id == session_id).order_by(
        CourseMaterial.sort_order, CourseMaterial.filename, CourseMaterial.id,
    )


def _learner_gate(db: Session, material: CourseMaterial, session: CourseSession, user: User, *, enrolled: bool) -> bool:
    if material.status != "published" or material.scan_status != "clean":
        return False
    if not material.managed:
        return True
    if not enrolled and not (session.is_free and material.is_preview):
        return False
    if session.release_after_days:
        enrollment = _my_enrollment(db, session.course_id, user.id)
        return bool(enrollment and enrollment.activated_at and
                    _now() >= enrollment.activated_at + timedelta(days=session.release_after_days))
    return True


@router.get("/sessions/{session_id}/materials")
def list_materials(
    session_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    session, staff, enrolled = _material_session(db, session_id, user)
    return {"items": [
        _material_out(item, staff=staff, enrolled=enrolled)
        for item in db.scalars(_listed_materials(db, session_id))
        if (staff or _learner_gate(db, item, session, user, enrolled=enrolled))
        and (_can_view(item) or _can_download(item, staff, enrolled))
    ]}


MaterialKind = Literal["video", "audio", "pdf", "slide", "image", "document", "external_link"]


class NewMaterial(BaseModel):
    title: str = Field(min_length=1, max_length=250, pattern=r"\S")
    description: str | None = Field(default=None, max_length=8000)
    material_type: MaterialKind
    external_url: HttpUrl | None = None
    is_preview: bool = False
    is_downloadable: bool = False
    sort_order: int = Field(default=0, ge=0, le=1_000_000)
    status: Literal["draft", "published"] = "draft"


class EditMaterial(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=250, pattern=r"\S")
    description: str | None = Field(default=None, max_length=8000)
    material_type: MaterialKind | None = None
    external_url: HttpUrl | None = None
    is_preview: bool | None = None
    is_downloadable: bool | None = None
    sort_order: int | None = Field(default=None, ge=0, le=1_000_000)
    status: Literal["draft", "published", "archived"] | None = None


def _https_link(value: HttpUrl | None) -> str:
    if value is None or value.scheme != "https" or value.username is not None or value.password is not None or len(str(value)) > 1000:
        raise HTTPException(422, detail="نشانی خارجی باید HTTPS معتبر و بدون اطلاعات ورود باشد")
    return str(value)


def _upload_details(file: UploadFile, selected: str | None):
    filename = (file.filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    if not filename or len(filename) > 200 or any(ord(char) < 32 for char in filename):
        raise HTTPException(422, detail="نام فایل معتبر نیست")
    if not file.size or file.size > media.MAX_BYTES:
        raise HTTPException(413, detail="حجم فایل خارج از محدوده است")
    mime = media.media_type(filename, file.file)
    if mime is None or (selected and not media.type_matches(selected, mime)):
        raise HTTPException(415, detail="نوع فایل با محتوای فایل یا نوع منبع سازگار نیست")
    kind = selected or media.kind(mime)
    if file.size > media.limit_bytes(kind):
        raise HTTPException(413, detail="حجم فایل از سقف تنظیم‌شده برای این نوع بیشتر است")
    return filename, mime, kind


def _persist_upload(db: Session, session: CourseSession, user: User, file: UploadFile,
                    payload: NewMaterial | None = None, legacy_access: str = "staff",
                    replaces: CourseMaterial | None = None) -> CourseMaterial:
    filename, mime, kind = _upload_details(file, payload.material_type if payload else None)
    settings = get_settings()
    strict = settings.academy_require_antivirus
    scan, sha, size = av_scan.scan_upload(file.file, require_antivirus=settings.environment == "production" if strict is None else strict)
    item = CourseMaterial(
        id=uuid.uuid4(), session_id=session.id, course_id=session.course_id,
        filename=filename, media_type=mime, material_type=kind, source_type="uploaded",
        title=payload.title.strip() if payload else filename, description=payload.description if payload else None,
        is_preview=payload.is_preview if payload else session.is_free, managed=payload is not None,
        download_access=("viewers" if payload.is_downloadable else "staff") if payload else legacy_access,
        sort_order=payload.sort_order if payload else 0, uploaded_by=user.id,
        status=(payload.status if payload else "published") if scan.status == "clean" else "draft",
        scan_status=scan.status, sha256=sha, size_bytes=size,
    )
    if replaces:
        item.download_access = replaces.download_access
    item.storage_key = f"academy-private/{item.id.hex}"
    try:
        item.storage_provider = object_storage.store_stream(item.storage_key, file.file)
    except (OSError, BotoCoreError, ClientError) as exc:
        raise HTTPException(503, detail="ذخیره فایل ناموفق بود؛ دوباره تلاش کنید") from exc
    try:
        db.add(item)
        _material_audit(db, item, user, "uploaded")
        if item.status == "published":
            _material_audit(db, item, user, "published")
        if replaces and scan.status == "clean":
            replaces.status = "archived"
            _material_audit(db, replaces, user, "archived")
            db.add(AuditEvent(action="academy.material.replaced", entity_type="course_material",
                              entity_id=str(item.id), actor_user_id=user.id, result="success",
                              detail={"previous_material_id": str(replaces.id)}))
        db.commit()
    except Exception:
        object_storage.remove(settings.upload_dir, item.storage_provider, item.storage_key)
        raise
    return item


@admin_router.get("/sessions/{session_id}/materials")
def admin_materials(session_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    _material_session(db, session_id, user, staff_only=True)
    return {"items": [_admin_material_out(item) for item in db.scalars(_listed_materials(db, session_id))]}


@admin_router.post("/sessions/{session_id}/materials", status_code=201)
def create_material(session_id: uuid.UUID, metadata: str = Form(...), file: UploadFile | None = File(None),
                    db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    session, _, _ = _material_session(db, session_id, user, staff_only=True)
    try:
        payload = NewMaterial.model_validate_json(metadata)
    except ValidationError as exc:
        raise HTTPException(422, detail="مشخصات منبع معتبر نیست") from exc
    if payload.material_type == "external_link":
        if file or payload.is_downloadable:
            raise HTTPException(422, detail="پیوند خارجی فایل یا اجازه دانلود ندارد")
        item = CourseMaterial(id=uuid.uuid4(), session_id=session.id, course_id=session.course_id,
                              filename="", media_type="text/uri-list", source_type="external_link",
                              material_type="external_link", external_url=_https_link(payload.external_url),
                              title=payload.title.strip(), description=payload.description, is_preview=payload.is_preview,
                              sort_order=payload.sort_order, status=payload.status, scan_status="clean",
                              uploaded_by=user.id, managed=True, download_access="staff")
        db.add(item)
        _material_audit(db, item, user, "linked")
        if item.status == "published":
            _material_audit(db, item, user, "published")
        db.commit()
    else:
        if not file or payload.external_url:
            raise HTTPException(422, detail="برای منبع بارگذاری‌شده فایل انتخاب کنید")
        item = _persist_upload(db, session, user, file, payload)
    return _admin_material_out(item)


@admin_router.patch("/materials/{material_id}")
def admin_edit_material(material_id: uuid.UUID, payload: EditMaterial, db: Session = Depends(get_db),
                        user: User = Depends(get_current_user)) -> dict:
    item = _get_material(db, material_id, lock=True)
    _material_session(db, item.session_id, user, staff_only=True)
    data = payload.model_dump(exclude_unset=True)
    if item.source_type == "external_link":
        if data.get("is_downloadable") or data.get("material_type") not in (None, "external_link"):
            raise HTTPException(422, detail="نوع یا دانلود پیوند خارجی قابل تغییر نیست")
        if "external_url" in data:
            item.external_url = _https_link(payload.external_url)
    elif data.get("external_url") or (payload.material_type and not media.type_matches(payload.material_type, item.media_type)):
        raise HTTPException(422, detail="نوع جدید یا پیوند با فایل موجود سازگار نیست")
    if payload.status == "published" and item.scan_status != "clean":
        raise HTTPException(409, detail="فقط منبع با نتیجه اسکن پاک قابل انتشار است")
    for field in ("material_type", "is_preview", "sort_order", "status"):
        if data.get(field) is not None:
            setattr(item, field, data[field])
    if payload.title is not None:
        item.title = payload.title.strip()
    if "description" in data:
        item.description = payload.description
    if payload.is_downloadable is not None:
        if not payload.is_downloadable or item.download_access == "staff":
            item.download_access = "viewers" if payload.is_downloadable else "staff"
    _material_audit(db, item, user, "published" if payload.status == "published" else "updated")
    db.commit()
    return _admin_material_out(item)


@admin_router.post("/materials/{material_id}/replace", status_code=201)
def replace_material(material_id: uuid.UUID, file: UploadFile = File(...),
                     db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    item = _get_material(db, material_id, lock=True)
    session, _, _ = _material_session(db, item.session_id, user, staff_only=True)
    if item.source_type != "uploaded" or item.status == "archived":
        raise HTTPException(409, detail="این منبع قابل جایگزینی نیست")
    payload = NewMaterial(title=item.title, description=item.description, material_type=item.material_type,
                          is_preview=item.is_preview, is_downloadable=item.download_access != "staff",
                          sort_order=item.sort_order, status=item.status)
    return _admin_material_out(_persist_upload(db, session, user, file, payload, replaces=item))


@admin_router.get("/upload-policy")
def material_upload_policy(user: User = Depends(get_current_user)) -> dict:
    if not any(role.code in learning_api.MANAGE_ROLES for role in user.roles):
        raise HTTPException(403, detail="دسترسی مجاز نیست")
    return {"transport": "multipart/form-data", "resumable": False,
            "limits": {kind: media.limit_bytes(kind) for kind in ("video", "audio", "pdf", "image", "document", "slide")}}


@admin_router.delete("/materials/{material_id}", status_code=204)
def archive_material(material_id: uuid.UUID, db: Session = Depends(get_db),
                     user: User = Depends(get_current_user)) -> None:
    item = _get_material(db, material_id, lock=True)
    _material_session(db, item.session_id, user, staff_only=True)
    item.status = "archived"
    _material_audit(db, item, user, "archived")
    db.commit()


@router.post("/sessions/{session_id}/materials", status_code=201)
def upload_material(
    session_id: uuid.UUID, file: UploadFile = File(...),
    download_access: Literal["staff", "enrolled", "viewers"] = Form("staff"),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    session, _, _ = _material_session(db, session_id, user, staff_only=True)
    item = _persist_upload(db, session, user, file, legacy_access=download_access)
    return _admin_material_out(item)


class MaterialAccessUpdate(BaseModel):
    download_access: Literal["staff", "enrolled", "viewers"]


@router.patch("/materials/{material_id}")
def set_material_access(
    material_id: uuid.UUID, payload: MaterialAccessUpdate,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    material = _get_material(db, material_id)
    _material_session(db, material.session_id, user, staff_only=True)
    material.download_access = payload.download_access
    db.commit()
    return _material_out(material, staff=True, enrolled=True)


@router.delete("/materials/{material_id}", status_code=204)
def delete_material(
    material_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> None:
    material = _get_material(db, material_id)
    _material_session(db, material.session_id, user, staff_only=True)
    archive_material(material_id, db, user)


def _get_material(db: Session, material_id: uuid.UUID, *, lock: bool = False) -> CourseMaterial:
    material = db.get(CourseMaterial, material_id, with_for_update=lock)
    if material is None:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    return material


def _check_material(db: Session, material: CourseMaterial, user: User, download: bool) -> None:
    session, staff, enrolled = _material_session(db, material.session_id, user)
    if material.status == "archived" or material.scan_status != "clean":
        raise HTTPException(404, detail="منبع قابل دریافت نیست")
    if not staff and not _learner_gate(db, material, session, user, enrolled=enrolled):
        raise HTTPException(403, detail="این منبع هنوز برای شما باز نشده است")
    if download and _can_download(material, staff, enrolled):
        return
    if not download and _can_view(material):
        return
    raise HTTPException(status_code=403, detail="دسترسی به فایل مجاز نیست")


@router.post("/materials/{material_id}/link")
def material_link(
    material_id: uuid.UUID, request: Request, response: Response, download: bool = False,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    material = _get_material(db, material_id)
    _check_material(db, material, user, download)
    settings = get_settings()
    mode = "download" if download else "play"
    path = f"{settings.api_prefix}/academy/materials/{material_id}/file/{mode}"
    if material.source_type == "external_link":
        return {"url": material.external_url}
    if download:
        _material_audit(db, material, user, "download_ticket")
        db.commit()
    lifetime = timedelta(seconds=settings.academy_ticket_seconds if download else settings.academy_playback_ticket_seconds)
    ticket = jwt.encode({
        "typ": "academy-material", "sub": str(user.id), "ver": user.auth_version,
        "material": str(material_id), "download": download, "exp": _now() + lifetime,
    }, settings.auth_secret_key, algorithm="HS256")
    response.set_cookie(
        "academy_material_ticket", ticket, path=path, max_age=int(lifetime.total_seconds()),
        httponly=True, secure=is_https_request(request), samesite="strict",
    )
    response.headers["Cache-Control"] = "private, no-store"
    return {"url": path}


@router.get("/materials/{material_id}/access")
def material_access(material_id: uuid.UUID, db: Session = Depends(get_db),
                    user: User = Depends(get_current_user)) -> dict:
    item = _get_material(db, material_id)
    session, staff, enrolled = _material_session(db, item.session_id, user)
    if item.status == "archived" or item.scan_status != "clean" or (not staff and not _learner_gate(db, item, session, user, enrolled=enrolled)):
        raise HTTPException(403, detail="منبع قابل دسترس نیست")
    return _material_out(item, staff=staff, enrolled=enrolled)


@router.post("/materials/{material_id}/download-ticket")
def material_download_ticket(material_id: uuid.UUID, request: Request, response: Response,
                             db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return material_link(material_id, request, response, True, db, user)


@router.get("/materials/{material_id}/file/{mode}")
def serve_material(
    material_id: uuid.UUID, mode: Literal["play", "download"], request: Request,
    db: Session = Depends(get_db),
) -> Response:
    download = mode == "download"
    try:
        ticket = request.cookies.get("academy_material_ticket", "")
        claims = jwt.decode(ticket, get_settings().auth_secret_key, algorithms=["HS256"])
        if claims["typ"] != "academy-material" or claims["material"] != str(material_id) or claims["download"] != download:
            raise ValueError
        user_id = uuid.UUID(claims["sub"])
    except (jwt.InvalidTokenError, ValueError, KeyError) as exc:
        raise HTTPException(status_code=401, detail="پیوند فایل منقضی یا نامعتبر است") from exc
    user = db.get(User, user_id)
    if user is None or user.status != UserStatus.ACTIVE or user.auth_version != claims["ver"]:
        raise HTTPException(status_code=401, detail="نشست نامعتبر است")
    material = _get_material(db, material_id)
    _check_material(db, material, user, download)
    if material.source_type != "uploaded":
        raise HTTPException(404, detail="فایل یافت نشد")
    requested_range = request.headers.get("range", "")
    if requested_range and (len(requested_range) > 80 or not re.fullmatch(r"bytes=(?:[0-9]+-[0-9]*|-[0-9]+)", requested_range)):
        raise HTTPException(416, detail="فقط یک بازه معتبر پشتیبانی می‌شود")
    headers = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
               "Content-Security-Policy": "sandbox", "Accept-Ranges": "bytes"}
    disposition = "attachment" if download else "inline"
    if material.storage_provider == "s3":
        try:
            obj = object_storage.open_object(material.storage_key, requested_range or None)
        except ClientError as exc:
            code = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode")
            raise HTTPException(416 if code == 416 else 404 if code == 404 else 503, detail="دریافت فایل ناموفق بود") from exc
        except BotoCoreError as exc:
            raise HTTPException(503, detail="ذخیره‌ساز در دسترس نیست") from exc
        headers["Content-Length"] = str(obj["ContentLength"])
        if obj.get("ContentRange"):
            headers["Content-Range"] = obj["ContentRange"]
        headers["Content-Disposition"] = f"{disposition}; filename*=UTF-8''{quote(material.filename, safe='')}"
        body = obj["Body"]
        def chunks():
            try:
                yield from body.iter_chunks(chunk_size=256 * 1024)
            finally:
                body.close()
        return StreamingResponse(chunks(), headers=headers, media_type=material.media_type,
                                 status_code=206 if obj.get("ContentRange") else 200)
    path = Path(file_storage.storage_path(get_settings().upload_dir, material.storage_key))
    if not path.is_file():
        raise HTTPException(404, detail="فایل یافت نشد")
    return FileResponse(path, filename=material.filename, media_type=material.media_type,
                        content_disposition_type=disposition, headers=headers)


# ---------------------------------------------------------------- instructor workspace and exam delivery
@router.get("/instructor/courses")
def instructor_courses(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    q = select(Course).order_by(Course.title)
    if not {"SYSTEM_ADMIN", "ORG_MANAGER"}.intersection(role.code for role in user.roles):
        q = q.where(Course.instructor_id == user.id)
    items = []
    for course in db.scalars(q).all():
        sessions = db.scalars(select(CourseSession).where(
            CourseSession.course_id == course.id
        ).order_by(CourseSession.sort_order, CourseSession.created_at, CourseSession.id)).all()
        exams = db.scalars(select(Exam).where(Exam.course_id == course.id).order_by(Exam.title)).all()
        items.append({
            "id": str(course.id), "title": course.title,
            "sessions": [{"id": str(session.id), "title": session.title} for session in sessions],
            "exams": [{"id": str(exam.id), "title": exam.title} for exam in exams],
        })
    return {"items": items}


QUESTION_UPLOAD_LIMIT = 1024 * 1024
QUESTION_BATCH_LIMIT = 200


@router.post("/instructor/exams/{exam_id}/questions/import", status_code=201)
def import_exam_questions(
    exam_id: uuid.UUID, file: UploadFile = File(...),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    exam = db.get(Exam, exam_id)
    course = db.get(Course, exam.course_id) if exam and exam.course_id else None
    if course is None or not _course_staff(course, user):
        raise HTTPException(status_code=404, detail="آزمون دوره یافت نشد")
    if not file.size or file.size > QUESTION_UPLOAD_LIMIT:
        raise HTTPException(status_code=413, detail="حداکثر حجم فایل سؤال‌ها ۱ مگابایت است")
    if not (file.filename or "").lower().endswith(".json"):
        raise HTTPException(status_code=415, detail="فایل سؤال‌ها باید JSON باشد")
    try:
        questions = TypeAdapter(list[learning_api.QuestionCreate]).validate_json(file.file.read())
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail="ساختار فایل سؤال‌ها معتبر نیست") from exc
    if not questions or len(questions) > QUESTION_BATCH_LIMIT:
        raise HTTPException(status_code=422, detail="فایل باید بین ۱ تا ۲۰۰ سؤال داشته باشد")
    for index, question in enumerate(questions, start=1):
        if (
            len(question.prompt.strip()) < 3 or question.correct_index >= len(question.options)
            or any(not option.strip() or len(option) > 1000 for option in question.options)
            or question.points > 10_000
        ):
            raise HTTPException(status_code=422, detail=f"سؤال شماره {index} نامعتبر است")
    learning_api.lock_exam_questions(db, exam_id)
    last_order = db.scalar(select(func.max(ExamQuestion.sort_order)).where(ExamQuestion.exam_id == exam_id))
    first_order = 0 if last_order is None else last_order + 1
    db.add_all([
        ExamQuestion(
            exam_id=exam_id, prompt=question.prompt.strip(), options=[option.strip() for option in question.options],
            correct_index=question.correct_index, points=question.points, sort_order=first_order + index,
        )
        for index, question in enumerate(questions)
    ])
    db.commit()
    return {"imported": len(questions)}


@router.post("/instructor/exams/{exam_id}/questions/workbook")
def exam_workbook(
    exam_id: uuid.UUID, file: UploadFile = File(...), confirm: bool = Form(False),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    exam = db.get(Exam, exam_id)
    course = db.get(Course, exam.course_id) if exam and exam.course_id else None
    manager = any(role.code in learning_api.MANAGE_ROLES for role in user.roles)
    if exam is None or (not manager and (course is None or not _course_staff(course, user))):
        raise HTTPException(404, detail="آزمون یافت نشد")
    if not file.size or file.size > QUESTION_UPLOAD_LIMIT:
        raise HTTPException(413, detail="حداکثر حجم فایل یک مگابایت است")
    if not (file.filename or "").lower().endswith(".xlsx"):
        raise HTTPException(415, detail="پسوند فایل باید xlsx باشد")
    if confirm:
        learning_api.lock_exam_questions(db, exam_id)
    existing = {" ".join(prompt.casefold().split()) for prompt in db.scalars(
        select(ExamQuestion.prompt).where(ExamQuestion.exam_id == exam_id)
    )}
    try:
        result = read_questions(file.file, existing)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    except (BadZipFile, InvalidFileException, ParseError, KeyError, OSError) as exc:
        raise HTTPException(422, detail="فایل اکسل یا شیت Questions معتبر نیست") from exc
    if not confirm or result["errors"]:
        return {**result, "imported": 0}
    last = db.scalar(select(func.max(ExamQuestion.sort_order)).where(ExamQuestion.exam_id == exam_id))
    first = 0 if last is None else last + 1
    for index, item in enumerate(result["items"]):
        fields = {key: value for key, value in item.items() if key != "row"}
        db.add(ExamQuestion(exam_id=exam_id, sort_order=first + index, **fields))
    db.commit()
    return {**result, "imported": len(result["items"])}


@router.get("/courses/{course_id}/exams")
def course_exams(
    course_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    if db.scalar(_public_courses_query(db).where(Course.id == course_id)) is None:
        raise HTTPException(status_code=404, detail="دوره یافت نشد")
    enrollment = _my_enrollment(db, course_id, user.id)
    if enrollment is None or enrollment.status not in (EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED):
        raise HTTPException(status_code=403, detail="شرکت در آزمون نیازمند ثبت‌نام فعال است")
    exams = db.scalars(select(Exam).where(
        Exam.course_id == course_id, Exam.status == PublishStatus.PUBLISHED,
    ).order_by(Exam.title)).all()
    return {"items": [
        {"id": str(exam.id), "title": exam.title, "duration_minutes": exam.duration_minutes}
        for exam in exams
    ]}


@router.get("/certificates")
def academy_certificates(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return learning_api.my_certificates(db=db, actor=user)


@router.get("/certificates/verify")
def verify_academy_certificate(
    number: str = Query(min_length=4, max_length=40), db: Session = Depends(get_db),
) -> dict:
    result = learning_api.public_certificate_verify(number=number, db=db)
    result.pop("revoke_reason", None)
    return result


class PdfField(BaseModel):
    x: float = Field(ge=3, le=97)
    y: float = Field(ge=3, le=97)
    size: int = Field(ge=6, le=160)


class PdfPositions(BaseModel):
    holder: PdfField
    course: PdfField
    date: PdfField
    score: PdfField
    serial: PdfField
    qr: PdfField


@router.get("/instructor/courses/{course_id}/certificate-template")
def certificate_template_settings(
    course_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    if not any(role.code in learning_api.MANAGE_ROLES for role in user.roles):
        raise HTTPException(403, detail="مدیریت قالب گواهی فقط برای مدیر امکان‌پذیر است")
    if db.get(Course, course_id) is None:
        raise HTTPException(404, detail="دوره یافت نشد")
    template = db.scalar(select(AcademyCertificateTemplate).where(
        AcademyCertificateTemplate.course_id == course_id
    ).order_by(AcademyCertificateTemplate.created_at.desc(), AcademyCertificateTemplate.id.desc()).limit(1))
    return {"positions": template.positions if template else certificate_pdf.DEFAULT_POSITIONS,
            "has_template": template is not None}


@router.post("/instructor/courses/{course_id}/certificate-template", status_code=201)
def upload_certificate_template(
    course_id: uuid.UUID, file: UploadFile = File(...), positions: str = Form(...),
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> dict:
    certificate_template_settings(course_id, db, user)
    if not file.size or file.size > 5 * 1024 * 1024:
        raise HTTPException(413, detail="حداکثر حجم قالب ۵ مگابایت است")
    if len(positions) > 4000:
        raise HTTPException(422, detail="مختصات قالب نامعتبر است")
    try:
        fields = PdfPositions.model_validate_json(positions)
        media_type, background = certificate_pdf.validate_background(
            file.file.read(), Path(file.filename or "").suffix.lower(),
        )
    except (ValueError, OSError, PdfReadError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, detail="قالب یا مختصات معتبر نیست. یک PNG، JPG یا PDF تک‌صفحه‌ای انتخاب کنید.") from exc
    template = AcademyCertificateTemplate(
        course_id=course_id, media_type=media_type, background=background, positions=fields.model_dump(),
    )
    db.add(template)
    db.commit()
    return {"id": str(template.id)}


@router.get("/certificates/{certificate_id}/pdf")
def download_certificate_pdf(
    certificate_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> Response:
    cert = db.get(Certificate, certificate_id)
    if cert is None or cert.user_id != user.id or cert.revoked:
        raise HTTPException(404, detail="گواهی معتبر یافت نشد")
    template = db.get(AcademyCertificateTemplate, cert.pdf_template_id) if cert.pdf_template_id else None
    course = db.get(Course, cert.course_id) if cert.course_id else None
    attempt = db.get(ExamAttempt, cert.attempt_id) if cert.attempt_id else None
    values = {
        "holder": cert.holder_name or user.display_name,
        "course": course.title if course else cert.title,
        "date": format_jalali(cert.issued_at.astimezone(ZoneInfo("Asia/Tehran"))) or "",
        "score": f"{attempt.score_percent:g}٪" if attempt and attempt.score_percent is not None else "",
        "serial": cert.certificate_number,
    }
    query = urlencode({"number": cert.certificate_number})
    url = f"{get_settings().public_base_url.rstrip('/')}/academy/certificates/verify?{query}"
    pdf = certificate_pdf.render_certificate(template, values, url)
    return Response(pdf, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="{cert.certificate_number}.pdf"',
        "Cache-Control": "private, no-store",
    })


@router.get("/certificates/{certificate_id}/print", response_class=HTMLResponse)
def print_certificate(
    certificate_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user),
) -> HTMLResponse:
    certificate = db.get(Certificate, certificate_id)
    if certificate is None or certificate.user_id != user.id or certificate.revoked:
        raise HTTPException(status_code=404, detail="گواهی معتبر یافت نشد")
    body = learn.render_certificate_body(
        certificate.template_body or learn.DEFAULT_CERTIFICATE_BODY,
        certificate.holder_name or user.display_name, certificate.title, certificate.certificate_number,
        format_jalali(certificate.issued_at.astimezone(ZoneInfo("Asia/Tehran"))) or "",
    )
    query = urlencode({"number": certificate.certificate_number})
    lookup = escape(f"{get_settings().public_base_url.rstrip('/')}/academy/certificates/verify?{query}", quote=True)
    return HTMLResponse(f"""<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(certificate.title)}</title>
<style>
body {{ font: 18px/2.2 Tahoma,sans-serif; color: #241d21; background: #fff; }}
main {{ max-width: 720px; margin: 4rem auto; border: 3px double #854257; padding: 3rem; text-align: center; }}
p {{ white-space: pre-wrap; overflow-wrap: anywhere; }}
@media print {{ main {{ margin: 0 auto; }} }}
</style>
<main><h1>{escape(certificate.title)}</h1><p>{escape(body)}</p>
<footer><span dir="ltr">{escape(certificate.certificate_number)}</span> · <a href="{lookup}">استعلام گواهی</a></footer></main></html>""",
        headers={"Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'"},
    )

router.add_api_route("/exams/{exam_id}/attempts", learning_api.start_attempt, methods=["POST"], status_code=201)
router.add_api_route("/exams/attempts/{attempt_id}/submit", learning_api.submit_attempt, methods=["POST"])

@router.get("/articles")
def academy_articles(db: Session = Depends(get_db)) -> dict:
    rows = db.execute(
        select(Content, Topic.name).outerjoin(Topic, Topic.id == Content.topic_id)
        .where(Content.status == PublishStatus.PUBLISHED, or_(Content.topic_id.is_(None), Topic.is_active.is_(True)))
        .order_by(Content.published_at.desc().nullslast(), Content.created_at.desc())
        .limit(100)
    ).all()
    return {"items": [
        {"id": str(content.id), "slug": content.slug, "title": content.title,
         "summary": content.summary, "topic_name": topic_name}
        for content, topic_name in rows
    ]}


router.add_api_route("/articles/{slug}", learning_api.public_content_detail, methods=["GET"])

router.add_api_route("/exams/attempts/{attempt_id}/answers", learning_api.save_attempt_answers, methods=["PATCH"])
