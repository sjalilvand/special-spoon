"""فاز ۱۲۶ — ایجاد خودکار حساب کاربری مشاور (دستور کارفرما).

هر جا اطلاعات مشاور وارد می‌شود (ثبت دستی پنل، بارگذاری اکسل، سینک کارتابل
رزپرو) اگر حساب کاربری با این اطلاعات وجود نداشت، ساخته می‌شود و نقش «مشاور»
می‌گیرد. نشانهٔ یکتایی حساب به‌ترتیب از این‌ها آمده و حسابِ موجود «اتخاذ»
می‌شود (نقش اضافه و به پروندهٔ مشاور وصل می‌شود؛ رمز دست نمی‌خورد):

۱) کد ملی  ۲) موبایل کاری  ۳) کد مشاور

رمز اولیهٔ حساب جدید = موبایل کاری و در نبودش کد ملی (همان الگوی بارگذاری
اکسل شرکت رز در counselor_import).
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.people import Counselor
from app.models.user import Role, User, UserStatus


def _add_counselor_role(db: Session, u: User) -> None:
    role = db.get(Role, "COUNSELOR")
    if role is not None and all(r.code != role.code for r in u.roles):
        u.roles.append(role)


def ensure_counselor_account(db: Session, c: Counselor) -> User:
    """حساب متصل را برمی‌گرداند؛ در نبودش می‌سازد/اتخاذ می‌کند و به c وصل می‌کند.

    idempotent است — چند بار صدا زدن مشکلی نمی‌سازد. commit با caller.
    """
    # حساب متصل موجود: فقط نقش مشاور را مطمئن شو
    if c.user_id:
        u = db.get(User, c.user_id)
        if u is not None:
            _add_counselor_role(db, u)
            return u

    candidates: list[str] = []
    if c.national_id and c.national_id.strip():
        candidates.append(c.national_id.strip())
    if c.work_mobile and c.work_mobile.strip():
        candidates.append(c.work_mobile.strip())
    if c.counselor_code and c.counselor_code.strip():
        candidates.append(c.counselor_code.strip())

    # حساب موجود با هر نشانه → اتخاذ (الگوی فاز ۶۶ب بارگذاری اکسل)
    for cand in candidates:
        u0 = db.scalar(select(User).where(User.username == cand))
        if u0 is not None:
            if u0.display_name and u0.display_name.strip() in ("", "کاربر"):
                u0.display_name = f"{c.first_name or ''} {c.last_name or ''}".strip() or u0.display_name
            if c.work_mobile and not u0.mobile:
                u0.mobile = c.work_mobile
            _add_counselor_role(db, u0)
            c.user_id = u0.id
            return u0

    # هیچ حسابی نبود → با اولین نشانهٔ آزاد بساز
    username = candidates[0] if candidates else f"cr-{c.counselor_code}"
    password_raw = (c.work_mobile or c.national_id or username).strip()
    u = User(
        username=username,
        display_name=f"{c.first_name or ''} {c.last_name or ''}".strip() or username,
        status=UserStatus.ACTIVE,
        must_change_password=False,
        mobile=(c.work_mobile or None),
    )
    u.password_hash = hash_password(password_raw)
    _add_counselor_role(db, u)
    db.add(u)
    db.flush()
    c.user_id = u.id
    return u
