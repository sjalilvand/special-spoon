"""فاز ۱۲۰ — ساخت خودکار حساب کاربری متقاضی پس از پرداخت موفق رزرو آنلاین.

درخواست کارفرما: وقتی متقاضی در سایت پرداخت را با موفقیت انجام می‌دهد، بلافاصله
یک حساب کاربری با نقش «متقاضی» (APPLICANT) برایش ساخته شود تا بتواند وارد پنل
شود و پروفایل خود را تکمیل کند — بدون انتظار برای تبدیل دستی پذیرش (فاز ۱۱۵).

قراردادها:
- نام کاربری = شمارهٔ موبایلی که متقاضی در فرم رزرو وارد کرده (هم‌الگو با
  تبدیل پذیرش در staff_site)؛ اگر گرفته باشد، پسوند ``.app`` تا ``.app9``.
- وضعیت حساب تازه = ACTIVE با ``must_change_password=True`` و رمز اولیهٔ
  تصادفی؛ رمز فقط یک بار در URL بازگشت از درگاه به خود متقاضی نمایش داده
  می‌شود (جفت شناسهٔ درخواست + توکنِ رزرو، که فقط به پرداخت‌کننده داده می‌شود).
- حساب موجود با نقش APPLICANT: تکرار پرداخت حساب جدید نمی‌سازد؛ اگر حساب در
  انتظار فعال‌سازی باشد، پرداختِ موفقِ همان موبایل آن را فعال می‌کند و رمز
  اولیهٔ تازه می‌گیرد (هویتِ همان موبایل دوباره اثبات شده است).
- هر خطا هرگز جریان پرداخت را شکست نمی‌دهد (همان سپر _notify_payment):
  ساخت حساب داخل SAVEPOINT انجام می‌شود تا تراکنش اصلی دست‌نخورده بماند.
"""
from __future__ import annotations

import secrets
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.consultation import ConsultationRequest
from app.models.people import Applicant
from app.models.user import Role, User, UserStatus
from app.services.audit import record_audit

# الفبای رمز اولیه — بدون نویسه‌های گمراه‌کننده (0/O, 1/l/I)
_PW_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"


def _new_initial_password() -> str:
    return "".join(secrets.choice(_PW_ALPHABET) for _ in range(10))


def _pick_username(db: Session, base: str) -> str:
    """نام کاربری آزاد بر پایهٔ موبایل؛ گرفته بود → پسوند .app تا .app9."""
    if db.scalar(select(User.id).where(User.username == base)) is None:
        return base
    for i in range(1, 10):
        cand = f"{base}.app{i}" if i > 1 else f"{base}.app"
        if db.scalar(select(User.id).where(User.username == cand)) is None:
            return cand
    return f"{base}.{uuid.uuid4().hex[:6]}"


def _has_applicant_role(user: User) -> bool:
    return any(r.code == "APPLICANT" for r in user.roles)


