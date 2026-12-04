"""فاز ۱۰۰ موج ۵ - SEC-004 پشتیبانی: ثبت موبایل + تغییر رمز اولیهٔ مشاوران.

گزارش شکاف سند (ماژول ۱۵ — عملیاتی): مشاورانی که در seed بدون شماره موبایل
وارد شده‌اند، رمز اولیه‌شان «کد ملی» است و ریسک امنیتی پذیرش دارد. این ابزار:
۱) موبایل کاربر را (با نرمال‌سازی) ثبت/به‌روز می‌کند — پیش‌نیاز ورود پیامکی؛
۲) در صورت خواست، رمز را با رمز تصادفی قوی بازنشانی می‌کند و همهٔ نشست‌های
   فعال را ابطال می‌کند (must_change_password=True — تغییر در اولین ورود).

اجرا (روی سرور):
  C:\\rosepsy\\runtime\\venv\\Scripts\\python.exe set_counselor_mobile.py \
      --national-id 0311476031 --mobile 09121234567 --reset-password

  # یا با نام کاربری و رمز مشخص (به‌جای تصادفی):
  python set_counselor_mobile.py --username counselor_x --mobile 09121234567 --password 'رمز قوی'
"""
import argparse
import sys
from datetime import datetime, timezone

from sqlalchemy import select

from app.core.security import generate_random_password, hash_password
from app.db.session import SessionLocal
from app.models.people import Counselor
from app.models.user import AuthSession, User
from app.services.otp import is_valid_mobile, normalize_mobile


def _revoke_sessions(db, user_id) -> int:
    now = datetime.now(timezone.utc)
    rows = db.scalars(
        select(AuthSession).where(AuthSession.user_id == user_id, AuthSession.revoked_at.is_(None))
    ).all()
    for s in rows:
        s.revoked_at = now
    return len(rows)


def main() -> int:
    parser = argparse.ArgumentParser(description="ثبت موبایل و بازنشانی رمز مشاور (SEC-004)")
    parser.add_argument("--username", help="نام کاربری کاربر مشاور")
    parser.add_argument("--national-id", help="کد ملی مشاور (فهرست هشدار seed)")
    parser.add_argument("--mobile", required=True, help="شماره موبایل جدید")
    parser.add_argument("--password", help="رمز جدید مشخص (اختیاری)")
    parser.add_argument("--reset-password", action="store_true",
                        help="بازنشانی رمز با رمز تصادفی قوی (در صورت نبود --password)")
    args = parser.parse_args()

    mobile = normalize_mobile(args.mobile)
    if not is_valid_mobile(mobile):
        print(f"[خطا] موبایل نامعتبر است: {args.mobile}", file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        user: User | None = None
        if args.username:
            user = db.scalar(select(User).where(User.username == args.username.strip().lower()))
        elif args.national_id:
            c = db.scalar(select(Counselor).where(Counselor.national_id == args.national_id.strip()))
            if c is None:
                print(f"[خطا] مشاوری با کد ملی {args.national_id} یافت نشد.", file=sys.stderr)
                return 1
            user = db.get(User, c.user_id) if c.user_id else None
        else:
            print("[خطا] یکی از --username یا --national-id لازم است.", file=sys.stderr)
            return 1
        if user is None:
            print("[خطا] کاربر متصل به این مشاور یافت نشد.", file=sys.stderr)
            return 1

        old_mobile = user.mobile
        user.mobile = mobile
        new_password: str | None = None
        revoked = 0
        if args.reset_password or args.password:
            new_password = args.password or generate_random_password()
            user.password_hash = hash_password(new_password)
            user.must_change_password = True
            user.status = "active"
            user.auth_version = (user.auth_version or 0) + 1
            revoked = _revoke_sessions(db, user.id)
        db.commit()

        print("=" * 56)
        print(f"  کاربر        : {user.username} ({user.display_name})")
        print(f"  موبایل       : {old_mobile or '—'} → {mobile}")
        if new_password:
            print(f"  رمز جدید     : {new_password}")
            print(f"  نشست‌های ابطال‌شده: {revoked} (تغییر رمز در اولین ورود الزامی است)")
        else:
            print("  رمز          : بدون تغییر")
        print("=" * 56)
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
