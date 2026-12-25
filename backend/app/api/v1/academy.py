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

import time
import os
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import quote as url_quote

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_roles
from app.core.config import get_settings
from app.core.security import create_access_token
from app.services import discounts
from app.models.learning import (
    AcademyOrderItem,
    AcademyWatchProgress,
    Course,
    CourseEnrollment,
    CourseSession,
    CourseSessionFile,
    EnrollmentStatus,
    PublishStatus,
    SessionFileKind,
)
from app.models.payment import Order, OrderStatus, Payment
from app.models.topics import Topic
from app.models.user import User, UserStatus
from app.services import av_scan
from app.services import file_storage as fs
from app.services import object_storage as objstore
from app.services import otp as otp_service
from app.services import payments as pay
from app.services.audit import record_audit
from app.services.image_sanitizer import strip_image_metadata

router = APIRouter(prefix="/academy", tags=["academy"])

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
def _session_media_counts(db: Session, course_id) -> dict:
    """فاز ۱۰۴ — شمار فایل‌های هر جلسهٔ یک دوره (یک کوئری برای همهٔ جلسات).

    ``files`` همهٔ فایل‌های غیرقرنطینه و ``playable`` فایل‌های ویدئو/صوتِ
    قابل‌پخش است؛ مبنا برای ``has_video`` جلسه‌ای که ویدیوی مستقیم ندارد.
    """
    rows = db.execute(
        select(
            CourseSessionFile.session_id,
            func.count().filter(CourseSessionFile.scan_status != "quarantined").label("files"),
            func.count()
            .filter(
                (CourseSessionFile.scan_status != "quarantined")
                & CourseSessionFile.kind.in_((SessionFileKind.VIDEO, SessionFileKind.AUDIO))
            )
            .label("playable"),
        )
        .where(CourseSessionFile.course_id == course_id)
        .group_by(CourseSessionFile.session_id)
    ).all()
    return {r.session_id: {"files": int(r.files), "playable": int(r.playable)} for r in rows}


def _episode_meta(s: CourseSession, *, for_public: bool = True, media: dict | None = None) -> dict:
    """متادیتای جلسه برای خروجی عمومی — video_url هرگز برنمی‌گردد.

    فاز ۱۰۴ — رفع باگ صفحهٔ دوره: فایل ویدئو/صوتِ بارگذاری‌شده برای جلسه
    (ACAD-02/03) هم «ویدیو» به‌شمار می‌آید؛ تا حالا فقط ستون ``video_url``
    ملاک بود و جلسات دارای فایل در سایت «ویدیو به‌زودی» نشان می‌دادند.
    """
    counts = media or {}
    playable = int(counts.get("playable", 0))
    out = {
        "id": str(s.id),
        "title": s.title,
        "description": s.description,
        "duration_minutes": s.duration_minutes,
        "sort_order": s.sort_order,
        "is_free": bool(s.is_free),
        "release_after_days": int(s.release_after_days or 0),
        "has_video": bool(s.video_url) or playable > 0,
        "files_count": int(counts.get("files", 0)),
        "session_date": s.session_date.isoformat() if s.session_date else None,
    }
    if not for_public:
        out["video_url"] = s.video_url  # فقط خروجی پنل/مالک مجاز
    return out


