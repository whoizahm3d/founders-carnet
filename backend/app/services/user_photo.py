"""Private user profile photo validation and storage (JPG, PNG, WebP up to 2 MB)."""

from __future__ import annotations

import re
import uuid
from pathlib import Path

from app.config import _REPOSITORY_ROOT, get_settings

MAX_PHOTO_BYTES = 2 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}
_EXT_TO_MEDIA_TYPE = {
    "jpg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
}
_RELATIVE_PATH_PATTERN = re.compile(r"^user_\d+/[a-f0-9]{32}\.(jpg|png|webp)$")


class PhotoFileError(ValueError):
    """Raised when an uploaded photo fails type or content signature checks."""


def detect_photo_extension(content: bytes) -> str:
    """Validate image bytes by magic signature and return canonical extension."""
    if len(content) >= 3 and content[:3] == b"\xff\xd8\xff":
        return "jpg"
    if len(content) >= 8 and content[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "webp"
    raise PhotoFileError("Unsupported image format. Upload a JPG, PNG, or WebP image.")


def media_type_for_relative_path(relative_path: str) -> str:
    ext = relative_path.rsplit(".", maxsplit=1)[-1].lower()
    return _EXT_TO_MEDIA_TYPE.get(ext, "application/octet-stream")


def _photo_storage_root() -> Path:
    root = get_settings().photo_storage_dir.expanduser().resolve()
    served_directory = (_REPOSITORY_ROOT / "frontend" / "public").resolve()
    if root == served_directory or served_directory in root.parents:
        raise RuntimeError("Photo storage directory must stay outside frontend/public")
    return root


def _resolve_relative_path(relative_path: str) -> Path:
    if not _RELATIVE_PATH_PATTERN.fullmatch(relative_path):
        raise RuntimeError("Invalid photo storage path")
    root = _photo_storage_root()
    target = (root / relative_path).resolve()
    if not target.is_relative_to(root):
        raise RuntimeError("Invalid photo storage path")
    return target


def store_user_photo(user_id: int, content: bytes, previous_path: str | None = None) -> str:
    ext = detect_photo_extension(content)
    root = _photo_storage_root()
    user_dir = (root / f"user_{user_id}").resolve()
    if user_dir.parent != root:
        raise RuntimeError("Invalid photo user directory")
    user_dir.mkdir(parents=True, exist_ok=True, mode=0o700)

    filename = f"{uuid.uuid4().hex}.{ext}"
    relative_path = f"user_{user_id}/{filename}"
    destination = (user_dir / filename).resolve()
    if destination.parent != user_dir:
        raise RuntimeError("Invalid photo destination path")

    with destination.open("xb") as photo_file:
        photo_file.write(content)

    if previous_path and previous_path != relative_path:
        delete_user_photo(previous_path)

    return relative_path


def read_user_photo(relative_path: str) -> bytes | None:
    target = _resolve_relative_path(relative_path)
    if not target.is_file():
        return None
    return target.read_bytes()


def delete_user_photo(relative_path: str | None) -> None:
    if not relative_path:
        return
    try:
        target = _resolve_relative_path(relative_path)
    except RuntimeError:
        return
    target.unlink(missing_ok=True)
