"""فاز ۱۱۱ — فهرست کامل کاربران در گفتگو + ورود SSO بدون ایمیل + مشخصات کامل کاربران.

گزارش کاربر:
1) «در گفتگو اسامی همه کاربران نمیاد» → دایرکتوری چت سقف ۵۰ داشت؛ اکنون ۵۰۰
   + شمارندهٔ کل + جست‌وجو در موبایل/ایمیل.
2) «بعضی کاربران SSO با خطا مواجه می‌شوند» → توکن‌های رز هاب بدون ایمیل با
   ۴۲۲ رد می‌شدند؛ اکنون شناسایی با کد ملی (پروندهٔ مشاور) و موبایل هم انجام
   می‌شود و ایمیل دیگر الزامی نیست.
3) صفحهٔ کاربران → جست‌وجو با موبایل/ایمیل + ستون‌های ایمیل/موبایل (UI).
"""
from datetime import datetime, timezone

import jwt as pyjwt
import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.people import Counselor
from app.models.user import User

settings = get_settings()

API = "/api/v1"


def _hub_token(**overrides) -> str:
    """توکن رز هاب با همان قواعد امضا (HS256/clientSecret)."""
    claims = {
        "iss": "rose-hub",
        "aud": settings.rose_hub_client_id,
        "sub": "test-hub-user-111",
        "email": "user111@rose.ir",
        "name": "کاربر آزمون ۱۱۱",
        "role": "THERAPIST",
        "nationalId": "1110009999",
        "mobile": "09120000111",
        "scope": "sso-launch",
    }
    claims.update(overrides)
    return pyjwt.encode(claims, settings.rose_hub_client_secret, algorithm="HS256")


def _seed_active_users(db, count: int, prefix: str) -> list[User]:
    rows = []
    for i in range(count):
        # created_at قدیمی — تا ترتیب «جدیدترین‌ها» (صفحهٔ اول کاربران که
        # تست فاز ۳۱ به آن وابسته است) به‌هم نریزد
        u = User(
            username=f"{prefix}{i:03d}",
            display_name=f"کاربر دایرکتوری {prefix}{i:03d}",
            status="active",
            created_at=datetime(2020, 1, 1, tzinfo=timezone.utc),
        )
        db.add(u)
        rows.append(u)
    db.commit()
    return rows


def test_directory_includes_all_active_users(client, env):
    db = SessionLocal()
    try:
        _seed_active_users(db, 55, "diru")
    finally:
        db.close()
    admin = login(client, "t_admin")
    r = client.get(f"{API}/users/directory", headers=bearer(admin))
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["total"] >= 55, body.get("total")
    assert len(body["items"]) >= 55, len(body["items"])


def test_directory_search_by_mobile_and_email(client, env):
    db = SessionLocal()
    try:
        u = User(
            username="dirphone",
            display_name="کاربر موبایلی",
            mobile="09123456789",
            email="dirphone@rose.ir",
            status="active",
            created_at=datetime(2020, 1, 1, tzinfo=timezone.utc),
        )
        db.add(u)
        db.commit()
    finally:
        db.close()
    admin = login(client, "t_admin")
    r = client.get(f"{API}/users/directory", params={"search": "09123456789"}, headers=bearer(admin))
    assert r.status_code == 200
    assert any(it["username"] == "dirphone" for it in r.json()["items"])
    r = client.get(f"{API}/users/directory", params={"search": "dirphone@rose.ir"}, headers=bearer(admin))
    assert any(it["username"] == "dirphone" for it in r.json()["items"])


def test_sso_without_email_uses_mobile(client, env):
    """توکن بدون ایمیل ولی با موبایل → ورود موفق + ورود دوم همان حساب (بدون تکرار)."""
    token = _hub_token(email="", sub="hub-mobile-only")
    r = client.get(f"{API}/auth/rose-sso", params={"sso_token": token}, follow_redirects=False)
    assert r.status_code == 303, r.text

    # نشست از مسیر API: access_token بگیریم و حساب را بررسی کنیم
    r2 = client.post(f"{API}/auth/rose-sso", json={"token": token})
    assert r2.status_code == 200, r2.text
    me = client.get(f"{API}/users/me", headers=bearer(r2.json()["access_token"]))
    assert me.status_code == 200, me.text
    first_id = me.json()["id"]
    assert me.json()["mobile"] == "09120000111"
    assert me.json()["display_name"] == "کاربر آزمون ۱۱۱"

    # ورود دوباره → همان حساب، بدون ساخت تکراری
    r3 = client.post(f"{API}/auth/rose-sso", json={"token": token})
    me3 = client.get(f"{API}/users/me", headers=bearer(r3.json()["access_token"]))
    assert me3.json()["id"] == first_id


def test_sso_without_email_links_existing_counselor_user(client, env):
    """توکن فقط با کد ملی → حسابِ پروندهٔ مشاورِ همان کد ملی شناسایی می‌شود."""
    db = SessionLocal()
    try:
        user = User(username="counselor_nid111", display_name="مشاور با کد ملی", status="active", created_at=datetime(2020, 1, 1, tzinfo=timezone.utc))
        db.add(user)
        db.flush()
        counselor = Counselor(
            counselor_code="C-8880007777",
            first_name="مشاور",
            last_name="کدملتی",
            national_id="8880007777",
            status="active",
            user_id=user.id,
        )
        db.add(counselor)
        db.commit()
        target_id = str(user.id)
    finally:
        db.close()

    token = _hub_token(email="", mobile="", nationalId="8880007777", name="مشاور کدملتی")
    r = client.post(f"{API}/auth/rose-sso", json={"token": token})
    assert r.status_code == 200, r.text
    me = client.get(f"{API}/users/me", headers=bearer(r.json()["access_token"]))
    assert me.status_code == 200, me.text
    assert me.json()["id"] == target_id


def test_sso_without_any_identifier_rejected(client, env):
    token = _hub_token(email="", mobile="", nationalId="")
    r = client.post(f"{API}/auth/rose-sso", json={"token": token})
    assert r.status_code == 422
    assert "ایمیل/موبایل/کد ملی" in r.json()["detail"]


def test_users_list_search_by_mobile(client, env):
    db = SessionLocal()
    try:
        db.add(User(username="listphone", display_name="جست‌وجوی موبایل", mobile="09350001122", status="active", created_at=datetime(2020, 1, 1, tzinfo=timezone.utc)))
        db.commit()
    finally:
        db.close()
    admin = login(client, "t_admin")
    r = client.get(f"{API}/users", params={"search": "09350001122"}, headers=bearer(admin))
    assert r.status_code == 200
    assert any(it["username"] == "listphone" for it in r.json()["items"])
    # مشخصات کامل در همهٔ صفحات: ایمیل/موبایل در پاسخ هست
    row = next(it for it in r.json()["items"] if it["username"] == "listphone")
    assert row["mobile"] == "09350001122"


from conftest import bearer, login  # noqa: E402
