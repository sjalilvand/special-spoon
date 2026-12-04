"""فاز ۱۰۰ موج ۵ سند اجرایی: REP-002 / AI-003 / FORM-004 + پشتیبان SEC-004."""
import io
import uuid as _uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook

from conftest import bearer, login

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.assessment import Assessment, FormVersion
from app.models.user import User, UserStatus

API = "/api/v1"


def _mk_w5_user(label: str, role_code: str | None = None) -> User:
    db = SessionLocal()
    try:
        u = User(username=f"t_w5_{label}_{_uuid.uuid4().hex[:8]}", display_name=f"کاربر موج۵ {label}",
                 status=UserStatus.ACTIVE, must_change_password=False)
        u.password_hash = hash_password("TestPass!1234")
        if role_code:
            from app.models.user import Role

            u.roles.append(db.get(Role, role_code))
        db.add(u)
        db.commit()
        db.refresh(u)
        return u
    finally:
        db.close()


def _admin(client: TestClient) -> dict:
    return bearer(login(client, "t_admin"))


# ---------------------------------------------------------------- REP-002
def test_rep002_query_export_xlsx(client: TestClient, env):
    r = client.get(f"{API}/reports/query/export.xlsx",
                   params={"dataset": "cases", "group_by": "status", "metric": "count"},
                   headers=_admin(client))
    assert r.status_code == 200, r.text
    assert r.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    wb = load_workbook(io.BytesIO(r.content))
    ws = wb.active
    labels = [ws.cell(row=i, column=1).value for i in range(1, min(10, ws.max_row + 1))]
    assert any("مجموعه‌داده" in str(x or "") for x in labels)


def test_rep002_summary_xlsx_and_pdf(client: TestClient, env):
    r = client.get(f"{API}/reports/summary/export.xlsx", headers=_admin(client))
    assert r.status_code == 200, r.text
    wb = load_workbook(io.BytesIO(r.content))
    assert wb.active.max_row >= 5

    r2 = client.get(f"{API}/reports/summary/export.pdf", headers=_admin(client))
    assert r2.status_code == 200, r2.text
    assert r2.headers["content-type"] == "application/pdf"
    assert r2.content[:4] == b"%PDF"


def test_rep002_admin_dashboard_export_xlsx(client: TestClient, env):
    r = client.get(f"{API}/reports/admin-dashboard/export.xlsx", headers=_admin(client))
    assert r.status_code == 200, r.text
    wb = load_workbook(io.BytesIO(r.content))
    assert wb.active.max_row >= 3


def test_rep002_access_control(client: TestClient, env):
    u = _mk_w5_user("appa2", "APPLICANT")
    r = client.get(f"{API}/reports/query/export.xlsx",
                   params={"dataset": "cases", "group_by": "status"},
                   headers=bearer(login(client, u.username)))
    assert r.status_code == 403


