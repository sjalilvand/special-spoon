# -*- coding: utf-8 -*-
"""فاز ۱۲۰ — تست‌های فروش آزمون روان‌شناسی سایت عمومی:
- قیمت/تخفیف در پنل + عدم بازگشت به پیش‌نویس برای تغییر قیمت
- قیمت در فهرست عمومی (payable با تخفیف)
- خرید با درگاه (سندباکس) + entitlement: بدون خرید ۴۰۳، با سفارش PAID مجاز
- آزمون رایگان مستقیم قابل اجرا
- endpoint وضعیت خرید برای صفحهٔ بازگشت از درگاه
- فاز ۱۲۰ (سبد): checkout چندآزمونی — یک سفارش، یک پرداخت، entitlement ردیفی
"""
import uuid

import pytest

from conftest import bearer, login


@pytest.fixture()
def published_test(client, env):
    """ابزار آزمایشی منتشرشده با قیمت ۱۰۰٬۰۰۰ ریال و تخفیف ۲۰٪."""
    token = login(client, "t_manager")
    r = client.post(
        "/api/v1/psych-tests",
        headers=bearer(token),
        json={"slug": f"sale-{uuid.uuid4().hex[:8]}", "title": "آزمون فروش آزمایشی",
              "description": "دو سؤال دوگزینه‌ای"},
    )
    assert r.status_code == 201, r.text
    tid = r.json()["id"]
    r = client.put(
        f"/api/v1/psych-tests/{tid}/questions",
        headers=bearer(token),
        json={"items": [
            {"prompt": "سؤال اول؟", "options": [{"label": "خیر", "score": 0}, {"label": "بلی", "score": 1}]},
            {"prompt": "سؤال دوم؟", "options": [{"label": "خیر", "score": 0}, {"label": "بلی", "score": 1}]},
        ]},
    )
    assert r.status_code in (200, 201), r.text
    r = client.put(
        f"/api/v1/psych-tests/{tid}/interpretations",
        headers=bearer(token),
        json={"items": [
            {"score_min": 0, "score_max": 1, "label": "پایین", "guidance": None},
            {"score_min": 2, "score_max": 2, "label": "بالا", "guidance": None},
        ]},
    )
    assert r.status_code in (200, 201), r.text
    # قیمت‌گذاری
    r = client.patch(f"/api/v1/psych-tests/{tid}", headers=bearer(token),
                     json={"price_amount": 100000, "discount_percent": 20})
    assert r.status_code == 200, r.text
    assert r.json()["payable_amount"] == 80000
    # انتشار مستقیم برای تست (چرخهٔ بازبینی در تست‌های دیگر پوشش داده می‌شود)
    from app.models.psych_test import PsychTest

    env["db"].get(PsychTest, uuid.UUID(tid)).status = "published"
    env["db"].commit()
    return {"id": tid, "slug": r.json()["slug"], "token": token}


def test_public_list_shows_pricing(client, published_test):
    r = client.get("/api/v1/public/psych-tests")
    assert r.status_code == 200, r.text
    item = next(x for x in r.json()["items"] if x["slug"] == published_test["slug"])
    assert item["price_amount"] == 100000
    assert item["discount_percent"] == 20
    assert item["payable_amount"] == 80000
    assert item["is_free"] is False


def test_price_patch_does_not_revert_published(client, env, published_test):
    from app.models.psych_test import PsychTest

    db = env["db"]
    t = db.get(PsychTest, uuid.UUID(published_test["id"]))
    assert t.status == "published"
    r = client.patch(f"/api/v1/psych-tests/{published_test['id']}",
                     headers=bearer(published_test["token"]),
                     json={"price_amount": 50000})
    assert r.status_code == 200, r.text
    db.refresh(t)
    assert t.status == "published", "تغییر قیمت نباید ابزار منتشرشده را به پیش‌نویس ببرد"
    assert t.price_amount == 50000


