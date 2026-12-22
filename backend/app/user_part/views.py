"""JSON shapes sent to the website. Keep these names: the others use them too."""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .deal import closed_at, my_rating, rating_window_open
from .events import last_event
from .jobs import SEND_EVENTS, cancel_rule, is_late, late_minutes, utcnow
from .media import media_json
from .models import Job, JobMedia, ProblemType, Trade
from .others import (
    agreed_parts,
    count_sent_offers,
    get_user,
    maalem_cards,
    maalem_position,
    pending_price,
    recent_reviews,
    sent_offers,
)
from .settings import settings
from .geo import AREAS, area_name_ar

WITH_MAALEM = ("assigned", "arrived", "working", "finished", "closed")


def _iso(value):
    return value.isoformat() if value is not None else None


def trades_json(db: Session, counts: dict[str, int]) -> dict:
    trades = db.scalars(select(Trade).order_by(Trade.position)).all()
    problems = db.scalars(select(ProblemType).order_by(ProblemType.trade_id, ProblemType.position)).all()
    return {
        "trades": [
            {
                "id": t.id,
                "name": t.name_fr,
                "name_ar": t.name_ar,
                "is_open": t.is_open,
                "available_count": counts.get(t.id, 0) if t.is_open else 0,
                "problems": [
                    {
                        "id": p.id,
                        "name": p.name_fr,
                        "name_ar": p.name_ar,
                        "usual_price_low": p.usual_price_low,
                        "usual_price_high": p.usual_price_high,
                        "needs_description": p.needs_description,
                    }
                    for p in problems
                    if p.trade_id == t.id
                ],
            }
            for t in trades
        ],
        "areas": AREAS,
        "rules": {
            "price_min": settings.price_min,
            "price_max": settings.price_max,
            "price_changes_max": settings.price_changes_max,
            "max_photos": settings.max_photos,
            "job_open_minutes": settings.job_open_minutes,
        },
    }


def _notice(db: Session, job: Job) -> dict | None:
    """What the page must say about the last time the job went out."""
    if job.status != "open":
        return None
    event = last_event(db, job.id, SEND_EVENTS)
    if event is None or event.kind == "sent":
        return None
    return {"kind": event.kind, "maalem_name": event.data.get("maalem_name", "")}


def _cancelled_by_maalem(db: Session, job: Job) -> bool:
    """A cancelled job that the maalem cancelled (the user had another open job, so it could not reopen)."""
    if job.status != "cancelled":
        return False
    event = last_event(db, job.id, ("cancelled",))
    return bool(event and event.data.get("reason") == "maalem_cancelled")