# ---------------------------------------------------------------- AI-003
def test_ai003_feedback_and_prompt_versioning(client: TestClient, env):
    # ۱) گفتگو → تعامل ثبت می‌شود و نسخهٔ Prompt پیش‌فرض ساخته می‌شود
    u = _mk_w5_user("chat1")
    tok = bearer(login(client, u.username))
    r = client.post(f"{API}/ai/chat", json={"message": "چطور نوبت رزرو کنم؟"}, headers=tok)
    assert r.status_code == 200, r.text
    body = r.json()
    usage_log_id = body["usage_log_id"]
    assert body["prompt_version"] == 1

    # ۲) ارزیابی توسط صاحب تعامل
    r = client.post(f"{API}/ai/feedback",
                    json={"usage_log_id": usage_log_id, "rating": 4, "note": "کامل بود"},
                    headers=tok)
    assert r.status_code == 201, r.text

    # ۳) ارزیابی توسط کاربر دیگر ممنوع است
    u2 = _mk_w5_user("chat2")
    r = client.post(f"{API}/ai/feedback",
                    json={"usage_log_id": usage_log_id, "rating": 1},
                    headers=bearer(login(client, u2.username)))
    assert r.status_code == 403

    # ۴) امتیاز خارج از بازه ۴۲۲ است
    r = client.post(f"{API}/ai/feedback",
                    json={"usage_log_id": usage_log_id, "rating": 9}, headers=tok)
    assert r.status_code == 422

    # ۵) گزارش ارزیابی مدیر
    r = client.get(f"{API}/ai/admin/feedback", headers=_admin(client))
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["total"] >= 1 and s["avg_rating"] is not None
    assert s["distribution"]["4"] >= 1

    # ۶) نسخهٔ دوم Prompt (draft) + فعال‌سازی
    r = client.post(f"{API}/ai/admin/prompts",
                    json={"key": "assistant.system", "prompt_text": "نسخهٔ آزمایشی موج ۵ با قواعد محکم‌تر",
                          "title": "موج ۵"},
                    headers=_admin(client))
    assert r.status_code == 201, r.text
    v2 = r.json()
    assert v2["version"] == 2 and v2["is_active"] is False

    r = client.post(f"{API}/ai/admin/prompts/{v2['id']}/activate", headers=_admin(client))
    assert r.status_code == 200, r.text
    assert r.json()["is_active"] is True

    r = client.get(f"{API}/ai/admin/prompts", params={"key": "assistant.system"}, headers=_admin(client))
    versions = {v["version"]: v for v in r.json()["items"]}
    assert versions[1]["is_active"] is False and versions[2]["is_active"] is True

    # ۷) تعامل بعدی به نسخهٔ فعال جدید پیوند می‌خورد
    r = client.post(f"{API}/ai/chat", json={"message": "شعب کجا هستند؟"}, headers=tok)
    assert r.status_code == 200
    assert r.json()["prompt_version"] == 2

    # ۸) کلید ناشناس و دسترسی غیرمدیر
    r = client.post(f"{API}/ai/admin/prompts",
                    json={"key": "evil.key", "prompt_text": "xxxxxxxxxxxx"}, headers=_admin(client))
    assert r.status_code == 422
    r = client.post(f"{API}/ai/admin/prompts",
                    json={"key": "assistant.system", "prompt_text": "xxxxxxxxxxxx"},
                    headers=bearer(login(client, u.username)))
    assert r.status_code == 403


# ---------------------------------------------------------------- FORM-004
def _mk_two_assessments(case_id) -> None:
    db = SessionLocal()
    try:
        fv = FormVersion(form_code=f"RS-W5-{_uuid.uuid4().hex[:6]}", version=1,
                         definition={"fields": []}, is_published=True)
        db.add(fv)
        db.flush()
        base = datetime.now(timezone.utc) - timedelta(days=2)
        db.add(Assessment(case_id=case_id, form_version_id=fv.id,
                          answers={"score_a": "4", "score_b": 7, "note": "داشت بهتر شد"},
                          status="finalized", version_no=901,
                          finalized_at=base, author_user_id=None))
        db.add(Assessment(case_id=case_id, form_version_id=fv.id,
                          answers={"score_a": "6", "score_b": 5, "note": "پیگیری شد"},
                          status="finalized", version_no=902,
                          finalized_at=base + timedelta(days=1), author_user_id=None))
        db.commit()
        db.refresh(fv)
        fv2 = fv
        case_id2 = case_id
    finally:
        db.close()
    return fv2.id, case_id2


def test_form004_compare_over_time(client: TestClient, env):
    fv_id, case_id = _mk_two_assessments(env["case"].id)
    super_tok = bearer(login(client, "t_super"))
    r = client.get(f"{API}/cases/{case_id}/assessments/compare", headers=super_tok)
    assert r.status_code == 200, r.text
    data = r.json()
    forms = {f["form_code"]: f for f in data["forms"]}
    from app.db.session import SessionLocal as _SL
    from app.models.assessment import FormVersion as _FV

    db = _SL()
    try:
        code = db.get(_FV, fv_id).form_code
    finally:
        db.close()
    f = forms[code]
    assert f["submissions_count"] == 2
    assert len(f["numeric_deltas"]) == 1
    fields = {d["key"]: d for d in f["numeric_deltas"][0]["fields"]}
    assert fields["score_a"]["delta"] == 2 and fields["score_a"]["direction"] == "up"
    assert fields["score_b"]["delta"] == -2 and fields["score_b"]["direction"] == "down"

    # دسترسی غیربالینی ممنوع
    u = _mk_w5_user("appa3", "APPLICANT")
    r = client.get(f"{API}/cases/{case_id}/assessments/compare",
                   headers=bearer(login(client, u.username)))
    assert r.status_code == 403
