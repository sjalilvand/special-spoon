"""Private material storage on the persistent upload volume."""

import shutil
import zipfile
from pathlib import Path
from typing import BinaryIO
from uuid import UUID

from PIL import Image

from app.core.config import get_settings

MAX_BYTES = 250 * 1024 * 1024
MEDIA_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".pdf": "application/pdf",
    ".wav": "audio/wav",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


def material_path(material_id: UUID) -> Path:
    return Path(get_settings().upload_dir) / "academy-private" / material_id.hex


def media_type(filename: str, stream: BinaryIO) -> str | None:
    extension = Path(filename).suffix.lower()
    signature = stream.read(16)
    stream.seek(0)
    images = {".png": "PNG", ".jpg": "JPEG", ".jpeg": "JPEG", ".webp": "WEBP"}
    if extension in images:
        try:
            with Image.open(stream) as image:
                if image.format == images[extension] and image.width * image.height <= 25_000_000:
                    image.verify()
                    return MEDIA_TYPES[extension]
        except (OSError, SyntaxError, Image.DecompressionBombError):
            pass
        finally:
            stream.seek(0)
        return None
    office = {".docx": "word/document.xml", ".pptx": "ppt/presentation.xml", ".xlsx": "xl/workbook.xml"}
    if extension in office:
        try:
            with zipfile.ZipFile(stream) as archive:
                names = archive.namelist()
                if (
                    len(names) <= 5000 and sum(entry.file_size for entry in archive.infolist()) <= 200 * 1024 * 1024
                    and {"[Content_Types].xml", office[extension]}.issubset(names)
                    and not any("vbaproject" in name.lower() or "/embeddings/" in name.lower() for name in names)
                ):
                    return MEDIA_TYPES[extension]
        except (zipfile.BadZipFile, OSError):
            pass
        finally:
            stream.seek(0)
        return None
    valid = {
        ".mp4": signature[4:8] == b"ftyp",
        ".m4a": signature[4:8] == b"ftyp",
        ".webm": signature.startswith(b"\x1a\x45\xdf\xa3"),
        ".mp3": signature.startswith(b"ID3") or (len(signature) > 1 and signature[0] == 255 and signature[1] & 224 == 224),
        ".ogg": signature.startswith(b"OggS"),
        ".pdf": signature.startswith(b"%PDF-"),
        ".wav": signature[:4] == b"RIFF" and signature[8:12] == b"WAVE",
    }
    return MEDIA_TYPES[extension] if valid.get(extension) else None


def store(material_id: UUID, stream: BinaryIO) -> Path:
    path = material_path(material_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("xb") as target:
        shutil.copyfileobj(stream, target)
    return path


def kind(mime: str) -> str:
    prefix = mime.split("/", 1)[0]
    if prefix in ("video", "audio", "image"):
        return prefix
    if mime == "application/pdf":
        return "pdf"
    if mime == MEDIA_TYPES[".pptx"]:
        return "slide"
    return "document"


def limit_bytes(kind: str) -> int:
    settings = get_settings()
    limits = {"video": settings.academy_video_max_mb, "audio": settings.academy_audio_max_mb,
              "image": settings.academy_image_max_mb}
    return limits.get(kind, settings.academy_document_max_mb) * 1024 * 1024


def type_matches(selected: str, mime: str) -> bool:
    return selected == kind(mime) or (selected == "slide" and mime == "application/pdf")
