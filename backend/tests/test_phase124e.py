"""فاز ۱۲۴e — نمایش مشاوران بارگذاری‌شده در سایت عمومی.

پیش‌تر: مشاورِ ایمپورتیِ بی‌شعبه، استان‌اش در فهرست عمومی None می‌شد و
صفحهٔ رزرو با فیلتر استان هرگز نشان‌اش نمی‌داد؛ کارت‌های کلینیک هم
(گروه‌بندی بر اساس branch_id) او را نداشتند.

1) فالبک استان: public_counselors استانِ بی‌شعبه را از فیلد province_code
   خود مشاور برمی‌گرداند (جدول استان‌ها).
2) اسکریپت ترمیم: اتصال مشاورِ بی‌شعبه با کد استان به شعبهٔ همان استان.
"""
import sqlalchemy as sa

from app.models.branch import Branch, BranchStatus, Clinic
from test_phase124d import API, _mk_counselor, bearer, login


def test_public_list_province_fallback_for_branchless(client, env):
    db = env["db"]
    # استان ۰۸ (اصفهان) از مهاجرت 0040 موجود است
    from app.models.location import Province

    prov = db.scalars(sa.select(Province).where(Province.code == "08")).first()
    assert prov is not None, "جدول استان‌ها باید پر شده باشد"
    c, _ = _mk_counselor(db, nid="1099000041", source="excel", verified=True)
    c.province_code = "08"
    c.branch_id = None
    db.commit()

    h = bearer(login(client, "t_admin"))
    r = client.get(f"{API}/public/counselors", headers=h)
    assert r.status_code == 200, r.text
    row = next(x for x in r.json()["items"] if x["id"] == str(c.id))
    assert row["province_code"] == "08", "فاز ۱۲۴e — فالبک استان از فیلد مشاور"
    assert row["province_name"] == prov.name
    assert row["branch_name"] is None


def test_repair_attaches_province_branch(client, env):
    db = env["db"]
    clinic = Clinic(name="کلینیک آزمون ۱۲۴e", slug="clinic-124e")
    db.add(clinic)
    db.flush()
    br = Branch(clinic_id=clinic.id, name="شعبهٔ آزمون اصفهان",
                province="اصفهان", city="اصفهان", province_code="08",
                status=BranchStatus.PUBLISHED)
    db.add(br)
    db.flush()
    c, _ = _mk_counselor(db, nid="1099000051", source="excel", verified=True)
    c.province_code = "08"
    c.branch_id = None
    db.commit()

    from repair_imported_counselors import repair
    res = repair(db, verify_licenses=True)
    db.commit()
    db.expire_all()
    db.refresh(c)
    assert str(c.branch_id) == str(br.id), "فاز ۱۲۴e — اتصال شعبهٔ استانی"
    assert res["branch_attached"] >= 1