def _course_public_out(db: Session, c: Course, *, detail: bool = False) -> dict:
    topic = db.get(Topic, c.topic_id) if c.topic_id else None
    sessions = db.scalars(
        select(CourseSession)
        .where(CourseSession.course_id == c.id)
        .order_by(CourseSession.sort_order, CourseSession.created_at)
    ).all()
    # شمار فایل‌ها فقط برای خروجی جزئیات لازم است (فهرست ویترین از آن استفاده نمی‌کند)
    media_counts = _session_media_counts(db, c.id) if detail else {}
    free_count = sum(1 for s in sessions if s.is_free)
    total_minutes = sum(s.duration_minutes or 0 for s in sessions)
    out = {
        "id": str(c.id),
        "slug": c.slug,
        "title": c.title,
        "summary": c.summary,
        "topic_name": topic.name if topic else None,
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
        # فاز ۱۳۸ — بخش ۷-۱: مدرس و پیش‌نیازها در جزئیات دورهٔ عمومی
        out["instructor_name"] = c.instructor_name
        out["prerequisites"] = c.prerequisites
        out["episodes"] = [_episode_meta(s, media=media_counts.get(s.id)) for s in sessions]
        out["starts_at"] = c.starts_at.isoformat() if c.starts_at else None
    return out


def _active_topic_ids(db: Session) -> set:
    return set(db.scalars(select(Topic.id).where(Topic.is_active.is_(True))).all())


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
    db: Session = Depends(get_db),
) -> dict:
    q = _public_courses_query(db).order_by(Course.created_at.desc()).limit(100)
    items = db.scalars(q).all()
    if topic:
        items = [c for c in items if (c.topic_id and (t := db.get(Topic, c.topic_id)) and t.slug == topic)]
    return {"items": [_course_public_out(db, c) for c in items]}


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
            select(CourseSession).where(CourseSession.course_id == c.id)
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
    c = db.get(Course, course_id)
    if c is None or c.status != PublishStatus.PUBLISHED:
        raise HTTPException(status_code=404, detail="دوره یافت نشد")
    enr = _my_enrollment(db, c.id, user.id)
    if enr is None:
        raise HTTPException(status_code=403, detail="در این دوره ثبت‌نام نکرده‌اید")
    sessions = db.scalars(
        select(CourseSession)
        .where(CourseSession.course_id == c.id)
        .order_by(CourseSession.sort_order, CourseSession.created_at)
    ).all()
    watched_ids = set(
        db.scalars(
            select(AcademyWatchProgress.session_id).where(
                AcademyWatchProgress.user_id == user.id,
                AcademyWatchProgress.course_id == c.id,
                AcademyWatchProgress.watched.is_(True),
            )
        ).all()
    )
    base = _course_public_out(db, c, detail=False)
    base["description"] = c.description
    base["trailer_url"] = c.trailer_url
    base["enrollment_status"] = enr.status
    base["activated_at"] = enr.activated_at.isoformat() if enr.activated_at else None
    media_counts = _session_media_counts(db, c.id)
    episodes = []
    for s in sessions:
        meta = _episode_meta(s, for_public=False, media=media_counts.get(s.id))
        meta["video_url"] = None  # آدرس واقعی فقط از /videos/{id}
        meta["watched"] = s.id in watched_ids
        meta["access"] = _episode_access(enr, s)
        episodes.append(meta)
    base["episodes"] = episodes
    return base


