"""Photos and voice messages.

The bytes are kept in the database (job_media_files), with a copy in MEDIA_DIR,
never in a public folder (rule 4). A free server (Render) starts with an empty
disk: a missing copy is written again from the database. Every photo is
decoded and saved again as a new JPEG, so its hidden data (GPS position,
phone model) is gone before any maalem can open it (rule 3).
"""

import io
import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from .errors import RuleError, not_found
from .models import Job, JobMedia, JobMediaFile
from .settings import settings

Image.MAX_IMAGE_PIXELS = 60_000_000  # refuse decompression bombs
DECODED_PIXELS_MAX = 30_000_000  # what 512 MB can shrink; only a JPEG is decoded smaller

VOICE_TYPES = {"webm": "audio/webm", "mp4": "audio/mp4"}
CONTENT_TYPES = {"jpg": "image/jpeg", **VOICE_TYPES}


def _media_path(storage_key: str) -> Path:
    path = (settings.media_dir / storage_key).resolve()
    if settings.media_dir.resolve() not in path.parents:
        raise not_found()
    return path


def clean_photo(raw: bytes) -> bytes:
    """Decode, shrink, turn upright, and save as a new JPEG without metadata.

    A free server has 512 MB: a big JPEG is decoded at a half, a quarter or an eighth of its
    size (still twice the size kept), and every image is shrunk before it is copied.
    """
    side = settings.photo_max_side
    try:
        with Image.open(io.BytesIO(raw)) as img:
            shrink = max(img.size) / (2 * side)
            if shrink > 1:  # only JPEG can; the others ignore it
                img.draft(None, (max(1, int(img.width / shrink)), max(1, int(img.height / shrink))))
            if img.width * img.height > DECODED_PIXELS_MAX:
                raise RuleError("file_too_big", 413)
            img.load()
            if img.mode not in ("RGB", "L", "RGBA", "LA", "CMYK"):
                img = img.convert("RGB")  # palettes and 16 bits are only shrunk well as RGB
            img.thumbnail((side, side))  # the box is square: turning upright after gives the same
            img = ImageOps.exif_transpose(img)
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            out = io.BytesIO()
            # No exif=..., no icc_profile=...: the new file carries no hidden data.
            img.save(out, format="JPEG", quality=85, optimize=True)
            return out.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, ValueError):
        raise RuleError("bad_file", 422)


def voice_format(raw: bytes) -> str:
    """Browsers record webm (Chrome, Firefox) or mp4 (Safari)."""
    if raw[:4] == b"\x1a\x45\xdf\xa3":
        return "webm"
    if raw[4:8] == b"ftyp":
        return "mp4"
    raise RuleError("bad_file", 422)


def save_upload(db: Session, owner_id: int, kind: str, raw: bytes) -> JobMedia:
    if kind == "photo":
        if len(raw) > settings.photo_max_bytes:
            raise RuleError("file_too_big", 413)
        data, ext = clean_photo(raw), "jpg"
    elif kind == "voice":
        if len(raw) > settings.voice_max_bytes:
            raise RuleError("file_too_big", 413)
        data, ext = raw, voice_format(raw)
    else:
        raise RuleError("bad_file", 422)

    storage_key = f"{uuid.uuid4().hex}.{ext}"
    settings.media_dir.mkdir(parents=True, exist_ok=True)
    _media_path(storage_key).write_bytes(data)
    media = JobMedia(owner_id=owner_id, kind=kind, storage_key=storage_key)
    db.add_all([JobMediaFile(storage_key=storage_key, data=data), media])
    db.commit()
    return media


def media_json(media: JobMedia) -> dict:
    return {"id": media.id, "kind": media.kind, "url": f"/api/v1/media/{media.id}"}


