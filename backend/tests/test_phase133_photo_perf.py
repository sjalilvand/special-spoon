# -*- coding: utf-8 -*-
"""فاز ۱۳۳/رفع — کارایی و پایداری عکس مشاوران (عارضهٔ میدانی ۱۳ آذر):
بندانگشتی ۲۵۶px با Pillow، کش نسخه‌دار (immutable) و ETag/304 برای URL بدون نسخه،
و ترتیب «مشاوران عکس‌داردار اول» در فهرست عمومی."""
from pathlib import Path

from PIL import Image


def _mk_image(root: Path) -> str:
    """یک عکس واقعی ۸۰۰×۶۰۰ زیر ریشهٔ uploads موقت می‌سازد؛ مسیر نسبی برمی‌گرداند."""
    folder = Path(root) / "rosepro" / "perf"
    folder.mkdir(parents=True, exist_ok=True)
    f = folder / "photo_test.jpg"
    Image.new("RGB", (800, 600), (200, 30, 60)).save(f, "JPEG", quality=95)
    return "rosepro/perf/photo_test.jpg"


def test_photo_first_ordering_and_thumb_url(client, env):
    """مشاور عکس‌داردار باید پیش از بی‌عکس‌ها بیاید و photo_url نسخه‌دار thumb باشد."""
    db = env["db"]
    c_a, c_b = env["counselor_a"], env["counselor_b"]
    saved_a, saved_b = c_a.photo_path, c_b.photo_path
    try:
        c_a.photo_path = "rosepro/x/p.jpg"  # بدون فایل واقعی — کافی برای ترتیب و URL
        db.commit()
        r = client.get("/api/v1/public/counselors")
        assert r.status_code == 200
        items = r.json()["items"]
        ids = [x["id"] for x in items]
        assert ids.index(str(c_a.id)) < ids.index(str(c_b.id)), \
            "عکس‌داردار باید اول بیاید حتی با امتیاز/نام بدتر"
        item = next(x for x in items if x["id"] == str(c_a.id))
        assert "t=thumb" in item["photo_url"] and "v=" in item["photo_url"]
        no_photo = next(x for x in items if x["id"] == str(c_b.id))
        assert no_photo["photo_url"] is None
    finally:
        c_a.photo_path, c_b.photo_path = saved_a, saved_b
        db.commit()


def test_thumb_smaller_and_disk_cached(client, env, tmp_path, monkeypatch):
    """?t=thumb باید بندانگشتی کوچک‌تر بدهد و فایل thumb را روی دیسک بسازد."""
    from app.api.v1 import public as public_mod

    rel = _mk_image(tmp_path)
    monkeypatch.setattr(public_mod.settings, "upload_dir", str(tmp_path))
    db = env["db"]
    c_a = env["counselor_a"]
    saved = c_a.photo_path
    try:
        c_a.photo_path = rel
        db.commit()
        r = client.get(
            f"/api/v1/public/counselors/{c_a.id}/photo?t=thumb&v={Path(rel).name}"
        )
        assert r.status_code == 200
        assert r.headers["content-type"] == "image/jpeg"
        assert "immutable" in r.headers["cache-control"]
        original = (Path(tmp_path) / rel).read_bytes()
        assert len(r.content) < len(original), "بندانگشتی باید کوچک‌تر از اصل باشد"
        thumb = (Path(tmp_path) / rel).with_name(Path(rel).name + ".thumb.jpg")
        assert thumb.is_file(), "فایل بندانگشتی باید روی دیسک کش شود"
    finally:
        c_a.photo_path = saved
        db.commit()


def test_full_photo_no_cache_and_304(client, env, tmp_path, monkeypatch):
    """URL بدون v (پنل): no-cache + ETag → پاسخ 304 با If-None-Match همسان."""
    from app.api.v1 import public as public_mod

    rel = _mk_image(tmp_path)
    monkeypatch.setattr(public_mod.settings, "upload_dir", str(tmp_path))
    db = env["db"]
    c_a = env["counselor_a"]
    saved = c_a.photo_path
    try:
        c_a.photo_path = rel
        db.commit()
        r1 = client.get(f"/api/v1/public/counselors/{c_a.id}/photo")
        assert r1.status_code == 200
        original = (Path(tmp_path) / rel).read_bytes()
        assert r1.content == original, "بدون t=thumb باید فایل کامل سرو شود"
        assert r1.headers["cache-control"] == "no-cache"
        etag = r1.headers["etag"]
        r2 = client.get(
            f"/api/v1/public/counselors/{c_a.id}/photo",
            headers={"if-none-match": etag},
        )
        assert r2.status_code == 304
    finally:
        c_a.photo_path = saved
        db.commit()


def test_corrupt_file_falls_back_to_original(client, env, tmp_path, monkeypatch):
    """فایل خراب → ساخت بندانگشتی شکست می‌خورد → اصل سرو شود (بدون 500)."""
    from app.api.v1 import public as public_mod

    folder = Path(tmp_path) / "rosepro" / "bad"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "broken.jpg").write_bytes(b"this is not an image")
    monkeypatch.setattr(public_mod.settings, "upload_dir", str(tmp_path))
    db = env["db"]
    c_a = env["counselor_a"]
    saved = c_a.photo_path
    try:
        c_a.photo_path = "rosepro/bad/broken.jpg"
        db.commit()
        r = client.get(f"/api/v1/public/counselors/{c_a.id}/photo?t=thumb")
        assert r.status_code == 200
        assert r.content == b"this is not an image"
    finally:
        c_a.photo_path = saved
        db.commit()
