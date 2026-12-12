import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.config import get_settings
from app.core.security import create_access_token, generate_activation_token
from app.db.session import get_db
from app.models.org_contract import Organization
from app.models.user import ROLE_CODES, ActivationToken, AuthSession, Role, User, UserStatus
from app.schemas.user import ActivationTokenOut, ResetPasswordRequest, RolesUpdate, UserCreate, UserUpdate
from app.services import av_scan
from app.services import object_storage as objstore
from app.services.audit import record_audit
from app.services.image_sanitizer import strip_image_metadata

router = APIRouter(prefix="/users", tags=["users"])
settings = get_settings()


# فاز ۱۱۰ - پروفایل
AVATAR_MAX_BYTES = 5 * 1024 * 1024
AVATAR_MIMES = {"image/jpeg", "image/png", "image/webp"}
BIO_MAX_LEN = 600


def avatar_url_of(user: User) -> str | None:
    """نشانی تصویر پروفایل با نسخه (شکستن کش پس از هر بارگذاری)."""
    if not user.avatar_key:
        return None
    return f"/api/v2/chat/users/{user.id}/avatar?v={user.avatar_ver}"


def _user_out(db: Session, user: User) -> dict:
    org = db.get(Organization, user.organization_id) if user.organization_id else None
    return {
        "id": str(user.id),
        "username": user.username,
        "display_name": user.display_name,
        # فاز ۱۱۰: پروفایل
        "bio": user.bio,
        "avatar_url": avatar_url_of(user),
        "email": user.email,
        "mobile": user.mobile,
        "status": user.status,
        "must_change_password": user.must_change_password,
        "roles": sorted(r.code for r in user.roles),
        # فاز ۷۴: سازمان کاربر (برای ایزولاسیون دادهٔ سازمانی)
        "organization_id": str(user.organization_id) if user.organization_id else None,
        "organization_name": org.name if org else None,
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
        # فاز ۸۷: توکن موقت + شمارهٔ سریال
        "token_hours": user.token_hours,
        "serial_number": user.serial_number,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def _resolve_organization(db: Session, raw: str | None):
    """شناسهٔ سازمان را اعتبارسنجی و رکورد آن را برمی‌گرداند (None = بدون سازمان)."""
    if not raw:
        return None
    try:
        org_uuid = uuid.UUID(raw)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="شناسهٔ سازمان نامعتبر است") from exc
    org = db.get(Organization, org_uuid)
    if org is None:
        raise HTTPException(status_code=404, detail="سازمان یافت نشد")
    return org


def _validate_role_codes(codes: list[str]) -> None:
    unknown = [c for c in codes if c not in ROLE_CODES]
    if unknown:
        raise HTTPException(status_code=422, detail=f"نقش نامعتبر: {', '.join(unknown)}")


def _revoke_all_sessions(db: Session, user_id) -> None:
    now = datetime.now(timezone.utc)
    sessions = db.scalars(
        select(AuthSession).where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
    ).all()
    for s in sessions:
        s.revoked_at = now


def _validate_serial_unique(db: Session, serial: str | None, current_user_id) -> None:
    if not serial:
        return
    other = db.scalar(select(User).where(User.serial_number == serial))
    if other is not None and other.id != current_user_id:
        raise HTTPException(status_code=409, detail="این شمارهٔ سریال قبلاً به کاربر دیگری اختصاص یافته است")


