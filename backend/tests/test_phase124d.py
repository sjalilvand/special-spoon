"""فاز ۱۲۴d — رگرسیون اشکال «834 مشاور غیرفعال در هر استقرار»:

1) seed فهرست‌جایگزین، مشاوران بارگذاری کاربر (record_source='excel') را
   غیرفعال نمی‌کند و حسابشان را نمی‌بندد؛ رسمی‌های خارج از فهرست مثل قبل
2) ایمپورت اکسل و ساخت دستی، رکورد را 'excel' ثبت می‌کنند
3) PATCH فعال‌سازی، حساب DISABLED را هم فعال می‌کند + فیلد license_verified
4) اندپوینت فعال‌سازی گروهی bulk-status
5) اسکریپت ترمیم، غیرفعال‌شده‌ها را با مجوز تأییدشده بازیابی می‌کند
6) مشاور excel با مجوز تأییدشده در فهرست قابل رزرو عمومی می‌آید (B05)
"""
import uuid

import sqlalchemy as sa

from app.models.people import Counselor
from app.models.user import User, UserStatus
from app.core.security import hash_password

# هلپرها محلی تعریف می‌شوند (نه import از tests.conftest) تا بدنهٔ conftest
# دوبار اجرا نشود — اجرای دوم با DATABASE_URL=rosepsy_test به ObjectInUse می‌خورد
API = "/api/v1"
PASSWORD = "TestPass!1234"


def login(client, username, password=PASSWORD):
    r = client.post(f"{API}/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, f"login {username}: {r.status_code} {r.text[:150]}"
    return r.json()["access_token"]


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def _mk_counselor(db, *, nid, status="active", source="excel", verified=False,
                  username=None, user_status=UserStatus.ACTIVE):
    uname = username or nid
    u = User(username=uname, display_name=f"مشاور {nid}", mobile=uname,
             password_hash=hash_password(PASSWORD), status=user_status,
             must_change_password=False)
    db.add(u)
    db.flush()
    c = Counselor(counselor_code=f"C-{nid}", first_name="آزمون", last_name=f"۱۲۴d-{nid[-4:]}",
                  national_id=nid, status=status, record_source=source,
                  license_verified=verified, user_id=u.id)
    db.add(c)
    db.commit()
    return c, u


def test_seed_keeps_excel_counselors_active(client, env):
    """اشکال اصلی: seed نباید ایمپورتی‌ها را غیرفعال کند؛ رسمیِ خارج از فهرست می‌شود."""
    from seed_rose_data import seed_counselors

    db = env["db"]
    c_imp, u_imp = _mk_counselor(db, nid="10990000001", source="excel", user_status=UserStatus.DISABLED)
    c_off, _ = _mk_counselor(db, nid="10990000002", source="official")

    try:
        stats = seed_counselors(db)

        db.expire_all()
        db.refresh(c_imp); db.refresh(u_imp); db.refresh(c_off)
        assert c_imp.status == "active", "فاز ۱۲۴d — رکورد کاربر-بارگذاری نباید غیرفعال شود"
        assert u_imp.status == UserStatus.DISABLED, "حساب رکورد excel هم نباید دست بخورد"
        assert c_off.status == "inactive", "رسمیِ خارج از فهرست مثل قبل غیرفعال می‌شود"
        assert not any(n == "10990000001" for n in stats["deactivated"])
    finally:
        # دیتابیس env، session-scoped است — اثرات جانبی seed (غیرفعال‌سازی
        # مشاوران سایر تست‌ها، شعبه‌ها و استان‌ها) با rollback پاک می‌شود تا
        # فازهای بعدی مجموعه تغییری در داده‌شان نبینند
        db.rollback()
        db.expire_all()


def test_import_marks_excel_source(client, env):
    from app.services import counselor_import as ci

    db = env["db"]
    rows = [{
        "row_number": 2, "has_formula": False, "formula_cols": [],
        "values": {
            "نام و نام خانوادگی": "مشاور ایمپورتی ۱۲۴d", "کد ملی": "1099000033",
            "شماره تماس": "09129990003", "مدرک تحصیلی": "کارشناسی ارشد",
            "پروانه اشتغال": "", "کد استانها": "08", "استان": None,
            "رتبه حرفه ای": "", "شماره قرارداد": "", "کد تفضیلی شخص": "",
            "شماره شباء بانکی": "",
        },
    }]
    res = ci.validate_and_upsert(db, rows, env["admin"])
    assert res.get("created", 0) >= 1, res
    db.flush()  # همگامی flush پیش از کوئری ORM
    c = db.scalar(sa.select(Counselor).where(Counselor.national_id == "1099000033"))
    assert c is not None, "ایمپورت باید مشاور بسازد"
    assert c.record_source == "excel", "فاز ۱۲۴d — رکورد ایمپورت باید excel باشد"


def test_patch_activation_reenables_user_and_license_flag(client, env):
    db = env["db"]
    c, u = _mk_counselor(db, nid="10990000004", status="inactive",
                         user_status=UserStatus.DISABLED)
    h = bearer(login(client, "t_admin"))
    r = client.patch(f"{API}/counselors/{c.id}", headers=h, json={
        "status": "active", "license_verified": True})
    assert r.status_code == 200, r.text
    db.expire_all()
    db.refresh(c); db.refresh(u)
    assert c.status == "active" and c.license_verified is True
    assert u.status == UserStatus.ACTIVE, "فاز ۱۲۴d — فعال‌سازی مشاور حساب DISABLED را باز می‌کند"


def test_bulk_status_endpoint(client, env):
    db = env["db"]
    c1, u1 = _mk_counselor(db, nid="10990000005", status="inactive", user_status=UserStatus.DISABLED)
    c2, _ = _mk_counselor(db, nid="10990000006", status="inactive")
    h = bearer(login(client, "t_admin"))
    r = client.post(f"{API}/counselors/bulk-status", headers=h, json={
        "counselor_ids": [str(c1.id), str(c2.id)],
        "status": "active", "license_verified": True})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["updated"] == 2 and body["users_reenabled"] == 1
    db.expire_all()
    db.refresh(c1); db.refresh(c2)
    assert c1.status == "active" and c1.license_verified and c2.status == "active"
    assert u1.status == UserStatus.ACTIVE


def test_repair_script_reactivates_and_lists(client, env):
    from repair_imported_counselors import repair

    db = env["db"]
    c, u = _mk_counselor(db, nid="10990000007", status="inactive", user_status=UserStatus.DISABLED)
    res = repair(db, verify_licenses=True)
    db.commit()
    db.expire_all()
    db.refresh(c); db.refresh(u)
    assert c.status == "active" and c.license_verified is True
    assert u.status == UserStatus.ACTIVE
    assert f"{c.first_name} {c.last_name}".strip() in res["reactivated"]


def test_verified_imported_counselor_in_public_list(client, env):
    """پازل «1000 تا لود کردم، لیست ۱۲۰ تاست»: بدون مجوز تأییدشده فهرست نمی‌شوند."""
    db = env["db"]
    c, _ = _mk_counselor(db, nid="10990000008", source="excel", verified=True)
    r = client.get(f"{API}/public/counselors")
    if r.status_code != 200:
        r = client.get(f"{API}/public/booking/counselors")
    assert r.status_code == 200, r.text
    items = r.json().get("items", r.json().get("counselors", []))
    ids = [x.get("id") for x in items]
    assert str(c.id) in ids, "مشاور excel با مجوز تأییدشده باید در فهرست عمومی باشد"
