"""Read the Questions worksheet without evaluating formulas."""
from zipfile import ZipFile

from openpyxl import load_workbook

HEADERS = ("type", "question", "option1", "option2", "option3", "option4", "correct", "score", "explanation", "category")


def read_questions(stream, existing: set[str]) -> dict:
    with ZipFile(stream) as archive:
        if sum(entry.file_size for entry in archive.infolist()) > 16 * 1024 * 1024:
            raise ValueError("حجم بازشده فایل اکسل بیش از حد مجاز است")
    stream.seek(0)
    workbook = load_workbook(stream, read_only=True, data_only=False, keep_links=False)
    try:
        sheet = workbook["Questions"]
        rows = sheet.iter_rows(max_col=len(HEADERS), values_only=True)
        if tuple(next(rows, ())) != HEADERS:
            raise ValueError("ستون‌های شیت Questions برابر قالب نمونه نیستند")
        valid, errors, warnings = [], [], []
        seen = set(existing)
        for row_number, values in enumerate(rows, start=2):
            if row_number > 201:
                raise ValueError("حداکثر ۲۰۰ ردیف سؤال مجاز است")
            if not any(value is not None for value in values):
                continue
            kind, prompt, *rest = values
            options, correct, score = rest[:4], rest[4], rest[5]
            explanation, category = rest[6:]
            prompt = prompt.strip() if isinstance(prompt, str) else ""
            score = 1 if score is None else score
            if kind not in ("mcq", "essay"):
                errors.append({"row": row_number, "message": "نوع سؤال باید mcq یا essay باشد"})
                continue
            bad_choices = (
                any(not isinstance(option, str) or not 1 <= len(option.strip()) <= 1000 or option.startswith("=") for option in options)
                or type(correct) is not int or not 1 <= correct <= 4
            ) if kind == "mcq" else any(value is not None for value in [*options, correct])
            if (
                not 3 <= len(prompt) <= 1000 or prompt.startswith("=")
                or bad_choices
                or type(score) is not int or not 1 <= score <= 10_000
                or (explanation is not None and (not isinstance(explanation, str) or len(explanation) > 4000 or explanation.startswith("=")))
                or (category is not None and (not isinstance(category, str) or len(category) > 120 or category.startswith("=")))
            ):
                errors.append({"row": row_number, "message": "متن، چهار گزینه، پاسخ صحیح (۱ تا ۴) یا امتیاز نامعتبر است"})
                continue
            key = " ".join(prompt.casefold().split())
            if key in seen:
                warnings.append({"row": row_number, "message": "متن سؤال تکراری است"})
            seen.add(key)
            valid.append({"row": row_number, "kind": kind, "prompt": prompt,
                          "options": [option.strip() for option in options] if kind == "mcq" else [],
                          "correct_index": correct - 1 if kind == "mcq" else 0, "points": score, "explanation": explanation, "category": category})
        if not valid and not errors:
            raise ValueError("فایل هیچ سؤالی ندارد")
        return {"items": valid, "errors": errors, "warnings": warnings}
    finally:
        workbook.close()
