"""بازنشانی رمز یک کاربر - استفاده: python reset_user_password.py --username admin --password XXXX"""
import argparse, sys
from sqlalchemy import select
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.user import User, UserStatus

def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("--username", required=True)
    p.add_argument("--password", required=True)
    a = p.parse_args()
    u = a.username.strip().lower()
    if len(a.password) < 10:
        print("[err] password must be >= 10 chars", file=sys.stderr); return 1
    db = SessionLocal()
    try:
        user = db.scalar(select(User).where(User.username == u))
        if user is None:
            print(f"[err] user '{u}' not found", file=sys.stderr); return 1
        user.password_hash = hash_password(a.password)
        user.status = UserStatus.ACTIVE
        user.must_change_password = False
        if hasattr(user, "auth_version"):
            user.auth_version = (user.auth_version or 0) + 1
        db.commit()
        print(f"[OK] password reset for '{u}' (ACTIVE, must_change_password=False)")
        return 0
    finally:
        db.close()

if __name__ == "__main__":
    sys.exit(main())