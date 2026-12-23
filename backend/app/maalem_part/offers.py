"""Jobs near a maalem, and the life of an offer:

    sent -> accepted     the customer accepts (user_part/deal.py)
    sent -> refused      the customer refuses this offer
    sent -> not_chosen   the customer took another one, or the job ended
    sent -> withdrawn    the maalem takes it back, or got another job
    accepted -> cancelled

Only the customer of the job accepts or refuses.
"""

from sqlalchemy import and_, func, or_, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased, joinedload

from app.user_part.errors import RuleError, not_found
from app.user_part.events import add_event
from app.user_part.jobs import check_price, utcnow
from app.user_part.models import Job
from app.user_part.settings import settings

from .current import Maalem
from .models import Offer

# The groups of "Mes candidatures".
STATES = {
    "pending": ("sent",),
    "accepted": ("accepted",),
    "rejected": ("refused", "not_chosen"),
    "withdrawn": ("withdrawn",),
    "cancelled": ("cancelled",),
}
STATE_OF = {status: state for state, statuses in STATES.items() for status in statuses}
# With one of these, the maalem cannot answer this job again. `not_chosen` is
# not here: when the chosen maalem cancels, the job opens again for everybody.
ANSWERED = ("sent", "accepted", "refused", "cancelled")
MAX_JOBS = 50
FINISHED_JOB_STATUSES = ("finished", "closed")


# ---------------------------------------------------------------- jobs near the maalem


def nearby_jobs(db: Session, maalem: Maalem, job_id: int | None = None) -> list[tuple[Job, float]]:
    """Open jobs of the maalem's trades within the radius, newest first, with the km.
    A job stays while the maalem's offer on it is waiting."""
    if not maalem.can_take_jobs:
        return []
    rows = db.execute(
        text(
            """
            SELECT id, km FROM (
                SELECT j.id, j.expires_at, km_between(j.point, :p) AS km
                FROM jobs j JOIN trades t ON t.id = j.trade_id AND t.is_open
                WHERE j.status = 'open' AND j.expires_at > now()
                  AND j.trade_id = ANY(:trades)
                  AND j.customer_id <> :me
                  AND (CAST(:job AS integer) IS NULL OR j.id = :job)
                  AND NOT EXISTS (
                      SELECT 1 FROM offers o
                      WHERE o.job_id = j.id AND o.maalem_id = :me AND o.status IN ('refused', 'cancelled')
                  )
            ) near
            WHERE km <= :radius
            ORDER BY expires_at DESC, id DESC
            LIMIT :max
            """
        ),
        {
            "p": maalem.point,
            "trades": maalem.trades,
            "me": maalem.id,
            "job": job_id,
            "radius": settings.dispatch_radius_km,
            "max": MAX_JOBS,
        },
    ).all()
    jobs = {job.id: job for job in db.scalars(select(Job).where(Job.id.in_([r.id for r in rows])))}
    return [(jobs[r.id], r.km) for r in rows if r.id in jobs]


def latest_offers(db: Session, maalem_id: int, job_ids: list[int]) -> dict[int, Offer]:
    """The last offer of this maalem on each job."""
    offers = db.scalars(
        select(Offer).where(Offer.maalem_id == maalem_id, Offer.job_id.in_(job_ids)).order_by(Offer.id)
    )
    return {offer.job_id: offer for offer in offers}


def job_for_maalem(db: Session, maalem: Maalem, job_id: int) -> Job:
    """A job near the maalem, or one they answered. Anything else does not exist for them."""
    job = db.get(Job, job_id, populate_existing=True)
    if job is None or not (latest_offers(db, maalem.id, [job_id]) or nearby_jobs(db, maalem, job_id)):
        raise not_found()
    return job


# ---------------------------------------------------------------- what the maalem does


def send_offer(db: Session, maalem: Maalem, job_id: int, body) -> Offer:
    if maalem.is_busy:
        raise RuleError("maalem_busy")
    if not maalem.is_available:
        raise RuleError("not_available")
    check_price(body.amount)

    # The lock makes an acceptance of this job wait, or makes us see it.
    job = db.get(Job, job_id, populate_existing=True, with_for_update=True)
    if job is None:
        raise not_found()
    before = db.scalars(
        select(Offer.id).where(
            Offer.job_id == job_id, Offer.maalem_id == maalem.id, Offer.status.in_(ANSWERED)
        )
    ).first()
    if before is not None:
        raise RuleError("already_applied")
    if job.status != "open" or job.expires_at <= utcnow():
        raise RuleError("job_closed")
    if not nearby_jobs(db, maalem, job_id):
        raise not_found()

    offer = Offer(job_id=job_id, maalem_id=maalem.id, status="sent", **_terms(body))
    db.add(offer)
    try:
        db.flush()
    except IntegrityError:  # the same press twice at the same moment
        db.rollback()
        raise RuleError("already_applied")
    add_event(db, job_id, maalem.id, "offer_sent", offer_id=offer.id, **_terms(body))
    db.commit()
    return offer