def test_take_test_requires_purchase(client, env, published_test):
    slug = published_test["slug"]
    token = login(client, "t_appa")  # کاربر متقاضی از conftest
    h = bearer(token)
    # وضعیت دسترسی: خریداری‌نشده
    r = client.get(f"/api/v1/public/psych-tests/{slug}/access", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["purchased"] is False
    # اجرا بدون خرید = ۴۰۳
    r = client.post(f"/api/v1/public/psych-tests/{slug}/attempts",
                    headers=h, json={"answers": [1, 0]})
    assert r.status_code == 403, r.text
    assert "پولی" in r.json()["detail"] or "خریداری" in r.json()["detail"]


def test_purchase_creates_order_and_grants_access(client, env, published_test):
    from app.models.payment import Order
    from app.models.psych_test import PsychTest

    slug = published_test["slug"]
    token = login(client, "t_appa")
    h = bearer(token)
    r = client.post(f"/api/v1/public/psych-tests/{slug}/purchase", headers=h, json={})
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["redirect_url"], "باید مسیر ریدایرکت درگاه بیاید"
    assert body["order"]["payable_amount"] == 80000
    order_id = body["order"]["id"]

    # سفارش تکراری pending → همان سفارش (دوباره‌کاری)
    r2 = client.post(f"/api/v1/public/psych-tests/{slug}/purchase", headers=h, json={})
    assert r2.status_code == 201, r2.text
    assert r2.json()["order"]["id"] == order_id

    # پرداخت را موفق ثبت می‌کنیم (شبیه‌سازی verify سمت سرور)
    db = env["db"]
    o = db.get(Order, uuid.UUID(order_id))
    assert o.amount == 100000 and o.discount_amount == 20000
    o.status = "paid"
    db.commit()

    r = client.get(f"/api/v1/public/psych-tests/{slug}/access", headers=h)
    assert r.json()["purchased"] is True
    # اجرای آزمون حالا مجاز است
    r = client.post(f"/api/v1/public/psych-tests/{slug}/attempts",
                    headers=h, json={"answers": [1, 0]})
    assert r.status_code == 201, r.text
    assert r.json()["attempt"]["score"] == 1

    # خرید دوباره = ۴۰۹
    r = client.post(f"/api/v1/public/psych-tests/{slug}/purchase", headers=h, json={})
    assert r.status_code == 409, r.text

    # endpoint وضعیت خرید برای صفحهٔ بازگشت درگاه
    r = client.get(f"/api/v1/public/psych-purchase/{order_id}", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "paid" and r.json()["test_slug"] == slug


def test_free_test_direct_attempt(client, env, published_test):
    from app.models.psych_test import PsychTest

    db = env["db"]
    token = login(client, "t_appa")
    # ابزار رایگان جدید
    r = client.post("/api/v1/psych-tests", headers=bearer(published_test["token"]),
                    json={"slug": f"free-{uuid.uuid4().hex[:8]}", "title": "آزمون رایگان"})
    assert r.status_code == 201, r.text
    tid = r.json()["id"]
    client.put(f"/api/v1/psych-tests/{tid}/questions", headers=bearer(published_test["token"]),
               json={"items": [{"prompt": "سؤال؟", "options": [{"label": "خیر", "score": 0}, {"label": "بلی", "score": 1}]}]})
    client.put(f"/api/v1/psych-tests/{tid}/interpretations", headers=bearer(published_test["token"]),
               json={"items": [{"score_min": 0, "score_max": 1, "label": "عادی"}]})
    t = db.get(PsychTest, uuid.UUID(tid))
    t.status = "published"
    t.price_amount = 0
    db.commit()

    r = client.post(f"/api/v1/public/psych-tests/{t.slug}/purchase", headers=bearer(token), json={})
    assert r.status_code == 422, "آزمون رایگان نباید خرید داشته باشد"
    r = client.post(f"/api/v1/public/psych-tests/{t.slug}/attempts",
                    headers=bearer(token), json={"answers": [1]})
    assert r.status_code == 201, r.text


# ---------------------------------------------------------------- فاز ۱۲۰ سبد
def _make_paid_test(client, env, token: str, title: str, price: int, discount: int) -> dict:
    r = client.post("/api/v1/psych-tests", headers=bearer(token),
                    json={"slug": f"cart-{uuid.uuid4().hex[:8]}", "title": title,
                          "description": "دو سؤال دوگزینه‌ای"})
    assert r.status_code == 201, r.text
    tid = r.json()["id"]
    client.put(f"/api/v1/psych-tests/{tid}/questions", headers=bearer(token),
               json={"items": [
                   {"prompt": "سؤال اول؟", "options": [{"label": "خیر", "score": 0}, {"label": "بلی", "score": 1}]},
                   {"prompt": "سؤال دوم؟", "options": [{"label": "خیر", "score": 0}, {"label": "بلی", "score": 1}]},
               ]})
    client.put(f"/api/v1/psych-tests/{tid}/interpretations", headers=bearer(token),
               json={"items": [
                   {"score_min": 0, "score_max": 1, "label": "پایین", "guidance": None},
                   {"score_min": 2, "score_max": 2, "label": "بالا", "guidance": None},
               ]})
    r = client.patch(f"/api/v1/psych-tests/{tid}", headers=bearer(token),
                     json={"price_amount": price, "discount_percent": discount})
    assert r.status_code == 200, r.text
    from app.models.psych_test import PsychTest

    env["db"].get(PsychTest, uuid.UUID(tid)).status = "published"
    env["db"].commit()
    return {"id": tid, "slug": r.json()["slug"], "payable": r.json()["payable_amount"]}


def test_checkout_multi_test_one_order(client, env, published_test):
    """دو آزمون پولی → یک سفارش kind='psych_test' با ردیف‌ها؛ پس از PAID هر دو مجاز."""
    from app.models.payment import Order, PsychOrderItem

    token = login(client, "t_appa")
    t2 = _make_paid_test(client, env, published_test["token"], "آزمون دوم سبد", 200000, 10)
    h = bearer(token)

    r = client.post("/api/v1/public/psych-tests/checkout", headers=h,
                    json={"test_ids": [published_test["id"], t2["id"]]})
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["skippable"] == []
    assert body["redirect_url"], "باید مسیر ریدایرکت درگاه بیاید"
    assert body["order"]["payable_amount"] == 80000 + t2["payable"]

    db = env["db"]
    o = db.get(Order, uuid.UUID(body["order"]["id"]))
    assert o.kind == "psych_test" and o.psych_test_id is None, "سبد چندآزمونی psych_test_id ندارد"
    assert o.amount == 300000 and o.discount_amount == 40000 and int(o.payable_amount) == 260000
    from sqlalchemy import select

    rows = db.scalars(select(PsychOrderItem).where(PsychOrderItem.order_id == o.id)).all()
    assert len(rows) == 2, "دو ردیف psych_order_items ساخته می‌شود"

    # هر دو آزمون هنوز مجاز نیستند (pending)
    r = client.get(f"/api/v1/public/psych-tests/{t2['slug']}/access", headers=h)
    assert r.json()["purchased"] is False

    o.status = "paid"
    db.commit()

    for slug in (published_test["slug"], t2["slug"]):
        r = client.get(f"/api/v1/public/psych-tests/{slug}/access", headers=h)
        assert r.json()["purchased"] is True, f"entitlement ردیفی برای {slug}"
        r = client.post(f"/api/v1/public/psych-tests/{slug}/attempts", headers=h, json={"answers": [1, 0]})
        assert r.status_code == 201, r.text

    # endpoint وضعیت خرید: فهرست آزمون‌های سبد
    r = client.get(f"/api/v1/public/psych-purchase/{body['order']['id']}", headers=h)
    assert r.status_code == 200, r.text
    slugs = {x["slug"] for x in r.json()["tests"]}
    assert slugs == {published_test["slug"], t2["slug"]}

    # خرید دوباره هر دو → همه skippable (owned) و بدون سفارش
    r = client.post("/api/v1/public/psych-tests/checkout", headers=h,
                    json={"test_ids": [published_test["id"], t2["id"]]})
    assert r.status_code == 201, r.text
    assert r.json()["order"] is None
    assert {x["slug"] for x in r.json()["skippable"]} == {published_test["slug"], t2["slug"]}


def test_checkout_skips_free_and_mixes_single(client, env, published_test):
    """آزمون رایگان از سبد کنار گذاشته می‌شود؛ تک‌آزمونیِ باقی‌مانده psych_test_id دارد."""
    from app.models.payment import Order
    from app.models.psych_test import PsychTest

    db = env["db"]
    token = login(client, "t_appa")
    h = bearer(token)
    # آزمون رایگان
    r = client.post("/api/v1/psych-tests", headers=bearer(published_test["token"]),
                    json={"slug": f"free-{uuid.uuid4().hex[:8]}", "title": "رایگان سبد"})
    tid = r.json()["id"]
    client.put(f"/api/v1/psych-tests/{tid}/questions", headers=bearer(published_test["token"]),
               json={"items": [{"prompt": "سؤال؟", "options": [{"label": "خیر", "score": 0}, {"label": "بلی", "score": 1}]}]})
    client.put(f"/api/v1/psych-tests/{tid}/interpretations", headers=bearer(published_test["token"]),
               json={"items": [{"score_min": 0, "score_max": 1, "label": "عادی"}]})
    t = db.get(PsychTest, uuid.UUID(tid))
    t.status = "published"
    t.price_amount = 0
    db.commit()

    r = client.post("/api/v1/public/psych-tests/checkout", headers=h,
                    json={"test_ids": [tid, published_test["id"]]})
    assert r.status_code == 201, r.text
    body = r.json()
    assert [x["slug"] for x in body["skippable"]] == [t.slug]
    assert body["skippable"][0]["reason"] == "free"
    assert body["order"]["payable_amount"] == 80000

    o = db.get(Order, uuid.UUID(body["order"]["id"]))
    assert o.psych_test_id == uuid.UUID(published_test["id"]), "تک‌آزمونی الگوی مستقیم"


def test_checkout_empty_cart_422(client):
    r = client.post("/api/v1/public/psych-tests/checkout",
                    headers=bearer(login(client, "t_appa")), json={"test_ids": []})
    assert r.status_code == 422, r.text
