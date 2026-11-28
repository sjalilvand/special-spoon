"""Private material storage on the persistent upload volume."""

import shutil
import zipfile
from pathlib import Path
from typing import BinaryIO
from uuid import UUID

from app.core.config import get_settings

MAX_BYTES = 250 * 1024 * 1024
MEDIA_TYPES = {
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


def material_path(material_id: UUID) -> Path:
    return Path(get_settings().upload_dir) / "academy-private" / material_id.hex


def media_type(filename: str, stream: BinaryIO) -> str | None:
    extension = Path(filename).suffix.lower()
    signature = stream.read(16)
    stream.seek(0)
    if extension == ".docx":
        try:
            with zipfile.ZipFile(stream) as archive:
                if {"[Content_Types].xml", "word/document.xml"}.issubset(archive.namelist()):
                    return MEDIA_TYPES[extension]
        except zipfile.BadZipFile:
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
    }
    return MEDIA_TYPES[extension] if valid.get(extension) else None


def store(material_id: UUID, stream: BinaryIO) -> Path:
    path = material_path(material_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("xb") as target:
        shutil.copyfileobj(stream, target)
    return path