@router.get("")
def list_users(
    search: str = Query(default="", max_length=100),
    page: int = Query(default=1, ge=1, le=1_000_000),
    page_size: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
    _actor: User = Depends(require_roles("SYSTEM_ADMIN")),
) -> dict:
    q = select(User)
    if search.strip():
        # فاز ۱۱۱ — جست‌وجو با موبایل/ایمیل هم ممکن می‌شود
        like = f"%{search.strip()}%"
        q = q.where(or_(
            User.username.ilike(like),
            User.display_name.ilike(like),
            User.mobile.ilike(like),
            User.email.ilike(like),
        ))
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    items = db.scalars(
        q.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {"items": [_user_out(db, u) for u in items], "total": total, "page": page, "page_size": page_size}


@router.post("", status_code=201)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SYSTEM_ADMIN")),
) -> dict:
    username = payload.username.strip().lower()
    if db.scalar(select(User).where(User.username == username)):
        raise HTTPException(status_code=409, detail="این نام کاربری قبلاً ثبت شده است")
    _validate_role_codes(payload.roles)

    user = User(
        username=username,
        display_name=payload.display_name.strip(),
        email=(payload.email or None),
        mobile=(payload.mobile or None),
        status=UserStatus.PENDING,
        must_change_password=True,
    )
    if payload.roles:
        roles = db.scalars(select(Role).where(Role.code.in_(payload.roles))).all()
        user.roles = list(roles)
    org = _resolve_organization(db, payload.organization_id)
    user.organization_id = org.id if org else None
    # فاز ۸۷: توکن موقت + سریال در زمان ساخت
    if payload.token_hours:
        user.token_hours = int(payload.token_hours)
    if payload.serial_number:
        _validate_serial_unique(db, payload.serial_number.strip(), None)
        user.serial_number = payload.serial_number.strip()
    db.add(user)
    db.commit()
    record_audit(
        db,
        action="user.created",
        actor_user_id=actor.id,
        entity_type="user",
        entity_id=str(user.id),
        detail={"username": username, "roles": payload.roles},
    )
    return _user_out(db, user)


# ---------------------------------------------------------------------------
# فاز ۱۱۰ — پروفایل خود کاربر (مشخصات + تصویر پروفایل)
# توجه: مسیرهای /me باید پیش از مسیرهای /{user_id} ثبت شوند تا «me» به‌عنوان
# شناسه تفسیر نشود.
# ---------------------------------------------------------------------------

class MyProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=120)
    bio: str | None = Field(default=None, max_length=BIO_MAX_LEN)
    # فاز ۱۲۰: تکمیل پروفایل توسط خود کاربر (متقاضی) — ایمیل اختیاری
    email: str | None = Field(default=None, max_length=255)


