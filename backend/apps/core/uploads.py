import os
import uuid

from django.core.exceptions import ValidationError

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ATTACHMENT_EXTENSIONS = IMAGE_EXTENSIONS | {".pdf"}

_IMAGE_SIGNATURES = (
    (b"\xff\xd8\xff", {".jpg", ".jpeg"}),
    (b"\x89PNG\r\n\x1a\n", {".png"}),
)


def _matches_magic_bytes(header: bytes, ext: str) -> bool:
    for signature, allowed_exts in _IMAGE_SIGNATURES:
        if ext in allowed_exts:
            return header.startswith(signature)
    if ext == ".webp":
        return len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP"
    if ext == ".pdf":
        return header.startswith(b"%PDF-")
    return False


def _validate_upload(file_obj, allowed_extensions: set[str], label: str) -> None:
    if file_obj is None:
        return
    if getattr(file_obj, "size", 0) > MAX_UPLOAD_BYTES:
        raise ValidationError(f"{label} must be 5 MB or smaller.")
    if getattr(file_obj, "size", 0) == 0:
        raise ValidationError(f"{label} cannot be empty.")
    ext = os.path.splitext(getattr(file_obj, "name", "") or "")[1].lower()
    if ext not in allowed_extensions:
        allowed_list = ", ".join(sorted(allowed_extensions))
        raise ValidationError(f"Unsupported {label.lower()} type. Allowed: {allowed_list}.")

    pos = None
    try:
        pos = file_obj.tell()
    except (AttributeError, OSError):
        pos = None
    try:
        if hasattr(file_obj, "seek"):
            file_obj.seek(0)
        header = file_obj.read(16)
    finally:
        if pos is not None and hasattr(file_obj, "seek"):
            file_obj.seek(pos)
    if not isinstance(header, (bytes, bytearray)) or not _matches_magic_bytes(bytes(header), ext):
        raise ValidationError(f"{label} content does not match its file extension.")


def validate_image_upload(file_obj) -> None:
    _validate_upload(file_obj, IMAGE_EXTENSIONS, "Image")


def validate_activity_attachment(file_obj) -> None:
    _validate_upload(file_obj, ATTACHMENT_EXTENSIONS, "Attachment")


def farm_cover_upload_path(instance, filename: str) -> str:
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in IMAGE_EXTENSIONS:
        ext = ".bin"
    return f"farms/{instance.pk}/{uuid.uuid4().hex}{ext}"


def crop_photo_upload_path(instance, filename: str) -> str:
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in IMAGE_EXTENSIONS:
        ext = ".bin"
    return f"crops/{instance.farm_id}/{uuid.uuid4().hex}{ext}"


def crop_stage_photo_upload_path(instance, filename: str) -> str:
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in IMAGE_EXTENSIONS:
        ext = ".bin"
    return f"crop_stages/{instance.crop_id}/{uuid.uuid4().hex}{ext}"


def activity_attachment_upload_path(instance, filename: str) -> str:
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in ATTACHMENT_EXTENSIONS:
        ext = ".bin"
    return f"activities/{instance.farm_id}/{uuid.uuid4().hex}{ext}"


def marketplace_photo_upload_path(instance, filename: str) -> str:
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in IMAGE_EXTENSIONS:
        ext = ".bin"
    return f"marketplace/{instance.seller_id}/{uuid.uuid4().hex}{ext}"
