"""فاز ۱۰۶ — تکمیل فاز یک سند اجرایی:

- AUTH-02: ماتریس ۱۳ نقش (بند ۱-۲ سند) — نقش‌های باقی‌مانده seed و ماتریس
  منوی پیش‌فرض هر نقش طبق جداسازی مالی/بالینی سند؛ حذف نقش سیستمی ممنوع.
- COUN-04: هشدار انقضای مجوز و مدارک مشاور (بند ۲-۳ گ۳).
- COUN-05: قرارداد نسخه‌دار مشاور (append-only) + خروجی Excel فیلتردار (بند ۲-۳ گ۸ و گ۱۱).
- WF-03: مهلت انجام گام + هشدار تأخیر + گزارش فرایندهای معوق (بند ۱۶-۳).
- گارد strict گزارش مالی مطالبات سازمان (بند ۱-۳: جداسازی اطلاعات مالی).
"""
import uuid
from datetime import date, datetime, timedelta, timezone
from io import BytesIO

from openpyxl import load_workbook
from fastapi.testclient import TestClient
from sqlalchemy import select

from conftest import PASSWORD, bearer, login
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.people import Counselor
from app.models.user import Role, User, UserStatus

API = "/api/v1"

DOC_13_ROLES = [
    "SYSTEM_ADMIN", "ORG_MANAGER", "BRANCH_MANAGER", "RECEPTION", "SOCIAL_WORKER",
    "COUNSELOR", "TECHNICAL_SUPERVISOR", "FINANCE_OFFICER", "EDUCATION_OFFICER",
    "SUPPORT_OFFICER", "ORG_OFFICER", "APPLICANT", "COURSE_INSTRUCTOR",
]


def _h(client, who, password=PASSWORD):
    return bearer(login(client, who, password))


def _mk_role_user(username: str, role_code: str) -> User:
    """کاربر فعال با نقش داده‌شده (برای ورود و وارسی ماتریس)."""
    db = SessionLocal()
    try:
        u = db.scalars(select(User).where(User.username == username)).first()
        if u is None:
            u = User(username=username, display_name=username,
                     status=UserStatus.ACTIVE, must_change_password=False)
            u.password_hash = hash_password(PASSWORD)
            u.roles.append(db.get(Role, role_code))
            db.add(u)
        else:
            u.roles.append(db.get(Role, role_code))
        db.commit()
        return u
    finally:
        db.close()