def change_offer(db: Session, maalem_id: int, offer_id: int, body) -> Offer:
    """Only while the customer has not answered. The customer accepts the amount
    they saw, so a change at the same moment is never accepted by surprise."""
    offer = offer_of_maalem(db, maalem_id, offer_id)
    check_price(body.amount)
    _move(db, offer, **_terms(body))
    add_event(db, offer.job_id, maalem_id, "offer_changed", offer_id=offer_id, **_terms(body))
    db.commit()
    return offer


def withdraw_offer(db: Session, maalem_id: int, offer_id: int) -> Offer:
    offer = offer_of_maalem(db, maalem_id, offer_id)
    if offer.status == "withdrawn":
        return offer  # the same press twice
    _move(db, offer, status="withdrawn")
    add_event(db, offer.job_id, maalem_id, "offer_withdrawn", offer_id=offer_id)
    db.commit()
    return offer


def _terms(body) -> dict:
    return {
        "kind": body.kind,
        "amount": body.amount,
        # The parts belong to a fixed price: the final price after a visit says it later.
        "parts_included": body.kind == "fixed" and body.parts_included,
        "eta_minutes": body.eta_minutes,
    }


def _move(db: Session, offer: Offer, **changes) -> None:
    """Changes an offer only while it waits, whatever happens at the same moment."""
    moved = db.execute(
        update(Offer).where(Offer.id == offer.id, Offer.status == "sent").values(**changes).returning(Offer.id)
    ).first()
    if moved is None:
        db.rollback()
        raise RuleError("offer_answered")
    db.refresh(offer)


# ---------------------------------------------------------------- what the customer does


def refuse_offer(db: Session, customer_id: int, offer_id: int) -> None:
    offer = db.get(Offer, offer_id, options=[joinedload(Offer.job)], populate_existing=True)
    if offer is None or offer.job.customer_id != customer_id:
        raise not_found()
    if offer.status == "refused":
        return  # the same press twice
    if offer.job.status != "open":
        raise RuleError("job_gone")
    if offer.status != "sent":
        raise RuleError("offer_gone")
    _move(db, offer, status="refused")
    add_event(db, offer.job_id, customer_id, "offer_refused", offer_id=offer_id, maalem_id=offer.maalem_id)
    db.commit()


# ---------------------------------------------------------------- "Mes candidatures"


def offer_of_maalem(db: Session, maalem_id: int, offer_id: int) -> Offer:
    offer = db.get(Offer, offer_id, options=[joinedload(Offer.job)], populate_existing=True)
    if offer is None or offer.maalem_id != maalem_id:
        raise not_found()
    return offer


def _last_ones(maalem_id: int):
    """One row per job: an offer sent again replaces the withdrawn one."""
    newer = aliased(Offer)
    return (
        Offer.maalem_id == maalem_id,
        ~select(newer.id)
        .where(newer.job_id == Offer.job_id, newer.maalem_id == maalem_id, newer.id > Offer.id)
        .exists(),
    )


def list_offers(db: Session, maalem_id: int, state: str | None, before: int | None, limit: int) -> list[Offer]:
    query = select(Offer).where(*_last_ones(maalem_id)).options(joinedload(Offer.job))
    active_accepted = and_(
        Offer.status == "accepted",
        Offer.job.has(Job.status.not_in(FINISHED_JOB_STATUSES)),
    )
    if state == "pending":
        query = query.where(Offer.status == "sent")
    elif state == "accepted":
        query = query.where(active_accepted)
    elif state == "rejected":
        query = query.where(Offer.status.in_(STATES["rejected"]))
    elif state == "done":
        query = query.where(
            or_(
                Offer.status.in_(("withdrawn", "cancelled")),
                and_(
                    Offer.status == "accepted",
                    Offer.job.has(Job.status.in_(FINISHED_JOB_STATUSES)),
                ),
            )
        )
    elif state is None:
        query = query.where(or_(Offer.status == "sent", active_accepted))
    if before is not None:
        query = query.where(Offer.id < before)
    return list(db.scalars(query.order_by(Offer.id.desc()).limit(limit)))


def count_offers(db: Session, maalem_id: int) -> dict[str, int]:
    counts = dict.fromkeys(STATES, 0)
    for status, n in db.execute(
        select(Offer.status, func.count()).where(*_last_ones(maalem_id)).group_by(Offer.status)
    ):
        counts[STATE_OF[status]] += n
    return counts
