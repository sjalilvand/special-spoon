"""فاز ۱۰۰ — موج اول سند اجرایی: COUN-001/002، BOOK-003، PROC-001، BRANCH-001، FORM-002."""
import io
import uuid as _uuid
from datetime import date, datetime, timedelta, timezone

import openpyxl
from fastapi.testclient import TestClient

from conftest import bearer, login

from app.db.session import SessionLocal
from app.models.appointment import Appointment
from app.models.forms import FormTemplate
from app.models.org_contract import Contract, Organization
from app.models.people import Counselor
from app.services.standard_forms import STANDARD_FORM_CODES, seed_standard_forms

API = "/api/v1"

BPMN = """<?xml version="1.0" encoding="UTF-8"?>
<b:definitions xmlns:b="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Defs_1" targetNamespace="http://example.com/bpmn">
  <b:process id="P1" name="فرایند آزمون" isExecutable="true">
    <b:startEvent id="Start_1" name="شروع"/>
    <b:endEvent id="End_1" name="پایان"/>
    <b:sequenceFlow id="F1" sourceRef="Start_1" targetRef="End_1"/>
  </b:process>
</b:definitions>"""


def _admin(client: TestClient) -> dict:
    return bearer(login(client, "t_admin"))


def _mk_counselor(db, code: str, **kw) -> Counselor:
    c = Counselor(counselor_code=code, first_name="فاز۱۰۰", last_name=code, status="active", **kw)
    db.add(c)
    db.commit()
    return c


# ---------------- COUN-001: انقضای مجوز/قرارداد ----------------

def test_contract_end_date_roundtrip(client: TestClient, env):
    h = _admin(client)
    code = f"PH100-{_uuid.uuid4().hex[:8]}"
    end = (date.today() + timedelta(days=45)).isoformat()
    r = client.post(f"{API}/counselors", headers=h, json={
        "counselor_code": code, "first_name": "قراردادی", "last_name": "آزمون",
        "license_expiry_date": (date.today() + timedelta(days=400)).isoformat(),
        "contract_end_date": end,
    })
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["contract_end_date"] == end
    assert body["license_state"] == "ok"
    assert body["contract_state"] == "expiring_soon"

    new_end = (date.today() + timedelta(days=800)).isoformat()
    r2 = client.patch(f"{API}/counselors/{body['id']}", headers=h, json={"contract_end_date": new_end})
    assert r2.status_code == 200, r2.text
    assert r2.json()["contract_end_date"] == new_end
    assert r2.json()["contract_state"] == "ok"


def test_expiring_credentials(client: TestClient, env):
    h = _admin(client)
    db = SessionLocal()
    try:
        soon = _mk_counselor(db, f"PH100-S-{_uuid.uuid4().hex[:6]}",
                             license_expiry_date=date.today() + timedelta(days=10))
        expired = _mk_counselor(db, f"PH100-E-{_uuid.uuid4().hex[:6]}",
                                license_expiry_date=date.today() - timedelta(days=5))
        far = _mk_counselor(db, f"PH100-F-{_uuid.uuid4().hex[:6]}",
                            license_expiry_date=date.today() + timedelta(days=500))
        r = client.get(f"{API}/counselors/expiring-credentials?days=90", headers=h)
        assert r.status_code == 200, r.text
        items = {i["counselor_code"]: i for i in r.json()["items"]}
        assert soon.counselor_code in items and items[soon.counselor_code]["license_state"] == "expiring_soon"
        assert expired.counselor_code in items and items[expired.counselor_code]["license_state"] == "expired"
        assert far.counselor_code not in items
    finally:
        db.close()


def test_expiring_credentials_forbidden_for_applicant(client: TestClient, env):
    token = login(client, "t_appa")
    r = client.get(f"{API}/counselors/expiring-credentials", headers=bearer(token))
    assert r.status_code == 403


# ---------------- COUN-002: خروجی Excel ----------------