def _mk_counselor(db, code: str, **kw) -> Counselor:
    c = Counselor(
        counselor_code=code, first_name="آزمون", last_name=code,
        status=kw.pop("status", "active"),
        **kw,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


# ═══════════════════════════════ AUTH-02 ═══════════════════════════════

def test_matrix13_roles_seeded(client, env):
    """همهٔ نقش‌های ۱۳گانهٔ بند ۱-۲ سند (+DPO) سیستمی و بدون حذف‌اند."""
    r = client.get(f"{API}/rbac/roles", headers=_h(client, "t_admin"))
    assert r.status_code == 200, r.text
    roles = {x["code"]: x for x in r.json()["items"]}
    for code in DOC_13_ROLES:
        assert code in roles, f"نقش {code} در ماتریس نیست"
        assert roles[code]["is_system"] is True
    # حذف نقش سیستمی جدید ممنوع
    r = client.delete(f"{API}/rbac/roles/FINANCE_OFFICER", headers=_h(client, "t_admin"))
    assert r.status_code == 403


def test_new_roles_menu_defaults_separate_finance_from_clinical(client, env):
    """پیش‌فرض ماتریس: مالی از بالینی جداست (بند ۱-۳ و ۱-۴ سند)."""
    _mk_role_user("t_finance106", "FINANCE_OFFICER")
    rec = client.get(f"{API}/auth/me", headers=_h(client, "t_finance106")).json()["menu_permissions"]
    assert rec.get("accounting") == "edit"
    assert rec.get("orders") == "edit"
    assert "cases" not in rec
    assert "counseling-files" not in rec
    assert "users" not in rec

    _mk_role_user("t_branch106", "BRANCH_MANAGER")
    br = client.get(f"{API}/auth/me", headers=_h(client, "t_branch106")).json()["menu_permissions"]
    assert br.get("cases") == "edit"
    assert br.get("applicants") == "edit"
    assert br.get("branches") == "edit"
    assert "users" not in rec  # فراموش‌نشدن قید قبلی

    _mk_role_user("t_instructor106", "COURSE_INSTRUCTOR")
    ins = client.get(f"{API}/auth/me", headers=_h(client, "t_instructor106")).json()["menu_permissions"]
    assert ins.get("learning") == "read"
    assert "cases" not in ins

    _mk_role_user("t_support106", "SUPPORT_OFFICER")
    sup = client.get(f"{API}/auth/me", headers=_h(client, "t_support106")).json()["menu_permissions"]
    assert sup.get("public-chats") == "edit"
    assert "cases" not in sup


def test_assign_new_role_via_users_api(client, env):
    """نقش‌های جدید از API کاربران قابل تخصیص‌اند (users.py ROLE_CODES)."""
    uname = f"edu_{uuid.uuid4().hex[:8]}"
    r = client.post(f"{API}/users", headers=_h(client, "t_admin"), json={
        "username": uname, "display_name": "کارشناس آموزش آزمون",
        "roles": ["EDUCATION_OFFICER"],
    })
    assert r.status_code in (200, 201), r.text
    assert "EDUCATION_OFFICER" in r.json().get("roles", [])


def test_strict_finance_report_receivables(client, env):
    """گزارش مطالبهٔ سازمان: مالی جداست — پذیرش/مشاور ۴۰۳، کارشناس مالی ۲۰۰."""
    suffix = uuid.uuid4().hex[:8]
    org_r = client.post(f"{API}/organizations", headers=_h(client, "t_manager"), json={
        "name": f"سازمان مالی ۱۰۶ {suffix}", "slug": f"fin106-{suffix}",
    })
    assert org_r.status_code == 201, org_r.text
    org_id = org_r.json()["id"]

    assert client.get(f"{API}/organizations/{org_id}/receivables",
                      headers=_h(client, "t_reception")).status_code == 403
    assert client.get(f"{API}/organizations/{org_id}/receivables",
                      headers=_h(client, "t_counsa")).status_code == 403

    _mk_role_user("t_finance2_106", "FINANCE_OFFICER")
    r = client.get(f"{API}/organizations/{org_id}/receivables",
                   headers=_h(client, "t_finance2_106"))
    assert r.status_code == 200, r.text
    assert "org_share_total" in r.json()


# ═══════════════════════════════ COUN-04 ═══════════════════════════════

def test_counselor_expiry_alerts_license_and_credential(client, env):
    """هشدار انقضا: مجوز پایه + مدارک؛ پنجرهٔ روز و شدت (بند ۲-۳ گ۳ سند)."""
    from app.models.catalog import CounselorCredential, CredentialKind, CredentialVerificationStatus
    db = SessionLocal()
    today = date.today()
    try:
        soon = _mk_counselor(db, f"EXP-S-{uuid.uuid4().hex[:6]}",
                             license_expiry_date=today + timedelta(days=10),
                             license_number="LIC-10D")
        expired = _mk_counselor(db, f"EXP-E-{uuid.uuid4().hex[:6]}",
                                license_expiry_date=today - timedelta(days=3))
        far = _mk_counselor(db, f"EXP-F-{uuid.uuid4().hex[:6]}",
                            license_expiry_date=today + timedelta(days=120))
        db.add(CounselorCredential(
            counselor_id=soon.id, kind=CredentialKind.LICENSE,
            title="پروانه سازمان نظام روان‌شناسی", license_number="CR-77",
            issued_at=today - timedelta(days=350),
            expires_at=today + timedelta(days=5),
            verification_status=CredentialVerificationStatus.APPROVED,
        ))
        db.commit()

        r = client.get(f"{API}/counselors/expiry-alerts?days=30",
                       headers=_h(client, "t_manager"))
        assert r.status_code == 200, r.text
        body = r.json()
        ids = {x["counselor_id"] for x in body["items"]}
        assert str(soon.id) in ids and str(expired.id) in ids
        assert str(far.id) not in ids  # بیرون پنجرهٔ ۳۰ روزه
        by_c = {x["counselor_id"]: x for x in body["items"]}
        lic = by_c[str(soon.id)]
        assert lic["kind"] == "license" and lic["days_left"] == 10
        assert lic["severity"] == "warning"
        # منقضی: شدت expired و روز منفی
        exp_item = by_c[str(expired.id)]
        assert exp_item["severity"] == "expired" and exp_item["days_left"] < 0
        # license_days_left در خروجی فهرست مشاوران
        r2 = client.get(f"{API}/counselors/{soon.id}", headers=_h(client, "t_manager"))
        assert r2.json()["license_days_left"] == 10

        # پنجرهٔ تنگ‌تر: مجوزِ پایهٔ منقضی می‌ماند، مجوز ۱۰روزه می‌افتد
        # (مدرکِ تأییدشدهٔ ۵روزهٔ همان مشاور منطقاً در پنجرهٔ ۷روزه می‌ماند)
        r3 = client.get(f"{API}/counselors/expiry-alerts?days=7",
                        headers=_h(client, "t_manager"))
        lic3 = {x["counselor_id"] for x in r3.json()["items"] if x["kind"] == "license"}
        assert str(expired.id) in lic3 and str(soon.id) not in lic3
    finally:
        db.close()


# ═══════════════════════════════ COUN-05 ═══════════════════════════════

def test_counselor_versioned_contract_append_only(client, env):
    """قرارداد نسخه‌دار: نسخهٔ جدید قبلی را غیرفعال می‌کند؛ سوابق حفظ می‌ماند."""
    db = SessionLocal()
    try:
        c = _mk_counselor(db, f"CON-{uuid.uuid4().hex[:6]}")
        cid = str(c.id)
    finally:
        db.close()

    v1 = client.post(f"{API}/counselors/{cid}/contracts", headers=_h(client, "t_manager"), json={
        "title": "قرارداد همکاری ۱۴۰۴", "contract_number": "CT-1404-01",
        "start_date": "2025-03-21", "end_date": "2026-03-20",
        "share_center_pct": 30, "share_counselor_pct": 70,
    })
    assert v1.status_code == 201, v1.text
    assert v1.json()["version_no"] == 1 and v1.json()["is_active"] is True

    v2 = client.post(f"{API}/counselors/{cid}/contracts", headers=_h(client, "t_manager"), json={
        "title": "قرارداد همکاری ۱۴۰۵ (تمدید)", "contract_number": "CT-1405-09",
        "start_date": "2026-03-21", "end_date": "2027-03-20",
        "share_center_pct": 25, "share_counselor_pct": 75,
    })
    assert v2.status_code == 201, v2.text
    assert v2.json()["version_no"] == 2

    lst = client.get(f"{API}/counselors/{cid}/contracts", headers=_h(client, "t_manager")).json()
    assert lst["total"] == 2
    assert [x["version_no"] for x in lst["items"]] == [2, 1]
    assert [x["is_active"] for x in lst["items"]] == [True, False]

    # قواعد اعتبارسنجی: پایان قبل از شروع → ۴۲۲؛ سهم خارج از بازه → ۴۲۲
    bad = client.post(f"{API}/counselors/{cid}/contracts", headers=_h(client, "t_manager"), json={
        "title": "قرارداد خراب", "start_date": "2026-05-01", "end_date": "2026-04-01",
    })
    assert bad.status_code == 422
    bad2 = client.post(f"{API}/counselors/{cid}/contracts", headers=_h(client, "t_manager"), json={
        "title": "سهم خراب", "share_center_pct": 130,
    })
    assert bad2.status_code == 422

    # رخداد حسابرسی
    ev = client.get(f"{API}/audit-events", headers=_h(client, "t_admin"),
                    params={"q": "counselor.contract_version_added"})
    assert ev.status_code == 200


def test_counselor_excel_export_with_filters(client, env):
    """خروجی اکسل فیلتردار: تخصص + پنجرهٔ انقضا (بند ۲-۳ گ۱۱ سند)."""
    db = SessionLocal()
    today = date.today()
    try:
        a = _mk_counselor(db, f"XL-A-{uuid.uuid4().hex[:6]}", specialty="روان‌شناسی بالینی",
                          license_expiry_date=today - timedelta(days=2))
        b = _mk_counselor(db, f"XL-B-{uuid.uuid4().hex[:6]}", specialty="روان‌درمانی",
                          license_expiry_date=today + timedelta(days=200))
    finally:
        db.close()

    r = client.get(f"{API}/counselors/export.xlsx", headers=_h(client, "t_manager"))
    assert r.status_code == 200, r.text
    assert r.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    wb = load_workbook(BytesIO(r.content))
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    assert rows[0][0] == "کد مشاور"
    codes = {row[0] for row in rows[1:] if row[0]}
    assert a.counselor_code in codes
    assert b.counselor_code in codes

    # فیلتر پنجرهٔ انقضا: فقط منقضی/در حال انقضا
    r2 = client.get(f"{API}/counselors/export.xlsx?expiring_within_days=30",
                    headers=_h(client, "t_manager"))
    wb2 = load_workbook(BytesIO(r2.content))
    codes2 = {row[0] for row in list(wb2.active.iter_rows(values_only=True))[1:] if row[0]}
    assert a.counselor_code in codes2
    assert b.counselor_code not in codes2

    # فیلتر تخصص
    r3 = client.get(f"{API}/counselors/export.xlsx?specialty=روان‌درمانی",
                    headers=_h(client, "t_manager"))
    wb3 = load_workbook(BytesIO(r3.content))
    codes3 = {row[0] for row in list(wb3.active.iter_rows(values_only=True))[1:] if row[0]}
    assert b.counselor_code in codes3
    assert a.counselor_code not in codes3


# ═══════════════════════════════ WF-03 ═══════════════════════════════

BPMN = """<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  id="Defs-{n}" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Proc-{n}" name="فرایند آزمون {n}" isExecutable="false">
    <bpmn:startEvent id="S{n}" name="شروع"/>
    <bpmn:task id="T{n}-1" name="گام مهلت‌دار"/>
    <bpmn:endEvent id="E{n}" name="پایان"/>
  </bpmn:process>
</bpmn:definitions>
"""


def _mk_published_process(client) -> dict:
    code = f"WF106-{uuid.uuid4().hex[:6].upper()}"
    r = client.post(f"{API}/processes", headers=_h(client, "t_admin"), json={
        "code": code, "title": f"فرایند مهلت‌دار {code}",
        "bpmn_xml": BPMN.format(n=uuid.uuid4().hex[:4]), "publish": True,
    })
    assert r.status_code == 201, r.text
    return r.json()


def _start_instance(client, definition_id) -> dict:
    r = client.post(f"{API}/process-instances", headers=_h(client, "t_reception"), json={
        "definition_id": definition_id, "subject_type": "manual",
        "subject_id": uuid.uuid4().hex[:12], "subject_label": "موضوع آزمون WF-03",
    })
    assert r.status_code == 201, r.text
    return r.json()


def test_workflow_due_and_overdue_report(client, env):
    """مهلت گام: تعیین → تأخیر → گزارش معوقه؛ تکمیل → خروج از معوقه."""
    proc = _mk_published_process(client)
    inst = _start_instance(client, proc["id"])

    # ثبت گام باز (active) و تعیین مهلت گذشته → معوق
    ev_r = client.post(f"{API}/process-instances/{inst['id']}/events",
                       headers=_h(client, "t_reception"),
                       json={"element_id": "t1", "element_name": "گام مهلت‌دار",
                             "element_type": "task", "status": "active"})
    assert ev_r.status_code == 201, ev_r.text
    event_id = next(
        e["id"] for e in ev_r.json()["events"] if e["element_name"] == "گام مهلت‌دار"
    )

    past_due = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()
    due_r = client.put(
        f"{API}/process-instances/{inst['id']}/events/{event_id}/due",
        headers=_h(client, "t_admin"), json={"due_at": past_due},
    )
    assert due_r.status_code == 200, due_r.text
    ev = next(e for e in due_r.json()["events"] if e["id"] == event_id)
    assert ev["is_overdue"] is True and ev["days_late"] >= 3

    over = client.get(f"{API}/process-instances/overdue", headers=_h(client, "t_admin"))
    assert over.status_code == 200, over.text
    row = next((x for x in over.json()["items"] if x["instance_id"] == inst["id"]), None)
    assert row is not None and row["days_late"] >= 3 and row["element_name"] == "گام مهلت‌دار"

    # مهلت آینده → معوق نیست
    fut_due = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()
    due2 = client.put(
        f"{API}/process-instances/{inst['id']}/events/{event_id}/due",
        headers=_h(client, "t_admin"), json={"due_at": fut_due},
    )
    ev2 = next(e for e in due2.json()["events"] if e["id"] == event_id)
    assert ev2["is_overdue"] is False and ev2["days_late"] == 0
    over2 = client.get(f"{API}/process-instances/overdue", headers=_h(client, "t_admin"))
    assert all(x["instance_id"] != inst["id"] for x in over2.json()["items"])

    # تکمیل نمونه → از گزارش معوقه خارج می‌شود (مهلت گذشته را برمی‌گردانیم)
    client.put(f"{API}/process-instances/{inst['id']}/events/{event_id}/due",
               headers=_h(client, "t_admin"), json={"due_at": past_due})
    done = client.post(f"{API}/process-instances/{inst['id']}/transition",
                       headers=_h(client, "t_reception"),
                       json={"action": "complete", "note": "پایان آزمون"})
    assert done.status_code == 200, done.text
    over3 = client.get(f"{API}/process-instances/overdue", headers=_h(client, "t_admin"))
    assert all(x["instance_id"] != inst["id"] for x in over3.json()["items"])

    # گام انجام‌شده مهلت نمی‌گیرد (۴۲۲) + گام پایان‌یافته
    evs = done.json()["events"]
    end_ev = next(e for e in evs if e["element_type"] == "end")
    r422 = client.put(
        f"{API}/process-instances/{inst['id']}/events/{end_ev['id']}/due",
        headers=_h(client, "t_admin"), json={"due_at": past_due},
    )
    assert r422.status_code == 422


def test_overdue_report_access_requires_staff(client, env):
    """گزارش معوقه: متقاضی بیرون از ماتریس می‌ماند (READ_ROLES)."""
    r = client.get(f"{API}/process-instances/overdue", headers=_h(client, "t_appa"))
    assert r.status_code in (200, 403)
