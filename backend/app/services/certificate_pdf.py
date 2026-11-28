from io import BytesIO
from pathlib import Path

import arabic_reshaper
from bidi.algorithm import get_display
from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject
from reportlab.graphics import renderPDF
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

FONT = "AcademyVazirmatn"
pdfmetrics.registerFont(TTFont(FONT, str(Path(__file__).resolve().parents[1] / "assets" / "Vazirmatn-Regular.ttf")))
DEFAULT_POSITIONS = {
    "holder": {"x": 50, "y": 36, "size": 30},
    "course": {"x": 50, "y": 52, "size": 23},
    "date": {"x": 20, "y": 73, "size": 14},
    "score": {"x": 50, "y": 66, "size": 14},
    "serial": {"x": 50, "y": 80, "size": 14},
    "qr": {"x": 82, "y": 75, "size": 80},
}


def _pdf_background(data: bytes):
    reader = PdfReader(BytesIO(data), strict=True)
    if reader.is_encrypted or len(reader.pages) != 1:
        raise ValueError("قالب PDF باید یک صفحه و بدون رمز باشد")
    page = reader.pages[0]
    page.transfer_rotation_to_content()
    page.pop(NameObject("/Annots"), None)
    if not all(100 <= float(side) <= 3000 for side in (page.mediabox.width, page.mediabox.height)):
        raise ValueError("ابعاد قالب PDF نامعتبر است")
    return page


def validate_background(data: bytes, suffix: str) -> tuple[str, bytes]:
    if suffix == ".pdf" and data.startswith(b"%PDF-"):
        page = _pdf_background(data)
        writer = PdfWriter()
        writer.add_blank_page(float(page.mediabox.width), float(page.mediabox.height)).merge_page(page)
        target = BytesIO()
        writer.write(target)
        return "application/pdf", target.getvalue()
    formats = {".png": "PNG", ".jpg": "JPEG", ".jpeg": "JPEG"}
    with Image.open(BytesIO(data)) as image:
        if formats.get(suffix) != image.format or not (100 <= image.width <= 4000 and 100 <= image.height <= 4000):
            raise ValueError("نوع یا ابعاد تصویر قالب معتبر نیست")
        output = BytesIO()
        image.convert("RGB").save(output, format="PNG")
    return "image/png", output.getvalue()


def render_certificate(template, values: dict[str, str], verify_url: str) -> bytes:
    width, height = 842.0, 595.0
    background = None
    image = None
    if template and template.media_type == "application/pdf":
        reader = PdfReader(BytesIO(template.background))
        background = reader.pages[0]
        width, height = float(background.mediabox.width), float(background.mediabox.height)
    elif template:
        image = ImageReader(BytesIO(template.background))
        image_width, image_height = image.getSize()
        height = width * image_height / image_width

    positions = template.positions if template else DEFAULT_POSITIONS
    result = BytesIO()
    canvas = Canvas(result, pagesize=(width, height))
    if image is not None:
        canvas.drawImage(image, 0, 0, width=width, height=height)
    if template is None:
        canvas.setStrokeColorRGB(0.52, 0.26, 0.34)
        canvas.rect(18, 18, width - 36, height - 36, stroke=1)
        canvas.setFont(FONT, 34)
        canvas.drawCentredString(width / 2, height * 0.81, get_display(arabic_reshaper.reshape("گواهی آکادمی رز")))
    for key, text in values.items():
        position = positions[key]
        x = width * position["x"] / 100
        y = height * (1 - position["y"] / 100)
        visual = get_display(arabic_reshaper.reshape(text))
        size = position["size"]
        measured = pdfmetrics.stringWidth(visual, FONT, size)
        boundary = min(x, width - x) * 1.9
        canvas.setFont(FONT, max(1, size * min(1.0, boundary / measured)) if measured else size)
        canvas.drawCentredString(x, y, visual)
    qr = QrCodeWidget(verify_url)
    x1, y1, x2, y2 = qr.getBounds()
    pos = positions["qr"]
    center_x = width * pos["x"] / 100
    center_y = height * (1 - pos["y"] / 100)
    size = min(pos["size"], 2 * min(center_x, width - center_x, center_y, height - center_y))
    drawing = Drawing(size, size, transform=[size / (x2 - x1), 0, 0, size / (y2 - y1), 0, 0])
    drawing.add(qr)
    canvas.setFillColorRGB(1, 1, 1)
    x, y = center_x - size / 2, center_y - size / 2
    canvas.rect(x, y, size, size, stroke=0, fill=1)
    renderPDF.draw(drawing, canvas, x, y)
    canvas.showPage()
    canvas.save()

    if background is None:
        return result.getvalue()
    writer = PdfWriter()
    background.merge_page(PdfReader(result).pages[0])
    writer.add_page(background)
    final = BytesIO()
    writer.write(final)
    return final.getvalue()