@router.get("/me")
def get_my_profile(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    return _user_out(db, actor)


@router.patch("/me")
def update_my_profile(
    payload: MyProfileUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """ویرایش مشخصات خود کاربر — نام نمایشی، معرفی کوتاه و ایمیل."""
    if payload.display_name is not None:
        actor.display_name = payload.display_name.strip()
    if payload.bio is not None:
        actor.bio = payload.bio.strip() or None
    if payload.email is not None:
        actor.email = payload.email.strip() or None
    db.commit()
    record_audit(
        db, action="user.profile_updated", actor_user_id=actor.id,
        entity_type="user", entity_id=str(actor.id),
        detail={"display_name": actor.display_name, "bio": bool(actor.bio),
                "email": bool(actor.email)},
    )
    return _user_out(db, actor)


@router.post("/me/avatar", status_code=201)
async def upload_my_avatar(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """بارگذاری تصویر پروفایل — فقط تصویر تا ۵ مگابایت با حذف فراداده + اسکن AV."""
    mime = (file.content_type or "application/octet-stream").split(";")[0].strip().lower()
    if mime not in AVATAR_MIMES:
        raise HTTPException(status_code=422, detail="فقط تصویر JPEG/PNG/WebP مجاز است")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="فایل خالی است")
    if len(data) > AVATAR_MAX_BYTES:
        raise HTTPException(status_code=413, detail="حجم تصویر بیش از ۵ مگابایت است")
    data, _ = strip_image_metadata(data, mime)
    scan = av_scan.scan_bytes("avatar", mime, data, list(AVATAR_MIMES))
    if scan.status == "quarantined":
        raise HTTPException(status_code=422, detail="تصویر مشکوک تشخیص داده شد و ذخیره نشد (اسکن امنیتی)")
    settings = get_settings()
    provider, key, _sha, _fb = objstore.store(data, settings)
    actor.avatar_key = key
    actor.avatar_provider = provider
    actor.avatar_mime = mime
    actor.avatar_bytes = len(data)
    actor.avatar_ver = (actor.avatar_ver or 0) + 1
    db.commit()
    record_audit(
        db, action="user.avatar_updated", actor_user_id=actor.id,
        entity_type="user", entity_id=str(actor.id),
        detail={"mime": mime, "size": len(data), "provider": provider},
    )
    return _user_out(db, actor)


@router.delete("/me/avatar", status_code=204)
def delete_my_avatar(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> Response:
    actor.avatar_key = None
    actor.avatar_provider = None
    actor.avatar_mime = None
    actor.avatar_bytes = None
    actor.avatar_ver = (actor.avatar_ver or 0) + 1
    db.commit()
    return Response(status_code=204)


@router.patch("/{user_id}")
def update_user(
    user_id: uuid.UUID,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SYSTEM_ADMIN")),
) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="کاربر یافت نشد")

    changed: list[str] = []
    if payload.display_name is not None:
        user.display_name = payload.display_name.strip()
        changed.append("display_name")
    if payload.email is not None:
        user.email = payload.email or None
        changed.append("email")
    if payload.mobile is not None:
        user.mobile = payload.mobile or None
        changed.append("mobile")
    # فاز ۷۴: انتساب سازمان (None = بدون تغییر؛ "" = حذف انتساب)
    if payload.organization_id is not None:
        org = _resolve_organization(db, payload.organization_id.strip())
        user.organization_id = org.id if org else None
        changed.append("organization_id")
    if payload.status is not None:
        if payload.status not in (UserStatus.ACTIVE, UserStatus.DISABLED, UserStatus.PENDING):
            raise HTTPException(status_code=422, detail="وضعیت نامعتبر است")
        if payload.status != user.status:
            user.status = payload.status
            user.auth_version += 1  # ابطال نشست‌ها - بند ۴.۲ سند
            _revoke_all_sessions(db, user.id)
            changed.append("status")
    # فاز ۸۷: عمر توکن (None = بدون تغییر؛ ۰ = دائمی؛ >۰ = ساعت)
    if payload.token_hours is not None:
        user.token_hours = int(payload.token_hours) if payload.token_hours > 0 else None
        user.auth_version += 1  # توکن‌های موجود با عمر قبلی باطل شوند
        _revoke_all_sessions(db, user.id)
        changed.append("token_hours")
    # فاز ۸۷: شمارهٔ سریال (None = بدون تغییر؛ "" = حذف)
    if payload.serial_number is not None:
        serial = payload.serial_number.strip() or None
        _validate_serial_unique(db, serial, user.id)
        user.serial_number = serial
        changed.append("serial_number")

    db.commit()
    record_audit(
        db, action="user.updated", actor_user_id=actor.id,
        entity_type="user", entity_id=str(user.id), detail={"changed": changed},
    )
    return _user_out(db, user)


@router.put("/{user_id}/roles")
def set_roles(
    user_id: uuid.UUID,
    payload: RolesUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SYSTEM_ADMIN")),
) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="کاربر یافت نشد")
    _validate_role_codes(payload.roles)

    roles = db.scalars(select(Role).where(Role.code.in_(payload.roles))).all()
    user.roles = list(roles)
    user.auth_version += 1  # تغییر حساس نقش → ابطال نشست‌ها
    _revoke_all_sessions(db, user.id)
    db.commit()
    record_audit(
        db, action="user.roles_changed", actor_user_id=actor.id,
        entity_type="user", entity_id=str(user.id), detail={"roles": payload.roles},
    )
    return _user_out(db, user)


@router.post("/{user_id}/activation-token", response_model=ActivationTokenOut)
def create_activation(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SYSTEM_ADMIN")),
) -> ActivationTokenOut:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="کاربر یافت نشد")

    raw, token_hash = generate_activation_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.activation_token_expire_hours)
    db.add(ActivationToken(user_id=user.id, token_hash=token_hash, expires_at=expires_at))
    db.commit()
    record_audit(
        db, action="user.activation_token_created", actor_user_id=actor.id,
        entity_type="user", entity_id=str(user.id),
    )
    return ActivationTokenOut(token=raw, expires_at=expires_at)


