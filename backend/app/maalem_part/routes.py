"""HTTP requests of the maalem side. Errors look like in the user part: {"error": "<code>"}."""

from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.user_part import media
from app.user_part.auth import current_user
from app.user_part.errors import not_found
from app.user_part.geo import LatLng
from app.user_part.models import JobMedia

from . import notifications, offers, work
from .current import Maalem, current_maalem, get_maalem, register_maalem, set_available
from .earnings import earnings_json
from .views import job_detail_json, jobs_json, maalem_json, notifications_json, offer_json, offers_json

router = APIRouter(prefix="/api/v1", tags=["maalem side"])


class OfferTerms(BaseModel):
    kind: Literal["fixed", "visit"]
    amount: int
    parts_included: bool = False
    eta_minutes: Literal[10, 15, 30, 45]


class FinalPrice(BaseModel):
    amount: int
    parts_included: bool = False
    reason: str = Field(default="", max_length=300)


class NewMaalem(BaseModel):
    trades: set[str] = Field(min_length=1, max_length=10)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class Availability(BaseModel):
    is_available: bool


class ReadAll(BaseModel):
    up_to: int


# ---------------------------------------------------------------- the maalem


@router.post("/maalem/register", status_code=204)
def post_register(body: NewMaalem, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    """ "Devenir maalem". 409 `already_maalem`, `profile_incomplete` or `outside_area`."""
    register_maalem(db, user, body.trades, LatLng(body.lat, body.lng))


@router.get("/maalem/me")
def get_me(maalem: Maalem = Depends(current_maalem)):
    """The maalem and whether they receive jobs now. 403 `not_maalem` for a customer,
    `maalem_pending` for a new maalem who waits for the approval."""
    return maalem_json(maalem)


@router.patch("/maalem/availability")
def patch_availability(body: Availability, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Switch "Disponible" on (until 21:00) or off."""
    set_available(db, get_maalem(db, user).id, body.is_available)
    return maalem_json(get_maalem(db, user))


# ---------------------------------------------------------------- jobs near the maalem


@router.get("/maalem/jobs")
def get_jobs(maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    """Open jobs near the maalem, newest first. Also the "refresh". Empty while switched off or busy."""
    jobs = [job for job, _km in offers.nearby_jobs(db, maalem)]
    return jobs_json(db, maalem, jobs, offers.latest_offers(db, maalem.id, [job.id for job in jobs]))


@router.get("/maalem/jobs/{job_id}")
def get_job(job_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    """One job with its photos. Name, phone and address only for the chosen maalem."""
    job = offers.job_for_maalem(db, maalem, job_id)
    return job_detail_json(db, maalem, job, offers.latest_offers(db, maalem.id, [job_id]).get(job_id))


@router.get("/maalem/jobs/{job_id}/media/{media_id}")
def get_job_media(
    job_id: int, media_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)
):
    job = offers.job_for_maalem(db, maalem, job_id)
    item = db.get(JobMedia, media_id)
    if item is None or item.job_id != job.id:
        raise not_found()
    path, content_type = media.open_media(db, job.customer_id, media_id)
    return FileResponse(
        path,
        media_type=content_type,
        headers={"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"},
    )


@router.post("/maalem/jobs/{job_id}/offers", status_code=201)
def post_offer(
    job_id: int, body: OfferTerms, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)
):
    """Answer a job. It waits for the customer. 409 `already_applied`, `job_closed`,
    `maalem_busy` or `not_available`."""
    return offer_json(offers.send_offer(db, maalem, job_id, body))


# ---------------------------------------------------------------- the chosen maalem does the job
# Each answers the job like GET /maalem/jobs/{id}. 409 `job_gone` when it is not their turn.


@router.post("/maalem/jobs/{job_id}/arrived")
def post_arrived(job_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    work.arrive(db, maalem, job_id)
    return get_job(job_id, maalem, db)


@router.post("/maalem/jobs/{job_id}/price")
def post_price(
    job_id: int,
    body: FinalPrice,
    maalem: Maalem = Depends(current_maalem),
    db: Session = Depends(get_db),
):
    """The final price, or a later change. The customer accepts or refuses it. 422 `bad_price`."""
    work.send_price(db, maalem, job_id, body.amount, body.parts_included, body.reason)
    return get_job(job_id, maalem, db)


@router.delete("/maalem/jobs/{job_id}/price")
def delete_price(job_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    """Take back the price that waits for the customer."""
    work.take_back_price(db, maalem, job_id)
    return get_job(job_id, maalem, db)


@router.post("/maalem/jobs/{job_id}/start")
def post_start(job_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    """409 `price_waiting`, or `price_needed`: a visit needs an accepted final price first."""
    work.start(db, maalem, job_id)
    return get_job(job_id, maalem, db)


@router.post("/maalem/jobs/{job_id}/finish")
def post_finish(job_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    """The customer then confirms the amount paid. 409 `price_waiting`."""
    work.finish(db, maalem, job_id)
    return get_job(job_id, maalem, db)


@router.post("/maalem/jobs/{job_id}/cancel")
def post_cancel(job_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    """Until the work starts. The job goes out again to the others."""
    work.cancel(db, maalem, job_id)
    return get_job(job_id, maalem, db)


# ---------------------------------------------------------------- "Mes offres"


@router.get("/maalem/offers")
def get_offers(
    state: Literal["pending", "accepted", "rejected", "done"] | None = None,
    before: int | None = None,
    limit: int = Query(default=20, ge=1, le=50),
    maalem: Maalem = Depends(current_maalem),
    db: Session = Depends(get_db),
):
    """The offers of the maalem, newest first. Next page: `before` = `next`."""
    found = offers.list_offers(db, maalem.id, state, before, limit + 1)
    page = found[:limit]
    return {
        "offers": offers_json(db, maalem, page),
        "counts": offers.count_offers(db, maalem.id),
        "next": page[-1].id if len(found) > limit else None,
    }


@router.get("/maalem/offers/{offer_id}")
def get_offer(offer_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    return offers_json(db, maalem, [offers.offer_of_maalem(db, maalem.id, offer_id)])[0]


@router.patch("/maalem/offers/{offer_id}")
def patch_offer(
    offer_id: int, body: OfferTerms, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)
):
    """Change an offer that still waits, else 409 `offer_answered`."""
    return offer_json(offers.change_offer(db, maalem.id, offer_id, body))


@router.post("/maalem/offers/{offer_id}/withdraw")
def post_withdraw(offer_id: int, maalem: Maalem = Depends(current_maalem), db: Session = Depends(get_db)):
    return offer_json(offers.withdraw_offer(db, maalem.id, offer_id))


@router.get("/maalem/earnings")
def get_earnings(
    before: int | None = None,
    limit: int = Query(default=20, ge=1, le=50),
    maalem: Maalem = Depends(current_maalem),
    db: Session = Depends(get_db),
):
    """ "Gains": received this week, the rating, and the closed jobs, newest first. Next page: `before` = `next`."""
    return earnings_json(db, maalem.id, before, limit)


# ---------------------------------------------------------------- the customer answers
# GET /jobs/{id}/offers and POST /offers/{id}/accept are in the user part.


@router.post("/offers/{offer_id}/refuse", status_code=204)
def post_refuse(offer_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    """The customer of the job refuses one offer."""
    offers.refuse_offer(db, user.id, offer_id)


# ---------------------------------------------------------------- notifications of any user


@router.get("/notifications")
def get_notifications(
    before: int | None = None,
    limit: int = Query(default=20, ge=1, le=50),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Newest first. Next page: `before` = `next`."""
    found = notifications.list_notifications(db, user.id, before, limit + 1)
    page = found[:limit]
    return {
        "notifications": notifications_json(db, page),
        "unread": notifications.unread_count(db, user.id),
        "next": page[-1].id if len(found) > limit else None,
    }


@router.get("/notifications/unread-count")
def get_unread(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return {"unread": notifications.unread_count(db, user.id)}


@router.post("/notifications/read-all", status_code=204)
def post_read_all(body: ReadAll, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    notifications.mark_all_read(db, user.id, body.up_to)


@router.post("/notifications/{notification_id}/read", status_code=204)
def post_read(notification_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    notifications.mark_read(db, user.id, notification_id)
