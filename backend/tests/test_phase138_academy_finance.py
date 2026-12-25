# -*- coding: utf-8 -*-
"""فاز ۱۳۸ — بخش‌های ۷/۸/۹ سند اجرایی: تکمیل آکادمی، امور مالی و اعلان‌ها.

پوشش معیارهای تحویل:
- ۷-۱: مدرس و پیش‌نیازهای دوره (ایجاد/ویرایش + نمایش عمومی جزئیات).
- ۷-۴: کد تخفیف در checkout دوره (اعمال + ثبت مصرف + رد کد نامعتبر).
- ۸: گزارش درآمد (بازه‌بندی روز/ماه/سال + گروه‌بندی) + خروجی اکسل + گارد نقش.
- ۹: صندوق پیام مدیر — مشاهدهٔ وضعیت ارسال و خطاها + تلاش مجدد دستی + گارد.
"""
import uuid

import pytest

from conftest import bearer, login

API = "/api/v1"


def _mk_course(client, token, *, price=500000, instructor="دکتر آزمون", slug=None):
    seq = uuid.uuid4().hex[:8]
    r = client.post(f"{API}/courses", headers=bearer(token), json={
        "slug": slug or f"test-course-{seq}",
        "title": f"دورهٔ آزمونی {seq}",
        "summary": "خلاصهٔ دورهٔ آزمونی",
        "description": "توضیح کامل دورهٔ آزمونی فاز ۱۳۸",
        "price_amount": price,
        "instructor_name": instructor,
        "prerequisites": "آشنایی مقدماتی با مفاهیم پایه",
    })
    assert r.status_code == 201, r.text
    return r.json()


def _mk_discount(client, token, *, code, kind="percent", value=20):
    r = client.post(f"{API}/discounts", headers=bearer(token), json={
        "code": code,
        "kind": kind,
        "value": value,
        "currency": "IRR",
    })
    assert r.status_code == 201, r.text
    return r.json()


# ---------------------------------------------------------------- بخش ۷
def test_course_instructor_and_prerequisites_roundtrip(client, env):
    tok = login(client, "t_manager")
    c = _mk_course(client, tok)
    assert c["instructor_name"] == "دکتر آزمون"
    assert "مقدماتی" in (c["prerequisites"] or "")
    r = client.patch(f"{API}/courses/{c['id']}", headers=bearer(tok), json={
        "instructor_name": "مدرس ویرایش‌شده",
    })
    assert r.status_code == 200, r.text
    assert r.json()["instructor_name"] == "مدرس ویرایش‌شده"
    # انتشار + نمایش عمومی جزئیات
    r = client.patch(f"{API}/courses/{c['id']}", headers=bearer(tok), json={"status": "published"})
    assert r.status_code == 200, r.text
    r = client.get(f"{API}/academy/courses/{c['slug']}")
    assert r.status_code == 200, r.text
    pub = r.json()
    assert pub["instructor_name"] == "مدرس ویرایش‌شده"
    assert "مقدماتی" in (pub.get("prerequisites") or "")


def test_academy_checkout_applies_discount(client, env):
    tok = login(client, "t_manager")
    c = _mk_course(client, tok, price=1000000)
    client.patch(f"{API}/courses/{c['id']}", headers=bearer(tok), json={"status": "published"})
    d = _mk_discount(client, tok, code=f"ACAD138{uuid.uuid4().hex[:4].upper()}", kind="percent", value=25)

    user_tok = login(client, "t_appa")
    r = client.post(f"{API}/academy/checkout", headers=bearer(user_tok), json={
        "course_ids": [c["id"]],
        "discount_code": d["code"],
    })
    assert r.status_code == 200, r.text
    order = r.json()["order"]
    assert order["amount"] == 1000000
    assert order["discount_amount"] == 250000
    assert order["payable_amount"] == 750000

    # کد نامعتبر → رد ۴۲۲ (کاربر/دورهٔ تازه؛ گارد ثبت‌نام تکراری که مقدم است را نمی‌بینیم)
    c_bad = _mk_course(client, tok, price=300000)
    client.patch(f"{API}/courses/{c_bad['id']}", headers=bearer(tok), json={"status": "published"})
    r = client.post(f"{API}/academy/checkout", headers=bearer(login(client, "t_counsb")), json={
        "course_ids": [c_bad["id"]],
        "discount_code": "NO-SUCH-CODE",
    })
    assert r.status_code == 422, r.text

    # سفارش بدون کد همچنان سالم است (کد قبلی مصرف شد، کاربر enrollment pending دارد)
    c2 = _mk_course(client, tok, price=200000)
    client.patch(f"{API}/courses/{c2['id']}", headers=bearer(tok), json={"status": "published"})
    r = client.post(f"{API}/academy/checkout", headers=bearer(login(client, "t_reception")), json={
        "course_ids": [c2["id"]],
    })
    assert r.status_code == 200, r.text
    assert r.json()["order"]["payable_amount"] == 200000


