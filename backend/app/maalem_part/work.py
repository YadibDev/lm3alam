"""The chosen maalem does the job:

    assigned -> arrived -> working -> finished     (then the customer confirms: user_part/deal.py)
                   \\ final price: waits for the customer, who accepts or refuses it

A visit needs an accepted final price before the work starts. Every step locks the job first,
so a double press counts once, and an answer of the customer at the same moment waits its turn.
"""

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.user_part.errors import RuleError, not_found
from app.user_part.events import add_event
from app.user_part.jobs import check_price, maalem_cancels, utcnow
from app.user_part.models import Job
from app.user_part.others import pending_price

from .current import Maalem
from .offers import latest_offers

_END_WAITING = text(
    "UPDATE price_changes SET status = 'refused' WHERE job_id = :job AND status = 'pending' RETURNING id, amount"
)


def _locked(db: Session, maalem: Maalem, job_id: int) -> Job:
    """The job of this maalem. Somebody else's job does not exist; one they lost is `job_gone`."""
    job = db.get(Job, job_id, populate_existing=True, with_for_update=True)
    if job is None or (job.maalem_id != maalem.id and not latest_offers(db, maalem.id, [job_id])):
        raise not_found()
    return job


def _mine(db: Session, maalem: Maalem, job_id: int) -> Job:
    job = _locked(db, maalem, job_id)
    if job.maalem_id != maalem.id:
        raise RuleError("job_gone")
    return job


def _step(db: Session, maalem: Maalem, job_id: int, before: str, after: str, event: str) -> tuple[Job, bool]:
    """The job, and whether it still has to move (not when the button is pressed twice)."""
    job = _mine(db, maalem, job_id)
    if job.status == after:
        return job, False
    if job.status != before:
        raise RuleError("job_gone")
    if after != "arrived" and pending_price(db, job_id):
        raise RuleError("price_waiting")
    if after == "working" and job.agreed_price is None:
        raise RuleError("price_needed")
    job.status = after
    add_event(db, job_id, maalem.id, event)
    return job, True


def arrive(db: Session, maalem: Maalem, job_id: int) -> Job:
    job, _ = _step(db, maalem, job_id, "assigned", "arrived", "arrived")
    db.commit()
    return job


def start(db: Session, maalem: Maalem, job_id: int) -> Job:
    job, _ = _step(db, maalem, job_id, "arrived", "working", "started")
    db.commit()
    return job


def finish(db: Session, maalem: Maalem, job_id: int) -> Job:
    job, moved = _step(db, maalem, job_id, "working", "finished", "finished")
    if moved:
        job.finished_at = utcnow()
    db.commit()
    return job


def send_price(db: Session, maalem: Maalem, job_id: int, amount: int, parts: bool, reason: str) -> Job:
    """The final price, or a later change. It replaces the one that still waits."""
    check_price(amount)
    reason = reason.strip()
    job = _mine(db, maalem, job_id)
    if job.status not in ("arrived", "working"):
        raise RuleError("job_gone")
    waiting = pending_price(db, job_id)
    if waiting and (waiting.amount, waiting.parts_included, waiting.reason) == (amount, parts, reason):
        return job  # the same press twice
    db.execute(_END_WAITING, {"job": job_id})
    change = db.scalar(
        text(
            "INSERT INTO price_changes (job_id, amount, parts_included, reason, status)"
            " VALUES (:job, :amount, :parts, :reason, 'pending') RETURNING id"
        ),
        {"job": job_id, "amount": amount, "parts": parts, "reason": reason},
    )
    add_event(
        db, job_id, maalem.id, "price_sent", price_change_id=change, amount=amount, parts_included=parts
    )
    db.commit()
    return job


def take_back_price(db: Session, maalem: Maalem, job_id: int) -> Job:
    """The price that waits is taken back: the one agreed before stays."""
    job = _mine(db, maalem, job_id)
    gone = db.execute(_END_WAITING, {"job": job_id}).first()
    if gone:
        add_event(db, job_id, maalem.id, "price_withdrawn", price_change_id=gone.id, amount=gone.amount)
    db.commit()
    return job


def cancel(db: Session, maalem: Maalem, job_id: int) -> Job:
    """Until the work starts. The job is open again for the others."""
    job = _locked(db, maalem, job_id)  # the lock stays until maalem_cancels ends the transaction
    if job.maalem_id != maalem.id and latest_offers(db, maalem.id, [job_id])[job_id].status == "cancelled":
        return job  # the same press twice
    return maalem_cancels(db, job_id, maalem.id)
