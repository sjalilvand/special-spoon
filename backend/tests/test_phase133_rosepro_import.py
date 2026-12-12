# -*- coding: utf-8 -*-
"""فاز ۱۳۳ — ورود مشاوران و مدارک از کارتابل رزپرو (جهت درست انتقال):
- مشاورِ نبود → ساخت با record_source='excel' + عکس/مدارک با وضعیت pending
- مشاورِ بود → update-if-exists نام/موبایل بدون ساخت رکورد دوم
- اجرای مکرر idempotent است (بدون تکرار ردیف/فایل)
- نسخهٔ جدید فایل → بروزرسانی مدرک؛ مدرکِ تأییدشده دوباره «در انتظار تایید» می‌شود
- کدملی نامعتبر فقط خطای مستقل همان رکورد است و بقیه ثبت می‌شوند
"""
import base64
import secrets

import pytest
from sqlalchemy import select

from app.models.catalog import CounselorCredential
from app.models.people import Counselor
from app.services.rosepro_import import import_export, normalize_national_id

IMG = b"photo-bytes-1"
DEED = b"deed-pdf-bytes-1"
PERMIT = b"permit-bytes-1"


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


@pytest.fixture()
def nid():
    """کدملی یکتا در هر تست — فقط رقم (دیتابیس تست بین تست‌ها مشترک است)"""
    return "00" + "".join(secrets.choice("0123456789") for _ in range(8))


@pytest.fixture()
def payload(nid):
    return {"counselors": [
        {"national_id": nid, "first_name": "سارا", "last_name": "محمدی",
         "mobile": "09121234567",
         "documents": [
             {"doc_type": "personal_photo", "filename": "personal.jpg", "content_b64": _b64(IMG)},
             {"doc_type": "deed_photo", "filename": "سند.pdf", "content_b64": _b64(DEED)},
             {"doc_type": "permit_photo", "filename": "permit.jpg", "content_b64": _b64(PERMIT)},
         ]},
        {"national_id": "abc", "first_name": "بدون", "last_name": "کدملی", "documents": []},
    ]}


def test_normalize_national_id_matches_cartable():
    assert normalize_national_id("123456789") == "0123456789"
    assert normalize_national_id("۱۲۳۴۵۶۷۸۹") == "0123456789"
    assert normalize_national_id(" ۹۱۲۳۴۵۶۷۸ ") == "0912345678"
    assert normalize_national_id("abc") == "abc"


def test_import_creates_counselor_and_pending_credentials(client, env, payload, tmp_path, nid):
    db = env["db"]
    summary = import_export(db, payload, upload_root=tmp_path)
    assert summary["counselors_created"] == 1
    assert summary["photos_updated"] == 1 and summary["credentials_created"] == 2
    assert [e["national_id"] for e in summary["errors"]] == ["abc"], "رکورد بی‌کدملی خطای مستقل"

    c = db.scalar(select(Counselor).where(Counselor.national_id == nid))
    assert c.counselor_code == f"C-{nid}" and c.record_source == "excel"
    assert c.status == "active" and c.first_name == "سارا"
    assert c.photo_path and (tmp_path / c.photo_path).read_bytes() == IMG

    creds = db.scalars(
        select(CounselorCredential).where(CounselorCredential.counselor_id == c.id)
    ).all()
    assert sorted(x.kind for x in creds) == ["deed_photo", "license"]
    assert all(x.verification_status == "pending" for x in creds), "همه در انتظار تایید مدیر"
    assert all(x.external_key and x.external_key.startswith("rosepro:") for x in creds)
    deed = next(x for x in creds if x.kind == "deed_photo")
    assert (tmp_path / deed.file_path).read_bytes() == DEED
    assert deed.title.startswith("سند")


def test_import_is_idempotent(client, env, payload, tmp_path, nid):
    db = env["db"]
    import_export(db, payload, upload_root=tmp_path)
    run2 = import_export(db, payload, upload_root=tmp_path)
    assert run2["counselors_created"] == 0 and run2["credentials_created"] == 0
    assert run2["photos_updated"] == 0 and run2["credentials_updated"] == 0
    assert run2["photos_skipped"] == 1 and run2["credentials_skipped"] == 2

    c = db.scalar(select(Counselor).where(Counselor.national_id == nid))
    creds = db.scalars(
        select(CounselorCredential).where(CounselorCredential.counselor_id == c.id)
    ).all()
    assert len(creds) == 2, "اجراهای مکرر ردیف تکراری نمی‌سازند"
    assert db.scalar(select(Counselor).where(Counselor.counselor_code == f"C-{nid}"))


def test_import_updates_existing_counselor(client, env, payload, tmp_path, nid):
    db = env["db"]
    existing = Counselor(counselor_code="X-1", first_name="قدیم", last_name="نام",
                         national_id=nid, status="active", record_source="excel")
    db.add(existing)
    db.commit()

    summary = import_export(db, payload, upload_root=tmp_path)
    assert summary["counselors_created"] == 0
    assert summary["counselors_updated"] == 1
    db.refresh(existing)
    assert existing.first_name == "سارا" and existing.work_mobile == "09121234567"
    # مدارک روی همان رکورد ثبت شده‌اند، نه رکورد دوم
    creds = db.scalars(
        select(CounselorCredential).where(CounselorCredential.counselor_id == existing.id)
    ).all()
    assert len(creds) == 2


def test_new_version_resets_approved_to_pending(client, env, payload, tmp_path, nid):
    db = env["db"]
    import_export(db, payload, upload_root=tmp_path)
    deed = db.scalar(
        select(CounselorCredential).where(
            CounselorCredential.external_key == f"rosepro:{nid}:deed_photo:سند.pdf"
        )
    )
    deed.verification_status = "approved"  # مدیر در پنل تایید کرده
    db.commit()

    # اجرای دوباره با همان محتوا → skip؛ تایید دست‌نخورده می‌ماند
    run2 = import_export(db, payload, upload_root=tmp_path)
    db.refresh(deed)
    assert run2["credentials_skipped"] == 2 and deed.verification_status == "approved"

    # نسخهٔ جدید سند در کارتابل → بروزرسانی فایل + بازگشت به «در انتظار تایید»
    payload2 = {"counselors": [{
        "national_id": nid, "first_name": "سارا", "last_name": "محمدی",
        "documents": [{"doc_type": "deed_photo", "filename": "سند.pdf",
                       "content_b64": _b64(b"deed-pdf-NEW-VERSION")}],
    }]}
    run3 = import_export(db, payload2, upload_root=tmp_path)
    db.refresh(deed)
    assert run3["credentials_updated"] == 1
    assert deed.verification_status == "pending", "نسخهٔ جدید باید دوباره تایید شود"
    assert (tmp_path / deed.file_path).read_bytes() == b"deed-pdf-NEW-VERSION"