def can_open(db: Session, user_id: int, media: JobMedia) -> bool:
    """The user of the job, and the maalems who can see this job (rule 4)."""
    if media.owner_id == user_id:
        return True
    if media.job_id is None:
        return False
    job = db.get(Job, media.job_id)
    if job is None:
        return False
    if user_id in (job.customer_id, job.maalem_id):
        return True
    has_offer = db.execute(
        text("SELECT 1 FROM offers WHERE job_id = :job AND maalem_id = :m LIMIT 1"),
        {"job": job.id, "m": user_id},
    ).first()
    if has_offer:
        return True
    if job.status != "open":
        return False
    # The maalems who received the job while it is open.
    was_told = db.execute(
        text(
            """
            SELECT 1 FROM job_events
            WHERE job_id = :job AND kind IN ('sent', 'sent_again', 'maalem_cancelled')
              AND data -> 'maalem_ids' @> CAST(:me AS jsonb)
            LIMIT 1
            """
        ),
        {"job": job.id, "me": json.dumps([user_id])},
    ).first()
    return was_told is not None


def open_media(db: Session, user_id: int, media_id: int) -> tuple[Path, str]:
    media = db.get(JobMedia, media_id)
    if media is None or not can_open(db, user_id, media):
        raise not_found()
    path = _media_path(media.storage_key)
    if not path.is_file() and not _copy_back(db, media.storage_key, path):
        raise not_found()
    ext = media.storage_key.rsplit(".", 1)[-1]
    return path, CONTENT_TYPES.get(ext, "application/octet-stream")


def _copy_back(db: Session, storage_key: str, path: Path) -> bool:
    """The disk lost its copy (a new server): write it again from the database."""
    stored = db.get(JobMediaFile, storage_key)
    if stored is None:
        return False  # an upload from before the database kept the bytes
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(f"{path.name}.{uuid.uuid4().hex}.part")
    part.write_bytes(stored.data)
    os.replace(part, path)  # two requests at once never see half a file
    return True


def attach_media(db: Session, user_id: int, job: Job, media_ids: list[int], max_photos: int) -> None:
    """Attach uploaded media to a job: photos up to the limit, one voice message."""
    wanted = list(dict.fromkeys(media_ids))  # same id twice counts once
    if not wanted:
        return
    rows = db.scalars(select(JobMedia).where(JobMedia.id.in_(wanted))).all()
    if len(rows) != len(wanted):
        raise RuleError("bad_media", 422)
    current = db.scalars(select(JobMedia).where(JobMedia.job_id == job.id)).all() if job.id else []
    photos = sum(1 for m in current if m.kind == "photo")
    voices = sum(1 for m in current if m.kind == "voice")
    for media in rows:
        if media.owner_id != user_id:
            raise RuleError("bad_media", 422)
        if media.job_id == job.id and job.id is not None:
            continue  # already attached: nothing to do (rule 18)
        if media.job_id is not None:
            raise RuleError("bad_media", 422)
        if media.kind == "photo":
            photos += 1
        else:
            voices += 1
        media.job_id = job.id
    if photos > max_photos or voices > 1:
        raise RuleError("too_many_media", 422)


def copy_media(db: Session, old_job_id: int, new_job: Job) -> None:
    """Send again with the same photos and voice message: new rows, same files."""
    old = db.scalars(select(JobMedia).where(JobMedia.job_id == old_job_id).order_by(JobMedia.id)).all()
    for media in old:
        db.add(JobMedia(owner_id=media.owner_id, job_id=new_job.id, kind=media.kind, storage_key=media.storage_key))


def delete_unused(db: Session) -> int:
    """Uploads that no job used for a day: the person left, or took the photo away."""
    old = datetime.now(timezone.utc) - timedelta(hours=settings.unused_media_hours)
    keys = db.scalars(
        delete(JobMedia)
        .where(JobMedia.job_id.is_(None), JobMedia.created_at < old)
        .returning(JobMedia.storage_key)
    ).all()
    db.execute(delete(JobMediaFile).where(JobMediaFile.storage_key.in_(keys)))
    db.commit()
    for key in keys:  # after the commit: a row never points to a file that is gone
        _media_path(key).unlink(missing_ok=True)
    return len(keys)