# ---------------------------------------------------------------------------
# فاز ۵۲ - بازنشانی رمز توسط مدیر (رفع مشکل «create_admin روی کاربر موجود
# رمز را عوض نمی‌کند») + لیست کاربران فعال برای چت/دعوت به مشاوره
# ---------------------------------------------------------------------------
@router.post("/{user_id}/reset-password")
def reset_password(
    user_id: uuid.UUID,
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SYSTEM_ADMIN")),
) -> dict:
    from app.core.security import hash_password

    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="کاربر یافت نشد")
    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = bool(payload.must_change_password)
    user.auth_version += 1  # ابطال نشست‌های قبلی - بند ۴.۲
    _revoke_all_sessions(db, user.id)
    db.commit()
    record_audit(
        db, action="user.password_reset", actor_user_id=actor.id,
        entity_type="user", entity_id=str(user.id),
    )
    return {"ok": True, "username": user.username}


# ---------------------------------------------------------------------------
# فاز ۶۰ - ورود مدیر با هویت کاربر (impersonation):
# «وقتی کارتابل را می‌زنم انگار با یوزر طرف مقابل وارد شوم و همهٔ بخش‌ها را ببینم»
# - توکن دسترسی مستقل برای کاربر هدف با انقضای طولانی صادر می‌شود؛
# - هیچ AuthSession/کوکی refresh برای کاربر ساخته نمی‌شود → نشست refresh مدیر
#   دست‌نخورده می‌ماند و خروج از حالت مشاهده بدون ورود مجدد ممکن است؛
# - توکن با همان ``auth_version`` کاربر صادر می‌شود → تغییر نقش/رمز توسط مدیر
#   به‌طور خودکار توکن مشاهده را هم باطل می‌کند؛
# - کل عمل در audit ثبت می‌شود (user.impersonate)؛
# - کاربر هدف باید ACTIVE باشد (غیرفعال/در انتظار مجاز نیست).
# ---------------------------------------------------------------------------
@router.post("/{user_id}/impersonate")
def impersonate_user(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles("SYSTEM_ADMIN")),
) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="کاربر یافت نشد")
    if user.id == actor.id:
        raise HTTPException(status_code=400, detail="شما اکنون با همین حساب وارد شده‌اید")
    if user.status == UserStatus.DISABLED:
        raise HTTPException(status_code=400, detail="حساب غیرفعال قابل مشاهده نیست")
    if user.status == UserStatus.PENDING:
        raise HTTPException(status_code=400, detail="حساب هنوز فعال‌سازی نشده است")

    minutes = settings.impersonation_token_expire_minutes
    token = create_access_token(
        user_id=str(user.id), auth_version=user.auth_version, expires_minutes=minutes,
    )
    record_audit(
        db, action="user.impersonate", actor_user_id=actor.id,
        entity_type="user", entity_id=str(user.id),
        detail={"username": user.username, "expires_in_minutes": minutes},
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in_minutes": minutes,
        "user": _user_out(db, user),
    }


@router.get("/directory")
def chat_directory(
    search: str = Query(default="", max_length=100),
    db: Session = Depends(get_db),
    actor: User = Depends(require_roles(*ROLE_CODES.keys())),
) -> dict:
    """فهرست حساب‌های فعال برای شروع گفتگو/دعوت — همهٔ کاربران فعال سامانه.

    برای حفظ حریم، فقط نام/نام نمایشی/نقش برمی‌گردد (بدون ایمیل/موبایل).
    """
    like = f"%{search.strip()}%"
    q = select(User).where(User.status == UserStatus.ACTIVE, User.id != actor.id)
    if search.strip():
        # فاز ۱۱۱ — جست‌وجو در نام کاربری، نام نمایشی، موبایل و ایمیل
        q = q.where(or_(
            User.username.ilike(like),
            User.display_name.ilike(like),
            User.mobile.ilike(like),
            User.email.ilike(like),
        ))
    # فاز ۱۱۱ — سقف ۵۰ ناکافی بود (گزارش: «اسامی همه کاربران نمی‌آد»)؛
    # اکنون تا ۵۰۰ حساب فعال + شمارندهٔ کل برای رابط کاربری.
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = db.scalars(q.order_by(User.display_name).limit(500)).all()
    return {
        "total": total,
        "items": [
            {
                "id": str(u.id),
                "username": u.username,
                "display_name": u.display_name,
                "roles": sorted(r.code for r in u.roles),
                "avatar_url": avatar_url_of(u),
            }
            for u in rows
        ]
    }