def test_export_xlsx(client: TestClient, env):
    h = _admin(client)
    db = SessionLocal()
    try:
        _mk_counselor(db, f"PH100-X-{_uuid.uuid4().hex[:6]}", specialty="روان‌درمانی")
        r = client.get(f"{API}/counselors/export.xlsx?specialty=روان‌درمانی", headers=h)
        assert r.status_code == 200, r.text
        assert r.headers["content-type"].startswith(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        wb = openpyxl.load_workbook(io.BytesIO(r.content))
        ws = wb.active
        assert ws.max_row >= 2
        assert ws.cell(row=1, column=1).value == "کد مشاور"
    finally:
        db.close()


def test_export_xlsx_forbidden_for_reception(client: TestClient, env):
    token = login(client, "t_reception")
    r = client.get(f"{API}/counselors/export.xlsx", headers=bearer(token))
    assert r.status_code == 403


# ---------------- BOOK-003: گزارش بهره‌وری ----------------

def test_counselor_utilization_report(client: TestClient, env):
    h = _admin(client)
    db = SessionLocal()
    try:
        c = db.query(Counselor).filter(Counselor.counselor_code == "TC-A").one()
        at = datetime.now().replace(hour=11, minute=0, second=0, microsecond=0) - timedelta(days=2)
        ap = Appointment(case_id=env["case"].id, counselor_id=c.id, scheduled_at=at,
                         duration_minutes=45, status="done")
        db.add(ap)
        db.commit()
        df = (at - timedelta(days=1)).isoformat()
        dt = (at + timedelta(days=1)).isoformat()
        r = client.get(
            f"{API}/appointments/reports/counselor-utilization?date_from={df}&date_to={dt}&counselor_id={c.id}",
            headers=h,
        )
        assert r.status_code == 200, r.text
        items = r.json()["items"]
        assert len(items) == 1
        row = items[0]
        assert row["counselor_code"] == "TC-A"
        assert row["done"] == 1
        assert row["booked_minutes"] == 45
        assert row["booked_hours"] == 0.8 or row["booked_hours"] == 0.75
    finally:
        db.close()


# ---------------- PROC-001: مهلت انجام و هشدار تأخیر ----------------

def test_process_due_at_and_overdue(client: TestClient, env):
    h = _admin(client)
    code = f"PH100-{_uuid.uuid4().hex[:6].upper()}"
    r = client.post(f"{API}/processes", headers=h, json={
        "code": code, "title": "فرایند فاز ۱۰۰", "bpmn_xml": BPMN, "publish": True,
    })
    assert r.status_code == 201, r.text
    definition_id = r.json()["id"]

    r2 = client.post(f"{API}/process-instances", headers=h, json={
        "definition_id": definition_id, "subject_type": "manual",
        "subject_id": f"ph100-{_uuid.uuid4().hex[:8]}", "subject_label": "نمونهٔ فاز ۱۰۰",
    })
    assert r2.status_code == 201, r2.text
    instance_id = r2.json()["id"]

    past = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()
    r3 = client.patch(f"{API}/process-instances/{instance_id}/due-at", headers=h,
                      json={"due_at": past})
    assert r3.status_code == 200, r3.text
    assert r3.json()["is_overdue"] is True

    r4 = client.get(f"{API}/processes/overdue", headers=h)
    assert r4.status_code == 200, r4.text
    ids = {i["id"] for i in r4.json()["items"]}
    assert instance_id in ids
    mine = next(i for i in r4.json()["items"] if i["id"] == instance_id)
    assert mine["days_overdue"] >= 2

    r5 = client.patch(f"{API}/process-instances/{instance_id}/due-at", headers=h,
                      json={"due_at": None})
    assert r5.status_code == 200
    assert r5.json()["is_overdue"] is False
    assert r5.json()["due_at"] is None


# ---------------- BRANCH-001: عملکرد شعبه و انقضای قرارداد ----------------

def test_branch_performance(client: TestClient, env):
    h = _admin(client)
    slug = f"ph100-{_uuid.uuid4().hex[:8]}"
    r = client.post(f"{API}/clinics", headers=h, json={"name": "کلینیک فاز ۱۰۰", "slug": slug})
    assert r.status_code == 201, r.text
    clinic_id = r.json()["id"]
    r2 = client.post(f"{API}/clinics/{clinic_id}/branches", headers=h, json={"name": "شعبهٔ فاز ۱۰۰"})
    assert r2.status_code == 201, r.text
    branch_id = r2.json()["id"]

    db = SessionLocal()
    try:
        c = _mk_counselor(db, f"PH100-B-{_uuid.uuid4().hex[:6]}", branch_id=_uuid.UUID(branch_id))
        at = datetime.now().replace(hour=12, minute=0, second=0, microsecond=0) - timedelta(days=3)
        db.add(Appointment(case_id=env["case"].id, counselor_id=c.id, scheduled_at=at,
                           duration_minutes=60, status="done"))
        db.commit()
        df = (at - timedelta(days=1)).isoformat()
        dt = (at + timedelta(days=1)).isoformat()
        r3 = client.get(
            f"{API}/branches/{branch_id}/performance?date_from={df}&date_to={dt}", headers=h)
        assert r3.status_code == 200, r3.text
        body = r3.json()
        assert body["branch_name"] == "شعبهٔ فاز ۱۰۰"
        assert body["counselors_total"] == 1
        assert body["appointments"]["done"] == 1
        assert body["appointments"]["booked_minutes"] == 60
    finally:
        db.close()


def test_expiring_org_contracts(client: TestClient, env):
    h = _admin(client)
    slug = f"org-ph100-{_uuid.uuid4().hex[:8]}"
    r = client.post(f"{API}/organizations", headers=h, json={"name": "سازمان فاز ۱۰۰", "slug": slug})
    assert r.status_code == 201, r.text
    org_id = r.json()["id"]
    r2 = client.post(f"{API}/organizations/{org_id}/contracts", headers=h, json={
        "title": "قرارداد فاز ۱۰۰", "coverage_percent": 50,
        "valid_from": date.today().isoformat(),
        "valid_to": (date.today() + timedelta(days=20)).isoformat(),
    })
    assert r2.status_code == 201, r2.text
    contract_id = r2.json()["id"]

    db = SessionLocal()
    try:
        c = db.get(Contract, _uuid.UUID(contract_id))
        c.status = "active"
        db.commit()
    finally:
        db.close()

    r3 = client.get(f"{API}/contracts/expiring?days=90", headers=h)
    assert r3.status_code == 200, r3.text
    ids = {i["id"] for i in r3.json()["items"]}
    assert contract_id in ids
    mine = next(i for i in r3.json()["items"] if i["id"] == contract_id)
    assert mine["state"] == "expiring_soon"
    assert mine["days_left"] <= 20


# ---------------- FORM-002: کتابخانهٔ فرم‌های استاندارد ----------------

def test_seed_standard_forms():
    db = SessionLocal()
    try:
        first = seed_standard_forms(db)
        assert first["total"] == 13
        codes = {
            row for row in db.query(FormTemplate.code).all() for row in [row[0]]
            if row in STANDARD_FORM_CODES
        }
        assert len(codes) == 13
        second = seed_standard_forms(db)
        assert second["created"] == 0 and second["updated"] == 13
        # انواع فیلد فقط از FIELD_TYPES فرم‌ساز
        tmpl = db.query(FormTemplate).filter(FormTemplate.code == "std-intake-primary").one()
        assert tmpl.fields[0]["type"] == "heading"
        assert any(f.get("required") for f in tmpl.fields)
    finally:
        db.close()
