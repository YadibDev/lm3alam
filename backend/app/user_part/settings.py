"""Settings of the user part.

Every rule number lives here and can be changed with an environment variable,
because the team will tune them after the first tests.
"""

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _int(name: str, default: int) -> int:
    return int(os.environ.get(name, default))


def _float(name: str, default: float) -> float:
    return float(os.environ.get(name, default))


def _bool(name: str, default: bool) -> bool:
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in ("1", "true", "yes", "on")


@dataclass
class Settings:
    media_dir: Path

    # Sending a job
    job_open_minutes: int  # an open job expires after this
    no_offer_minutes: int  # show "no offer yet" help after this
    price_min: int
    price_max: int
    price_changes_max: int  # the user can change the price this many times
    dispatch_radius_km: float  # maalems this close get the job
    dispatch_max: int  # at most this many maalems get the job

    # During and after the job
    late_minutes: int  # a maalem this late can be replaced
    auto_close_hours: int  # a finished job closes by itself after this
    rating_days: int  # the user can rate this long after the job closes

    # Media
    max_photos: int
    photo_max_bytes: int
    photo_max_side: int
    voice_max_bytes: int

    # Against abuse, for each user
    jobs_per_hour: int  # each job sent notifies up to dispatch_max maalems
    uploads_per_hour: int
    unused_media_hours: int  # an upload no job uses is deleted after this

    # Background task that expires and closes jobs
    background_loop: bool
    loop_seconds: int


def load_settings() -> Settings:
    media_dir = Path(os.environ.get("MEDIA_DIR", "var/media"))
    if not media_dir.is_absolute():
        media_dir = BACKEND_DIR / media_dir
    return Settings(
        media_dir=media_dir,
        job_open_minutes=_int("MAALEM_JOB_OPEN_MINUTES", 30),
        no_offer_minutes=_int("MAALEM_NO_OFFER_MINUTES", 5),
        price_min=_int("MAALEM_PRICE_MIN", 20),
        price_max=_int("MAALEM_PRICE_MAX", 1000),
        price_changes_max=_int("MAALEM_PRICE_CHANGES_MAX", 3),
        dispatch_radius_km=_float("MAALEM_DISPATCH_RADIUS_KM", 10),
        dispatch_max=_int("MAALEM_DISPATCH_MAX", 20),
        late_minutes=_int("MAALEM_LATE_MINUTES", 20),
        auto_close_hours=_int("MAALEM_AUTO_CLOSE_HOURS", 24),
        rating_days=_int("MAALEM_RATING_DAYS", 3),
        max_photos=_int("MAALEM_MAX_PHOTOS", 3),
        photo_max_bytes=_int("MAALEM_PHOTO_MAX_BYTES", 12 * 1024 * 1024),
        photo_max_side=_int("MAALEM_PHOTO_MAX_SIDE", 1600),
        voice_max_bytes=_int("MAALEM_VOICE_MAX_BYTES", 3 * 1024 * 1024),
        jobs_per_hour=_int("MAALEM_JOBS_PER_HOUR", 6),
        uploads_per_hour=_int("MAALEM_UPLOADS_PER_HOUR", 40),
        unused_media_hours=_int("MAALEM_UNUSED_MEDIA_HOURS", 24),
        background_loop=_bool("MAALEM_BACKGROUND_LOOP", True),
        loop_seconds=_int("MAALEM_LOOP_SECONDS", 60),
    )


settings = load_settings()