# ---------------------------------------------------------------- سبد خرید
class CheckoutCreate(BaseModel):
    course_ids: list[uuid.UUID] = Field(min_length=1, max_length=20)
    # فاز ۱۳۸ — بخش ۷-۴ سند: کد تخفیف در خرید دوره (سرویس تخفیف عمومی سامانه)
    discount_code: str | None = Field(default=None, max_length=50)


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
    # حذف تکراری با حفظ ترتیب
    seen: set = set()
    ids = [i for i in payload.course_ids if not (i in seen or seen.add(i))]

    paid_courses: list[Course] = []
    free_enrolled: list[dict] = []
    for cid in ids:
        c = db.get(Course, cid)
        if c is None or c.status != PublishStatus.PUBLISHED:
            raise HTTPException(status_code=404, detail="یکی از دوره‌ها یافت نشد یا منتشر نشده است")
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
        if int(c.price_amount) == 0:
            db.add(
                CourseEnrollment(
                    course_id=c.id, user_id=user.id, status=EnrollmentStatus.ACTIVE,
                    activated_at=_now(),
                )
            )
            free_enrolled.append({"course_id": str(c.id), "title": c.title, "status": EnrollmentStatus.ACTIVE})
        else:
            paid_courses.append(c)

    order_dict = None
    if paid_courses:
        total = sum(int(c.price_amount) for c in paid_courses)
        title = (
            f"ثبت‌نام دوره «{paid_courses[0].title}»"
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
        for c in paid_courses:
            db.add(
                AcademyOrderItem(
                    order_id=order.id, course_id=c.id,
                    title=c.title[:300], price_amount=int(c.price_amount), currency="IRR",
                )
            )
            db.add(
                CourseEnrollment(
                    course_id=c.id, user_id=user.id,
                    status=EnrollmentStatus.PENDING, order_id=order.id,
                )
            )
        order_dict = {
            "id": str(order.id),
            "order_number": order.order_number,
            "amount": total,
            "payable_amount": total,
            "status": OrderStatus.PENDING,
            "courses": [{"id": str(c.id), "title": c.title, "price": int(c.price_amount)} for c in paid_courses],
        }
        # فاز ۱۳۸ — بخش ۷-۴: اعمال کد تخفیف روی سفارش دوره (مصرف + مبالغ)
        if payload.discount_code:
            try:
                discount_amount = discounts.apply_to_order(db, order, payload.discount_code, user.id)
            except discounts.DiscountError as exc:
                raise HTTPException(status_code=422, detail=str(exc))
            order_dict["discount_amount"] = discount_amount
            order_dict["payable_amount"] = int(order.payable_amount)
    db.commit()
    return {"order": order_dict, "enrolled_free": free_enrolled}


@router.post("/orders/{order_id}/pay")
def academy_pay_order(
    order_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    order = db.get(Order, order_id)
    if order is None or order.owner_user_id != user.id:
        raise HTTPException(status_code=404, detail="سفارش یافت نشد")
    if order.kind != "course":
        raise HTTPException(status_code=422, detail="این سفارش از نوع خرید دوره نیست")
    if order.status != OrderStatus.PENDING:
        raise HTTPException(
            status_code=409,
            detail="سفارش در وضعیت قابل پرداخت نیست" if order.status != OrderStatus.PAID
            else "این سفارش قبلاً پرداخت شده است",
        )
    try:
        init = pay.initiate_payment(db, order, gateway=pay.public_default_gateway())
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
    if days <= 0 or enr.activated_at is None:
        return "ready"
    unlock_at = enr.activated_at + timedelta(days=days)
    return "ready" if _now() >= unlock_at else "coming_soon"


@router.get("/videos/{session_id}")
def academy_video_access(
    session_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    s = db.get(CourseSession, session_id)
    if s is None:
        raise HTTPException(status_code=404, detail="جلسه یافت نشد")
    course = db.get(Course, s.course_id)
    if course is None or course.status != PublishStatus.PUBLISHED:
        raise HTTPException(status_code=404, detail="دوره منتشر نشده است")
    if not s.video_url:
        raise HTTPException(status_code=404, detail="ویدیویی برای این جلسه ثبت نشده است")
    enr = _my_enrollment(db, s.course_id, user.id)
    access = _episode_access(enr, s)
    if access == "locked":
        raise HTTPException(status_code=403, detail="این جلسه پس از خرید دوره باز می‌شود")
    if access == "coming_soon":
        raise HTTPException(status_code=403, detail="این جلسه هنوز آزاد نشده است (انتشار پلکانی)")
    url = s.video_url
    kind = "mp4" if url.lower().split("?")[0].endswith((".mp4", ".webm", ".m3u8")) else "embed"
    return {"kind": kind, "url": url, "session_id": str(s.id), "title": s.title}


class WatchUpdate(BaseModel):
    watched: bool = True


@router.post("/videos/{session_id}/watched")
def academy_mark_watched(
    session_id: uuid.UUID,
    payload: WatchUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    s = db.get(CourseSession, session_id)
    if s is None:
        raise HTTPException(status_code=404, detail="جلسه یافت نشد")
    enr = _my_enrollment(db, s.course_id, user.id)
    if enr is None or enr.status not in (EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED):
        raise HTTPException(status_code=403, detail="در این دوره ثبت‌نام فعال ندارید")
    row = db.scalars(
        select(AcademyWatchProgress).where(
            AcademyWatchProgress.user_id == user.id, AcademyWatchProgress.session_id == s.id
        )
    ).first()
    if row is None:
        row = AcademyWatchProgress(user_id=user.id, course_id=s.course_id, session_id=s.id)
        db.add(row)
    row.watched = bool(payload.watched)
    row.updated_at = _now()
    db.commit()
    return {"session_id": str(s.id), "watched": row.watched}


# ---------------------------------------------------------------- فاز ۱۰۰ — ACAD-02: چند فایل هر جلسه
# فاز ۱۰۰ — ACAD-02: نقش‌های مدیریت محتوای جلسه (همان MANAGE_ROLES یادگیری در app/api/v1/learning.py)
SESSION_FILE_MANAGE_ROLES = ("SYSTEM_ADMIN", "ORG_MANAGER")

# فاز ۱۰۰ — ACAD-03: فایل جلسه شامل ویدئو/صوت/زیرنویس هم هست (سند تحویل:
# «پشتیبانی فایل ویدئو، صوت، PDF، جزوه و تمرین»). Whitelist عمومی B39 برای
# اسناد پرونده است و ویدئو/صوت را ندارد؛ برای این context واپسِ مجاز گسترده
# می‌شود تا ویدئوی آموزشی قرنطینه نشود — فایل‌های پرونده (app/api/v1/files.py)
# دست‌نخورده با همان فهرست محدودتر می‌مانند.
ACADEMY_SESSION_EXTRA_MIMES = (
    "video/mp4", "video/webm", "video/quicktime",
    "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/aac",
    "text/vtt", "application/x-subrip",
)


def _session_file_out(f: CourseSessionFile) -> dict:
    """فرادادهٔ فایل — بدون هیچ آدرس ذخیره‌سازی (قاعدهٔ ویدیوی فاز ۸۶)."""
    return {
        "id": str(f.id),
        "session_id": str(f.session_id),
        "course_id": str(f.course_id),
        "kind": f.kind,
        "title": f.title,
        "original_name": f.original_name,
        "mime": f.mime,
        "size_bytes": int(f.size_bytes or 0),
        "scan_status": f.scan_status,
        "sort_order": int(f.sort_order or 0),
        "created_at": f.created_at.isoformat() if f.created_at else None,
    }


def _load_session_or_404(db: Session, course_id: uuid.UUID, session_id: uuid.UUID) -> CourseSession:
    s = db.get(CourseSession, session_id)
    if s is None or s.course_id != course_id:
        raise HTTPException(status_code=404, detail="جلسه یافت نشد")
    return s


def _manager_or_learner_access(db: Session, s: CourseSession, user: User) -> None:
    """کنترل دسترسی هر بار: مدیر محتوا یا واجد شرطِ جلسه (قاعدهٔ ویدیو).

    جلسهٔ رایگان (is_free) برای همهٔ کاربران واردشده باز است؛ سایر جلسات
    نیازمند ثبت‌نام فعال/تکمیل‌شده با احتساب انتشار پلکانی
    (release_after_days روز پس از فعال‌سازی ثبت‌نام).
    """
    roles = {r.code for r in user.roles}
    if roles & set(SESSION_FILE_MANAGE_ROLES):
        return
    enr = _my_enrollment(db, s.course_id, user.id)
    access = _episode_access(enr, s)
    if access == "locked":
        raise HTTPException(status_code=403, detail="این جلسه پس از خرید دوره باز می‌شود")
    if access == "coming_soon":
        raise HTTPException(status_code=403, detail="این جلسه هنوز آزاد نشده است (انتشار پلکانی)")


@router.post(
    "/courses/{course_id}/sessions/{session_id}/files",
    status_code=201,
)
def upload_session_files(
    course_id: uuid.UUID,
    session_id: uuid.UUID,
    files: list[UploadFile] = File(...),
    kinds: list[str] | None = Form(default=None),
    sort_orders: list[int] | None = Form(default=None),
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*SESSION_FILE_MANAGE_ROLES)),
) -> dict:
    """بارگذاری هم‌زمان چند فایل برای یک جلسه (الزام کلیدی ACAD-02).

    هر فایل از همان خط لولهٔ B39 می‌گذرد: حذف فرادادهٔ تصویر، ذخیره‌ساز
    پلاگین‌پذیر ADR-04، اسکن AV (فایل ناسازگار قرنطینه می‌شود اما ردیفش
    با وضعیت اسکن ثبت می‌شود تا در پنل دیده شود). ``kinds`` و
    ``sort_orders`` اختیاری‌اند و اگر داده شوند باید هم‌اندازهٔ ``files``
    باشند؛ ``kind`` نامعلوم از mime حدس زده می‌شود.
    """
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(status_code=404, detail="دوره یافت نشد")
    s = _load_session_or_404(db, course_id, session_id)
    if not files:
        raise HTTPException(status_code=422, detail="حداقل یک فایل الزامی است")
    if kinds is not None and len(kinds) != len(files):
        raise HTTPException(status_code=422, detail="تعداد kinds باید برابر تعداد فایل‌ها باشد")
    if sort_orders is not None and len(sort_orders) != len(files):
        raise HTTPException(status_code=422, detail="تعداد sort_orders باید برابر تعداد فایل‌ها باشد")

    settings = get_settings()
    # فاز ۱۰۳ — سقف مستقل آکادمی: ویدئوی درس با سقف ۱۰ مگابایتی اسناد پرونده (B39)
    # جور نمی‌شود؛ این endpoint سقف خودش را از ACADEMY_MAX_UPLOAD_MB می‌خواند
    # (پیش‌فرض ۲۰۰MB) و سقف بدنهٔ Caddy قالب هم 256MB است.
    cap_bytes = settings.academy_max_upload_mb * 1024 * 1024
    created: list[CourseSessionFile] = []
    for i, uf in enumerate(files):
        data = uf.file.read(cap_bytes + 1)
        if len(data) == 0:
            raise HTTPException(status_code=422, detail=f"فایل «{uf.filename}» خالی است")
        if len(data) > cap_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"حجم فایل «{uf.filename}» بیش از سقف مجاز ({settings.academy_max_upload_mb} مگابایت) است",
            )
        mime = (uf.content_type or "application/octet-stream").split(";")[0].strip()
        name = (uf.filename or "بدون‌نام")[:255]

        kind = kinds[i].strip() if kinds else ""
        if kind not in SessionFileKind.ALL:
            kind = _guess_file_kind(name, mime)

        data, _stripped = strip_image_metadata(data, mime)
        provider, storage_key, sha, _st_fallback = objstore.store(data, settings)
        allowed = list(settings.allowed_mime_list) + list(ACADEMY_SESSION_EXTRA_MIMES)
        scan = av_scan.scan_bytes(name, mime, data, allowed)

        base = db.scalars(
            select(func.max(CourseSessionFile.sort_order)).where(
                CourseSessionFile.session_id == s.id
            )
        ).first()
        next_order = int(base or 0) + 1 + i

        row = CourseSessionFile(
            session_id=s.id,
            course_id=s.course_id,
            kind=kind,
            title=name.rsplit(".", 1)[0][:300] if "." in name else name[:300],
            original_name=name,
            mime=mime,
            size_bytes=len(data),
            sha256=sha,
            storage_key=storage_key,
            storage=provider,
            scan_status=scan.status,
            sort_order=(sort_orders[i] if sort_orders else next_order),
            uploaded_by=actor.id,
        )
        db.add(row)
        db.flush()
        created.append(row)
        record_audit(
            db,
            action="academy.session_file.upload",
            actor_user_id=actor.id,
            entity_type="course_session_file",
            entity_id=str(row.id),
            detail={
                "session_id": str(s.id),
                "course_id": str(s.course_id),
                "kind": kind,
                "name": name,
                "size": len(data),
                "sha256": sha[:16],
                "scan_status": scan.status,
                "storage": provider,
            },
        )
    db.commit()
    return {"session_id": str(s.id), "files": [_session_file_out(r) for r in created]}


def _guess_file_kind(name: str, mime: str) -> str:
    """حدس نوع فایل از پسوند/mime وقتی kind صریح داده نشده است."""
    ext = name.lower().rsplit(".", 1)[-1] if "." in name else ""
    if ext in ("mp4", "webm", "m3u8", "mov") or mime.startswith("video/"):
        return SessionFileKind.VIDEO
    if ext in ("mp3", "m4a", "wav", "aac", "ogg") or mime.startswith("audio/"):
        return SessionFileKind.AUDIO
    if ext == "pdf" or mime == "application/pdf":
        return SessionFileKind.PDF
    if ext in ("vtt", "srt") or mime in ("text/vtt", "application/x-subrip"):
        return SessionFileKind.SUBTITLE
    return SessionFileKind.OTHER


@router.get("/courses/{course_id}/sessions/{session_id}/files")
def list_session_files(
    course_id: uuid.UUID,
    session_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """فهرست فایل‌های جلسه — فقط فراداده، با کنترل دسترسی هر بار."""
    s = _load_session_or_404(db, course_id, session_id)
    _manager_or_learner_access(db, s, user)
    rows = db.scalars(
        select(CourseSessionFile)
        .where(CourseSessionFile.session_id == s.id)
        .order_by(CourseSessionFile.sort_order, CourseSessionFile.created_at)
    ).all()
    return {"session_id": str(s.id), "files": [_session_file_out(r) for r in rows]}


@router.get("/session-files/{file_id}/download")
def download_session_file(
    file_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Response:
    """دانلود محتوای فایل جلسه — فقط از endpoint کنترل‌شدهٔ دسترسی."""
    f = db.get(CourseSessionFile, file_id)
    if f is None:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    s = db.get(CourseSession, f.session_id)
    if s is None:
        raise HTTPException(status_code=404, detail="جلسه یافت نشد")
    _manager_or_learner_access(db, s, user)
    if f.scan_status == "quarantined":
        # بند B39/SEC-03 سند: فایل قرنطینه‌شده دانلود نمی‌شود
        raise HTTPException(status_code=403, detail="فایل در قرنطینه است و قابل دانلود نیست")
    settings = get_settings()
    try:
        if f.storage == "s3":
            data = objstore.open_bytes(settings.upload_dir, "s3", f.storage_key, settings)
            return Response(
                content=data,
                media_type=f.mime,
                headers={
                    "Content-Disposition": f"attachment; filename*=UTF-8''{url_quote(f.original_name)}",
                },
            )
        path = fs.storage_path(settings.upload_dir, f.storage_key)
        return FileResponse(path, media_type=f.mime, filename=f.original_name)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="محتوای فایل در فضای ذخیره‌سازی یافت نشد")
    except Exception:
        raise HTTPException(status_code=502, detail="خواندن از سرویس ذخیره‌سازی ممکن نشد")


@router.get("/session-files/{file_id}/play")
def play_session_file_ticket(
    file_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """فاز ۱۰۸ — بلیت پخش کوتاه‌مدت برای ویدئو/صوت حجیم.

    دانلود کامل فایل به‌صورت blob در مرورگر برای ویدئوهای حجیم کُند و
    ناموفق است (بارگذاری کل فایل پیش از پخش + نبود seek و فشار حافظه).
    این endpoint پس از کنترل کامل دسترسی (همان قواعد دانلود)، یک URL
    امضاشدهٔ کوتاه‌مدت می‌دهد تا ``<video>`` مرورگر با درخواست‌های Range
    مستقیم و پخش فوری استریم کند.
    """
    f = db.get(CourseSessionFile, file_id)
    if f is None:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    s = db.get(CourseSession, f.session_id)
    if s is None:
        raise HTTPException(status_code=404, detail="جلسه یافت نشد")
    _manager_or_learner_access(db, s, user)
    if f.scan_status == "quarantined":
        raise HTTPException(status_code=403, detail="فایل در قرنطینه است و قابل پخش نیست")
    settings = get_settings()
    token, expires = fs.make_download_ticket(
        settings.auth_secret_key, str(f.id), str(user.id), settings.download_ticket_seconds
    )
    record_audit(
        db, action="academy.session_file.play_ticket", actor_user_id=user.id,
        entity_type="course_session_file", entity_id=str(f.id),
    )
    return {
        "url": f"/api/v1/academy/session-files/{f.id}/stream?ticket={url_quote(token)}",
        "expires_at": expires,
    }


@router.get("/session-files/{file_id}/stream")
def stream_session_file(
    file_id: uuid.UUID,
    ticket: str = Query(...),
    dl: int = Query(default=0),
    db: Session = Depends(get_db),
) -> Response:
    """فاز ۱۰۸ — استریم فایل جلسه فقط با بلیت امضاشده (بدون هدر Authorization).

    مناسب ``<video>/<audio>`` مرورگر: بستر local با FileResponse درخواست‌های
    Range را با 206 پاسخ می‌دهد → جابه‌جایی (seek) در ویدئوی حجیم بدون
    دانلود کامل. ``?dl=1`` فایل را به‌جای پخش دانلود می‌کند (attachment).
    """
    settings = get_settings()
    verified = fs.verify_download_ticket(settings.auth_secret_key, ticket)
    if verified is None:
        raise HTTPException(status_code=401, detail="بلیت پخش نامعتبر یا منقضی است")
    tid, _uid = verified
    if str(file_id) != tid:
        raise HTTPException(status_code=401, detail="بلیت متعلق به این فایل نیست")
    f = db.get(CourseSessionFile, file_id)
    if f is None:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    if f.scan_status == "quarantined":
        raise HTTPException(status_code=403, detail="فایل در قرنطینه است")
    disposition = "attachment" if dl else "inline"
    headers = {
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{url_quote(f.original_name)}",
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=3600",
    }
    try:
        if f.storage == "s3":
            data = objstore.open_bytes(settings.upload_dir, "s3", f.storage_key, settings)
            return Response(content=data, media_type=f.mime, headers=headers)
        path = fs.storage_path(settings.upload_dir, f.storage_key)
        return FileResponse(path, media_type=f.mime, headers=headers)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="محتوای فایل در فضای ذخیره‌سازی یافت نشد")
    except Exception:
        raise HTTPException(status_code=502, detail="خواندن از سرویس ذخیره‌سازی ممکن نشد")


class SessionFileUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=300)
    kind: str | None = None
    sort_order: int | None = Field(default=None, ge=0)


@router.patch("/session-files/{file_id}")
def update_session_file(
    file_id: uuid.UUID,
    payload: SessionFileUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*SESSION_FILE_MANAGE_ROLES)),
) -> dict:
    f = db.get(CourseSessionFile, file_id)
    if f is None:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    if payload.title is not None:
        f.title = payload.title.strip()[:300]
    if payload.kind is not None:
        if payload.kind not in SessionFileKind.ALL:
            raise HTTPException(status_code=422, detail="نوع فایل نامعتبر است")
        f.kind = payload.kind
    if payload.sort_order is not None:
        f.sort_order = int(payload.sort_order)
    record_audit(
        db,
        action="academy.session_file.update",
        actor_user_id=actor.id,
        entity_type="course_session_file",
        entity_id=str(f.id),
        detail={"title": f.title, "kind": f.kind, "sort_order": int(f.sort_order or 0)},
    )
    db.commit()
    return _session_file_out(f)


@router.delete("/session-files/{file_id}", status_code=204)
def delete_session_file(
    file_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*SESSION_FILE_MANAGE_ROLES)),
) -> Response:
    f = db.get(CourseSessionFile, file_id)
    if f is None:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    detail = {"name": f.original_name, "kind": f.kind, "storage": f.storage}
    # پاک‌سازی فیزیکی best-effort (فقط ذخیره‌ساز محلی؛ S3 حذف چرخهٔ عمر خود را دارد)
    if f.storage != "s3":
        try:
            os.remove(fs.storage_path(get_settings().upload_dir, f.storage_key))
        except Exception:
            pass
    db.delete(f)
    record_audit(
        db,
        action="academy.session_file.delete",
        actor_user_id=actor.id,
        entity_type="course_session_file",
        entity_id=str(file_id),
        detail=detail,
    )
    db.commit()
    return Response(status_code=204)