# ---------------------------------------------------------------- بخش ۸
def test_revenue_report_gate_and_shape(client, env):
    tok = login(client, "t_manager")
    r = client.get(f"{API}/reports/revenue", headers=bearer(tok), params={
        "granularity": "month", "group_by": "kind", "days": 90,
    })
    assert r.status_code == 200, r.text
    data = r.json()
    assert set(data["totals"].keys()) == {"gross", "discount", "refunded", "net", "payments"}
    assert isinstance(data["rows"], list)

    # گارد نقش: مشاور/متقاضی ۴۰۳
    r = client.get(f"{API}/reports/revenue", headers=bearer(login(client, "t_counsa")))
    assert r.status_code == 403, r.text
    r = client.get(f"{API}/reports/revenue", headers=bearer(login(client, "t_appa")))
    assert r.status_code == 403, r.text


def test_revenue_xlsx_export(client, env):
    tok = login(client, "t_manager")
    r = client.get(f"{API}/reports/revenue-export.xlsx", headers=bearer(tok), params={
        "granularity": "day", "group_by": "kind", "days": 30,
    })
    assert r.status_code == 200, r.text
    assert r.headers["content-type"].startswith("application/vnd.openxmlformats")
    assert r.content[:2] == b"PK"  # امضای zip فایل xlsx
    # گارد نقش
    r = client.get(f"{API}/reports/revenue-export.xlsx", headers=bearer(login(client, "t_counsb")))
    assert r.status_code == 403, r.text


# ---------------------------------------------------------------- بخش ۹
def _mk_failed_sms(env):
    from app.models.integration import SmsOutbox
    from app.db.session import SessionLocal

    db = SessionLocal()
    row = SmsOutbox(
        recipient_mobile="09120000000",
        body="پیام آزمون صندوق فاز ۱۳۸",
        provider="log",
        status="failed",
        attempts=3,
        last_error="شبیه‌ساز: خطای نمونه",
    )
    db.add(row)
    db.commit()
    out = {"id": str(row.id), "status": row.status}
    db.close()
    return out


def test_admin_outbox_view_and_retry(client, env):
    sms = _mk_failed_sms(env)
    tok = login(client, "t_manager")
    r = client.get(f"{API}/notifications/admin/outbox", headers=bearer(tok), params={"channel": "sms", "status": "failed"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert any(x["id"] == sms["id"] for x in data["items"])
    assert set(data["summary"]["sms"].keys()) == {"pending", "sent", "failed", "disabled"}

    # گارد نقش
    r = client.get(f"{API}/notifications/admin/outbox", headers=bearer(login(client, "t_counsa")))
    assert r.status_code == 403, r.text

    # تلاش مجدد دستی: failed → pending (تاریخچه حفظ می‌شود)
    r = client.post(f"{API}/notifications/admin/outbox/sms/{sms['id']}/retry", headers=bearer(tok))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "pending"

    from app.models.integration import SmsOutbox
    from app.db.session import SessionLocal
    db = SessionLocal()
    row = db.get(SmsOutbox, uuid.UUID(sms["id"]))
    assert row.status == "pending" and row.last_error is None
    db.close()
