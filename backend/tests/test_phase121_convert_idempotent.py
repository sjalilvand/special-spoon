"""فاز ۱۲۱ — تبدیل idempotent درخواست مشاوره (رفع پیامد ERR_NETWORK میدانی).

گزارش کارفرما: اکشن «تبدیل» در صفحهٔ درخواست‌های مشاوره گاهی با پیام
«ارتباط با سرور برقرار نشد (ERR_NETWORK)» شکست می‌خورد — مسیر CDN/WAF پارس‌پک
گاهی اتصال را قطع می‌کند (پیش‌تر فاز ۱۱۴/۱۱۷ برای همین ریشه لایهٔ دفاع ساخته
بودند). پیامد خطرناک: اگر پاسخ موفق در مسیر برگشت گم شود، تلاش دوبارهٔ کلاینت
به ۴۰۹ «قبلاً تبدیل شده» می‌رسید و کاربر نمی‌دانست تبدیل واقعاً انجام شده است.

- POST تکراری تبدیل روی درخواستِ «converted» → ۲۰۰ با idempotent=true و همان
  applicant_id/case_number (بدون ایجاد رکورد تکراری)
- وضعیت‌های غیرقابل‌تبدیل دیگر (declined و…) همچنان ۴۰۹ می‌دهند
"""
from __future__ import annotations

from conftest import bearer, login


def _mk_request(client, tok, name: str, mobile: str):
    r = client.post("/api/v1/consultation-requests", headers=bearer(tok),
                    json={"full_name": name, "mobile": mobile, "topic": "مشاوره فردی",
                          "request_type": "in_person"})
    assert r.status_code == 201, r.text
    return r.json()


def test_convert_repost_returns_same_result_idempotently(client, env):
    tok = login(client, "t_admin")
    req = _mk_request(client, tok, "کاربر تبدیل۱۲۱", "09121234131")

    r1 = client.post(f"/api/v1/consultation-requests/{req['id']}/convert",
                     headers=bearer(tok), json={"create_case": True})
    assert r1.status_code == 200, r1.text
    b1 = r1.json()
    assert b1["status"] == "converted" and b1["case_id"] and b1["case_number"]

    # همان POST دوباره (گم‌شدن پاسخ اول در مسیر شبکه) → همان نتیجه، نه ۴۰۹
    r2 = client.post(f"/api/v1/consultation-requests/{req['id']}/convert",
                     headers=bearer(tok), json={"create_case": True})
    assert r2.status_code == 200, r2.text
    b2 = r2.json()
    assert b2["idempotent"] is True
    assert b2["applicant_id"] == b1["applicant_id"]
    assert b2["case_id"] == b1["case_id"]
    assert b2["case_number"] == b1["case_number"]

    # رکورد تکراری ساخته نشده باشد: applicant و case همان یکی
    from sqlalchemy import func, select

    from app.db.session import SessionLocal
    from app.models.case import Case
    from app.models.people import Applicant

    db = SessionLocal()
    try:
        n_ap = db.scalar(select(func.count()).select_from(Applicant)
                         .where(Applicant.mobile == "09121234131"))
        n_case = db.scalar(select(func.count()).select_from(Case)
                           .where(Case.case_number == b1["case_number"]))
        assert n_ap == 1 and n_case == 1
    finally:
        db.close()


def test_non_convertible_status_still_409(client, env):
    tok = login(client, "t_admin")
    req = _mk_request(client, tok, "ردشدهٔ ۱۲۱", "09121234132")
    r = client.patch(f"/api/v1/consultation-requests/{req['id']}",
                     headers=bearer(tok),
                     json={"status": "declined", "reception_note": "انصراف مراجع — آزمون فاز ۱۲۱"})
    assert r.status_code == 200, r.text
    r2 = client.post(f"/api/v1/consultation-requests/{req['id']}/convert",
                     headers=bearer(tok), json={"create_case": False})
    assert r2.status_code == 409, r2.text