def ensure_for_paid_request(db: Session, cr: ConsultationRequest) -> dict:
    """ساخت/اتصال حساب متقاضی برای رزرو پرداخت‌شده — فقط یک بار برای هر رزرو.

    خروجی: {"created": bool, "username": str | None, "initial_password": str | None}
    هرگز استثنا پرتاب نمی‌کند؛ خطا فقط در audit ثبت می‌شود.
    """
    mobile = (cr.mobile or "").strip()
    if not mobile:
        return {"created": False, "username": None, "initial_password": None}
    full_name = (cr.full_name or "").strip() or mobile
    try:
        with db.begin_nested():  # SAVEPOINT — شکستِ ساخت، تراکنش پرداخت را نمی‌شکند
            # ۱) رکورد متقاضی (people.Applicant) — هم‌الگو با تبدیل پذیرش
            applicant = db.scalar(select(Applicant).where(Applicant.mobile == mobile))
            if applicant is None:
                parts = full_name.split(" ", 1)
                # record_source فقط 'manual'/'excel' (بند ck_applicants_source)؛
                # کانال «پرداخت آنلاین سایت» در audit ثبت می‌شود
                applicant = Applicant(
                    first_name=parts[0] if parts else full_name,
                    last_name=parts[1] if len(parts) > 1 else "—",
                    mobile=mobile,
                    status="active",
                    record_source="manual",
                )
                db.add(applicant)
                db.flush()

            # ۲) حساب کاربری — ترتیب: اتصال‌شده → حساب فاز ۶۹ (adopt) → ساخت تازه
            #    فاز ۶۹ هنگام ثبت رزرو برای مالکیت سفارش، حسابی با username=موبایل
            #    می‌سازد (بدون نقش و بدون رمز؛ ورود با OTP) — همان متقاضی است؛
            #    اینجا به آن نقش APPLICANT و رمز اولیه داده می‌شود.
            initial_password: str | None = None
            user: User | None = None
            if applicant.user_id is not None:
                user = db.get(User, applicant.user_id)
            if user is None:
                user = db.scalar(select(User).where(User.username == mobile.strip().lower()))
            adopt_booking_user = (
                user is not None
                and len(user.roles) == 0
                and user.password_hash is None
            )
            if user is not None and not adopt_booking_user and not _has_applicant_role(user):
                user = None  # نام کاربری متعلق به کارمند/سایر نقش است → پسوند جدا

            if user is None:
                user = User(
                    username=_pick_username(db, mobile.strip().lower()),
                    display_name=full_name,
                    mobile=mobile,
                    status=UserStatus.ACTIVE,
                    must_change_password=True,
                    organization_id=applicant.organization_id,
                )
                pw = _new_initial_password()
                user.password_hash = hash_password(pw)
                initial_password = pw
                user.roles.append(db.get(Role, "APPLICANT"))
                db.add(user)
                db.flush()
                user_id = user.id
                created = True
            else:
                user_id = user.id
                created = False
                if adopt_booking_user:
                    # حسابِ مالکیت سفارشِ فاز ۶۹ → ارتقا به حساب کامل متقاضی؛
                    # تا حالا رمزی نداشته → رمز اولیهٔ تازه صادر می‌شود
                    if (full_name and full_name != mobile) or not user.display_name:
                        user.display_name = full_name
                    user.roles.append(db.get(Role, "APPLICANT"))
                    pw = _new_initial_password()
                    user.password_hash = hash_password(pw)
                    initial_password = pw
                    user.must_change_password = True
                elif user.status == UserStatus.PENDING:
                    # حسابِ پیش‌ساختهٔ فاز ۱۱۵ (در انتظار فعال‌سازی) — پرداخت موفق
                    # همان موبایل = اثبات هویت؛ فعال + رمز اولیهٔ تازه
                    user.status = UserStatus.ACTIVE
                    pw = _new_initial_password()
                    user.password_hash = hash_password(pw)
                    initial_password = pw
                    user.must_change_password = True
                if user.mobile is None:
                    user.mobile = mobile
                if applicant.organization_id is not None:
                    user.organization_id = applicant.organization_id
                db.flush()

            if applicant.user_id is None:
                applicant.user_id = user_id
            db.flush()
            username_out = db.get(User, user_id).username
    except Exception:
        import logging

        logging.getLogger("rosepsy.applicant_account").warning(
            "ساخت خودکار حساب متقاضی برای رزرو %s ناموفق بود؛ جریان پرداخت سالم ادامه می‌یابد",
            cr.id,
        )
        try:
            record_audit(
                db, action="applicant.auto_account_failed", actor_user_id=None,
                entity_type="consultation_request", entity_id=str(cr.id),
            )
        except Exception:
            pass
        return {"created": False, "username": None, "initial_password": None}

    record_audit(
        db,
        action=("applicant.auto_account_created" if created else "applicant.auto_account_adopted"),
        actor_user_id=None, entity_type="user", entity_id=str(user_id),
        detail={"mobile": mobile, "consultation_request_id": str(cr.id)},
    )
    return {"created": created, "username": username_out, "initial_password": initial_password}
