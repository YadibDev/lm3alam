"""HTTP requests of the user part. Every path starts with /api/v1.

All of them need a signed-in user, except GET /trades.
"""

from typing import Literal

from fastapi import APIRouter, Depends, File, Form, Header, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.database import get_db

from . import deal, jobs, media
from .auth import current_user
from .errors import RuleError
from .geo import LatLng, places_json
from .models import ACTIVE_STATUSES, PAST_STATUSES, Job
from .others import User, available_counts, photo_url
from .settings import settings
from .views import job_json, job_list_json, offers_json, trades_json

router = APIRouter(prefix="/api/v1", tags=["user part"])


class NewJob(BaseModel):
    trade_id: str = Field(max_length=40)
    problem_type_id: str = Field(max_length=40)
    description: str = Field(default="", max_length=300)
    media_ids: list[int] = Field(default_factory=list, max_length=10)
    area_name: str = Field(default="", max_length=80)  # not used any more: the server names the place
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    address_note: str = Field(default="", max_length=200)
    customer_price: int | None = None


class JobChange(BaseModel):
    customer_price: int | None = None
    media_ids: list[int] = Field(default_factory=list, max_length=10)


class SeenAmount(BaseModel):
    amount: int


class Confirm(BaseModel):
    amount_paid: int = Field(ge=0, le=100_000)


class Cancel(BaseModel):
    reason: str = Field(default="", max_length=200)
    send_again: bool = False


class NewRating(BaseModel):
    stars: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=500)


@router.get("/trades")
def get_trades(lat: float | None = None, lng: float | None = None, db: Session = Depends(get_db)):
    """Trades, problems, usual prices and how many maalems are available now.

    With lat and lng: how many would get a job sent from there."""
    near = LatLng(lat, lng) if lat is not None and lng is not None else None
    return trades_json(db, available_counts(db, near))


@router.get("/places")
def get_places(response: Response):
    """The towns that name a place, and the outline of where maalem works (Morocco)."""
    response.headers["Cache-Control"] = "public, max-age=3600"
    return places_json()


@router.post("/uploads", status_code=201)
def post_upload(
    file: UploadFile = File(...),
    kind: Literal["photo", "voice"] = Form(...),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    limit = settings.photo_max_bytes if kind == "photo" else settings.voice_max_bytes
    raw = file.file.read(limit + 1)
    if len(raw) > limit:
        raise RuleError("file_too_big", 413)
    if not raw:
        raise RuleError("bad_file", 422)
    return media.media_json(media.save_upload(db, user.id, kind, raw))


@router.get("/media/{media_id}")
def get_media(media_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    path, content_type = media.open_media(db, user.id, media_id)
    return FileResponse(
        path,
        media_type=content_type,
        headers={"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"},
    )


@router.post("/jobs", status_code=201)
def post_job(
    body: NewJob,
    idempotency_key: str | None = Header(default=None, max_length=80),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    job = jobs.create_job(db, user, body, idempotency_key)
    return job_json(db, job, user.id)


@router.get("/jobs")
def list_jobs(
    state: Literal["active", "past"] = "active",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    jobs.expire_due_jobs(db, customer_id=user.id)
    statuses = ACTIVE_STATUSES if state == "active" else PAST_STATUSES
    rows = db.scalars(
        select(Job)
        .where(Job.customer_id == user.id, Job.status.in_(statuses))
        .order_by(Job.created_at.desc(), Job.id.desc())
        .limit(50)
    ).all()
    return [job_list_json(db, job) for job in rows]


@router.get("/jobs/{job_id}")
def get_job(job_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return job_json(db, jobs.job_for_customer(db, user.id, job_id), user.id)


@router.patch("/jobs/{job_id}")
def patch_job(job_id: int, body: JobChange, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return job_json(db, jobs.change_job(db, user, job_id, body), user.id)


@router.post("/jobs/{job_id}/again", status_code=201)
def post_again(job_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return job_json(db, jobs.send_again(db, user, job_id), user.id)


@router.get("/jobs/{job_id}/offers")
def get_offers(job_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return offers_json(db, jobs.job_for_customer(db, user.id, job_id))


@router.post("/offers/{offer_id}/accept")
def post_accept_offer(
    offer_id: int, body: SeenAmount, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    return job_json(db, deal.accept_offer(db, user, offer_id, body.amount), user.id)


@router.post("/price-changes/{price_change_id}/accept")
def post_accept_price(
    price_change_id: int, body: SeenAmount, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    return job_json(db, deal.answer_price(db, user, price_change_id, body.amount, accept=True), user.id)


@router.post("/price-changes/{price_change_id}/refuse")
def post_refuse_price(
    price_change_id: int, body: SeenAmount, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    return job_json(db, deal.answer_price(db, user, price_change_id, body.amount, accept=False), user.id)


@router.post("/jobs/{job_id}/confirm")
def post_confirm(job_id: int, body: Confirm, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return job_json(db, deal.confirm_job(db, user, job_id, body.amount_paid), user.id)


@router.post("/jobs/{job_id}/cancel")
def post_cancel(job_id: int, body: Cancel, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return job_json(db, jobs.cancel_job(db, user, job_id, body.reason, body.send_again), user.id)


@router.post("/jobs/{job_id}/rating")
def post_rating(job_id: int, body: NewRating, user: User = Depends(current_user), db: Session = Depends(get_db)):
    rating = deal.rate_job(db, user, job_id, body.stars, body.comment)
    return {"stars": rating.stars, "comment": rating.comment}


# ------------------------------------------------ STAND-IN for the login of person 1


@router.get("/dev/users", tags=["stand-in"])
def dev_users(db: Session = Depends(get_db)):
    """Test customers for the stand-in login page. Only with APP_ENV=dev."""
    if settings.app_env != "dev":
        raise RuleError("not_found", 404)
    rows = db.execute(
        text(
            "SELECT u.id, u.full_name, u.photo_key FROM users u"
            " WHERE NOT EXISTS (SELECT 1 FROM maalems m WHERE m.user_id = u.id) ORDER BY u.id LIMIT 20"
        )
    )
    return [{"id": r.id, "name": r.full_name, "photo_url": photo_url(r.photo_key)} for r in rows]


@router.get("/dev/me", tags=["stand-in"])
def dev_me(user: User = Depends(current_user)):
    return {"id": user.id, "name": user.full_name, "first_name": user.first_name, "photo_url": photo_url(user.photo_key)}
