"""فاز ۱۰۰ موج ۵ - REP-002: خروجی Excel/PDF همهٔ گزارش‌های مدیریتی.

گزارش شکاف سند (ماژول ۱۲ — «خروجی Excel/PDF همهٔ گزارش‌ها» باقی بود):
- ``result_to_xlsx``: خروجی گزارش‌ساز (دیتاست × بعد × سنجه) به Excel؛
- ``sections_to_xlsx``: تبدیل عمومی هر dict گزارش (summary / admin-dashboard)
  به بخش‌های Excel — هر کلید یک بخش (Sheet یا بلوک)؛
- ``summary_to_pdf``: گزارش مدیریتی PDF با فونت فارسی Vazirmatn و چینش
  راست‌به‌چپ (همان الگوی certificate_pdf: arabic_reshaper + python-bidi).

هیچ دادهٔ بالینی فردی در گزارش‌ها وجود ندارد (بند ۱۵ سند — تجمیعی و بی‌نام)؛
هر خروجی در Audit Log ثبت می‌شود (رخداد report.exported).
"""
from __future__ import annotations

import io
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font
from openpyxl.utils import get_column_letter

_FONT_NAME = "Vazirmatn"
_FONT_PATH = Path(__file__).resolve().parents[1] / "assets" / "Vazirmatn-Regular.ttf"


def _now_tehran_label() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


# --------------------------------------------------------------- Excel
def _style_header(ws, row_idx: int) -> None:
    for cell in ws[row_idx]:
        cell.font = Font(bold=True)
        cell.alignment = Alignment(horizontal="right")


def _autowidth(ws, min_w: int = 12, max_w: int = 60) -> None:
    for col in range(1, ws.max_column + 1):
        width = min_w
        for row in range(1, ws.max_row + 1):
            v = ws.cell(row=row, column=col).value
            if v is not None:
                width = max(width, min(max_w, len(str(v)) + 2))
        ws.column_dimensions[get_column_letter(col)].width = width


def _sheet_from_rows(ws, rows: list[list], header_row: bool = True) -> None:
    for r in rows:
        ws.append([_cell(v) for v in r])
    if header_row and rows:
        _style_header(ws, 1)
    _autowidth(ws)
    if ws.max_row:
        for row in ws.iter_rows():
            for c in row:
                c.alignment = Alignment(horizontal="right", vertical="center")


def _cell(v):
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return v
    if v is None:
        return ""
    return str(v)


def result_to_xlsx(data: dict) -> bytes:
    """خروجی Excel نتیجهٔ /reports/query — عنوان، پارامترها، جدول ردیف‌ها."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Report"
    rows: list[list] = [
        ["مجموعه‌داده", data.get("title") or ""],
        ["گروه‌بندی", data.get("group_by_title") or data.get("group_by") or ""],
        ["سنجه", data.get("metric_title") or data.get("metric") or ""],
        ["جمع", data.get("total") if data.get("total") is not None else ""],
        ["زمان تولید", data.get("generated_at") or _now_tehran_label()],
        [],
        ["ردیف", "برچسب", "مقدار"],
    ]
    for i, row in enumerate(data.get("rows") or [], 1):
        rows.append([i, row.get("label"), row.get("value")])
    _sheet_from_rows(ws, rows)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _flatten_value(prefix: str, value, rows: list[list], depth: int = 0) -> None:
    indent = "" if depth == 0 else "  " * depth
    if isinstance(value, dict):
        rows.append([f"{indent}{prefix}", "", ""])
        for k, v in value.items():
            _flatten_value(str(k), v, rows, depth + 1)
    elif isinstance(value, list):
        rows.append([f"{indent}{prefix} ({len(value)} ردیف)", "", ""])
        if value and all(isinstance(x, dict) for x in value):
            keys: list[str] = []
            for item in value:
                for k in item.keys():
                    if k not in keys:
                        keys.append(k)
            for item in value:
                rows.append([""] + [ _cell(item.get(k)) for k in keys ])
            if keys:
                rows.insert(len(rows) - len(value), [""] + keys)
        else:
            for item in value[:200]:
                rows.append(["", _cell(item)])
    else:
        rows.append([f"{indent}{prefix}", _cell(value)])


def sections_to_xlsx(title: str, data: dict) -> bytes:
    """تبدیل عمومی خروجی summary/admin-dashboard به یک Sheet با بخش‌های عنوان‌دار."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Dashboard"[:31]
    rows: list[list] = [[title], ["زمان تولید", _now_tehran_label()], []]
    for key, value in data.items():
        _flatten_value(key, value, rows, depth=1)
        rows.append([])
    _sheet_from_rows(ws, rows, header_row=False)
    ws["A1"].font = Font(bold=True, size=14)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# --------------------------------------------------------------- PDF
def _shape(text: str) -> str:
    """آماده‌سازی متن فارسی برای ReportLab (reshape + bidi)."""
    import arabic_reshaper
    from bidi.algorithm import get_display

    return get_display(arabic_reshaper.reshape(str(text)))


def _ensure_font():
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    if _FONT_NAME not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(_FONT_NAME, str(_FONT_PATH)))
    return _FONT_NAME


def summary_to_pdf(title: str, data: dict, meta: dict | None = None) -> bytes:
    """گزارش مدیریتی PDF — بخش‌بندی همان JSON گزارش؛ تجمیعی و بی‌نام."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
    )

    font = _ensure_font()
    h1 = ParagraphStyle("h1", fontName=font, fontSize=16, leading=22, alignment=2)
    h2 = ParagraphStyle("h2", fontName=font, fontSize=12, leading=18, alignment=2)
    body = ParagraphStyle("body", fontName=font, fontSize=9, leading=14, alignment=2)

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4, topMargin=18 * mm, bottomMargin=16 * mm,
        leftMargin=16 * mm, rightMargin=16 * mm, title=title,
    )
    story: list = [Paragraph(_shape(title), h1),
                   Spacer(1, 4 * mm),
                   Paragraph(_shape(f"زمان تولید: {_now_tehran_label()}"), body),
                   Spacer(1, 6 * mm)]

    for key, value in (data or {}).items():
        story.append(Paragraph(_shape(key), h2))
        story.append(Spacer(1, 2 * mm))
        flat: list[list] = []
        _flatten_value(key, value, flat, depth=0)
        table_rows = []
        for r in flat[:120]:
            cells = [_shape(str(c)) if str(c) != "" else "" for c in r[:3]]
            while len(cells) < 2:
                cells.append("")
            table_rows.append(cells)
        if table_rows:
            t = Table(table_rows, colWidths=[70 * mm, 50 * mm, 50 * mm])
            t.setStyle(TableStyle([
                ("FONTNAME", (0, 0), (-1, -1), font),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#1f3a5f")),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#d5d9e0")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (0, 0), (-1, -1), "RIGHT"),
                ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.white, colors.HexColor("#f4f6fa")]),
            ]))
            story.append(t)
        story.append(Spacer(1, 4 * mm))

    for k, v in (meta or {}).items():
        story.append(Paragraph(_shape(f"{k}: {v}"), body))

    doc.build(story)
    return buf.getvalue()
