# -*- coding: utf-8 -*-
"""فاز ۱۲۰ — درج/به‌روزرسانی ۱۴ آزمون داشبورد (idempotent).

- بانک سؤال‌ها از psych_seed/tests_v2.json (استخراج از سند پیوست کاربر)
- امتیاز همهٔ گویه‌های معکوس/کلید ویژه از پیش در score گزینه‌ها بسته‌بندی شده
- ابزار موجود با همان slug: سؤال/بازه/مقیاس از نو؛ ۴ ابزار جدید ساخته می‌شود
- عکس‌های ماتریس ریون در uploads/psych_images/raven کپی می‌شود
- قیمت دست‌نخورده می‌ماند (پیش‌فرض ۰ = رایگان؛ قیمت‌گذاری از پنل)
"""
import json
import shutil
from pathlib import Path

from sqlalchemy import select

from app.db.session import SessionLocal
from app.models.psych_test import (
    PsychInterpretation,
    PsychQuestion,
    PsychScale,
    PsychStatus,
    PsychTest,
)

BASE = Path(__file__).resolve().parent
SEED = BASE / "psych_seed" / "tests_v2.json"
IMG_SRC = BASE / "psych_seed" / "raven_images"
IMG_DST = BASE / "uploads" / "psych_images" / "raven"


def _scale_max_for(db_questions, match_names) -> float:
    mx = 0
    for q in db_questions:
        if q.subscale and q.subscale in (match_names or []):
            opts = q.options or []
            if opts:
                mx += max(int(o.get("score", 0)) for o in opts)
    return mx


def main() -> int:
    docs = json.loads(SEED.read_text(encoding="utf-8"))
    db = SessionLocal()
    created, updated = [], []
    try:
        for doc in docs:
            slug = doc["slug"]
            t = db.scalars(select(PsychTest).where(PsychTest.slug == slug)).first()
            if t is None:
                t = PsychTest(
                    slug=slug, title=doc["title"], description=doc["description"],
                    status=PsychStatus.PUBLISHED,
                    review_note="فاز ۱۲۰ — درج اولیه بانک ۱۴ آزمون داشبورد (seed)",
                    estimated_minutes=doc.get("estimated_minutes"),
                    accent_color=doc.get("accent_color"),
                )
                db.add(t)
                db.flush()
                created.append(slug)
            else:
                t.title = doc["title"]
                t.description = doc["description"]
                t.estimated_minutes = doc.get("estimated_minutes")
                t.accent_color = doc.get("accent_color")
                updated.append(slug)

            for q in db.scalars(select(PsychQuestion).where(PsychQuestion.test_id == t.id)).all():
                db.delete(q)
            for i in db.scalars(select(PsychInterpretation).where(PsychInterpretation.test_id == t.id)).all():
                db.delete(i)
            for s in db.scalars(select(PsychScale).where(PsychScale.test_id == t.id)).all():
                db.delete(s)
            db.flush()

            questions = []
            for idx, q in enumerate(doc["questions"]):
                img = q.get("image")
                obj = PsychQuestion(
                    test_id=t.id,
                    prompt=q["prompt"].strip(),
                    options=q["options"],
                    subscale=q.get("subscale"),
                    image_path=img,
                    sort_order=idx,
                )
                db.add(obj)
                questions.append(obj)
            db.flush()

            for idx, band in enumerate(doc["interpretations"]):
                db.add(PsychInterpretation(
                    test_id=t.id,
                    score_min=int(band["score_min"]),
                    score_max=int(band["score_max"]),
                    label=band["label"].strip(),
                    guidance=band.get("guidance"),
                    sort_order=idx,
                ))

            # مقیاس‌ها — سطح‌های نسبی به بازهٔ خام تبدیل می‌شود
            for sc in doc["scales"]:
                smax = _scale_max_for(questions, sc.get("match_names"))
                levels = None
                if sc.get("levels_absolute"):
                    levels = [{"min": l["min"], "max": l["max"], "label": l["label"], "text": l.get("text", "")}
                              for l in sc["levels_absolute"]]
                elif sc.get("levels_ratio"):
                    levels = []
                    for l in sc["levels_ratio"]:
                        levels.append({
                            "min": round(float(l["ratio"]) * smax, 2) if smax else 0,
                            "max": smax,
                            "label": l["label"],
                            "text": "",
                        })
                db.add(PsychScale(
                    test_id=t.id,
                    key=sc["key"],
                    title=sc["title"],
                    description=sc.get("description"),
                    match_names=sc.get("match_names"),
                    levels=levels,
                    direction=sc.get("direction", "balanced"),
                ))
            db.flush()

        # کپی عکس‌های ریون
        if IMG_SRC.is_dir():
            IMG_DST.mkdir(parents=True, exist_ok=True)
            copied = 0
            for f in sorted(IMG_SRC.iterdir()):
                dst = IMG_DST / f.name
                if not dst.exists():
                    shutil.copyfile(f, dst)
                    copied += 1
            print(f"[images] ریون: {copied} فایل جدید کپی شد → {IMG_DST}")

        db.commit()
        print(f"[seed_phase120] جدید: {created} | به‌روزرسانی: {updated}")
        print(f"[seed_phase120] جمع سؤال‌ها: {sum(len(d['questions']) for d in docs)}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