def job_json(db: Session, job: Job, viewer_id: int) -> dict:
    trade = db.get(Trade, job.trade_id)
    problem = db.get(ProblemType, job.problem_type_id)
    media = db.scalars(select(JobMedia).where(JobMedia.job_id == job.id).order_by(JobMedia.id)).all()
    now = utcnow()
    offers_count = count_sent_offers(db, job.id) if job.status == "open" else 0

    maalem = None
    if job.maalem_id is not None and job.status in WITH_MAALEM:
        card = maalem_cards(db, [job.maalem_id]).get(job.maalem_id, {})
        person = get_user(db, job.maalem_id)
        maalem = {
            "id": job.maalem_id,
            "name": card.get("name", ""),
            "photo_url": card.get("photo_url"),
            # The phone appears only after the user accepted his offer (rule 2).
            "phone": person.phone if person else None,
            "rating": card.get("rating"),
            "ratings_count": card.get("ratings_count", 0),
            "jobs_done": card.get("jobs_done", 0),
            "lat": None,
            "lng": None,
        }
        if job.status == "assigned":
            position = maalem_position(db, job.maalem_id)
            if position is not None:
                maalem["lat"], maalem["lng"] = position.lat, position.lng

    pending = pending_price(db, job.id) if job.status in ("arrived", "working") else None
    rating = my_rating(db, job, viewer_id)
    sent_at = job.expires_at - timedelta(minutes=settings.job_open_minutes)
    rule = cancel_rule(job)
    usual = (
        {"low": problem.usual_price_low, "high": problem.usual_price_high}
        if problem.usual_price_low is not None and problem.usual_price_high is not None
        else None
    )

    return {
        "id": job.id,
        "status": job.status,
        "trade": {"id": trade.id, "name": trade.name_fr, "name_ar": trade.name_ar},
        "problem": {"id": problem.id, "name": problem.name_fr, "name_ar": problem.name_ar},
        "description": job.description,
        "area_name": job.area_name,
        "area_name_ar": area_name_ar(job.area_name),
        "lat": job.point.lat,
        "lng": job.point.lng,
        "address_note": job.address_note,
        "media": [media_json(m) for m in media],
        "customer_price": job.customer_price,
        "price_changes_left": max(0, settings.price_changes_max - job.price_changes_used),
        "maalems_told": job.maalems_told,
        "offers_count": offers_count,
        "created_at": _iso(job.created_at),
        "sent_at": _iso(sent_at),
        "expires_at": _iso(job.expires_at),
        "accepted_at": _iso(job.accepted_at),
        "arrives_at": _iso(job.arrives_at),
        "finished_at": _iso(job.finished_at),
        "closed_at": _iso(closed_at(db, job)) if job.status == "closed" else None,
        "visit_price": job.visit_price,
        "agreed_price": job.agreed_price,
        # with the parts or not, for the price the user accepted (null while open or for a visit)
        "parts_included": agreed_parts(db, job.id) if job.status in WITH_MAALEM and job.agreed_price else None,
        "amount_paid": job.amount_paid,
        "result": job.result,
        "maalem": maalem,
        "pending_price": (
            {
                "id": pending.id,
                "amount": pending.amount,
                "parts_included": pending.parts_included,
                "reason": pending.reason,
            }
            if pending
            else None
        ),
        "usual_price": usual,
        "no_offer_help": (
            job.status == "open"
            and offers_count == 0
            and job.maalems_told > 0
            and now - sent_at >= timedelta(minutes=settings.no_offer_minutes)
        ),
        "is_late": is_late(job),
        "late_minutes": late_minutes(job),
        "can_cancel": rule != "no",
        "cancel_needs_reason": rule == "with_reason",
        "notice": _notice(db, job),
        "cancelled_by_maalem": _cancelled_by_maalem(db, job),
        "my_rating": {"stars": rating.stars, "comment": rating.comment} if rating else None,
        "can_rate": rating is None and job.maalem_id is not None and rating_window_open(db, job),
        "server_time": _iso(now),
    }


def offers_json(db: Session, job: Job) -> list[dict]:
    """The offers with status `sent`. Never the maalem's phone (rule 2)."""
    if job.status != "open":
        return []
    offers = sent_offers(db, job.id)
    cards = maalem_cards(db, [o.maalem_id for o in offers])
    result = []
    for offer in offers:
        card = dict(cards.get(offer.maalem_id, {"id": offer.maalem_id, "name": ""}))
        card["reviews"] = recent_reviews(db, offer.maalem_id)
        result.append(
            {
                "id": offer.id,
                "kind": offer.kind,
                "amount": offer.amount,
                "parts_included": offer.parts_included,
                "eta_minutes": offer.eta_minutes,
                "note": offer.note,
                "maalem": card,
            }
        )
    return result


def job_list_json(db: Session, job: Job) -> dict:
    trade = db.get(Trade, job.trade_id)
    problem = db.get(ProblemType, job.problem_type_id)
    maalem = get_user(db, job.maalem_id) if job.maalem_id and job.status in WITH_MAALEM else None
    return {
        "id": job.id,
        "status": job.status,
        "trade": {"id": trade.id, "name": trade.name_fr, "name_ar": trade.name_ar},
        "problem": {"id": problem.id, "name": problem.name_fr, "name_ar": problem.name_ar},
        "area_name": job.area_name,
        "area_name_ar": area_name_ar(job.area_name),
        "customer_price": job.customer_price,
        "agreed_price": job.agreed_price,
        # with the parts or not, for the price the user accepted (null while open or for a visit)
        "parts_included": agreed_parts(db, job.id) if job.status in WITH_MAALEM and job.agreed_price else None,
        "visit_price": job.visit_price,
        "amount_paid": job.amount_paid,
        "offers_count": count_sent_offers(db, job.id) if job.status == "open" else 0,
        "has_pending_price": job.status in ("arrived", "working") and pending_price(db, job.id) is not None,
        "maalem_name": maalem.first_name if maalem else None,
        "created_at": _iso(job.created_at),
        "expires_at": _iso(job.expires_at),
        "arrives_at": _iso(job.arrives_at),
    }
