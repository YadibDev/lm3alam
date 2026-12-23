"""Notifications, kept in the database.

They are written in the same transaction as the job event that causes them, so
one never exists without the other. Every way to change a job writes a row in
`job_events`, so nobody has to remember to notify.

The same place announces the change to the open pages (app/live.py).
"""

from sqlalchemy import event, func, select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session, joinedload

from app.live import announce
from app.user_part.errors import not_found
from app.user_part.models import JobEvent

from .models import Notification

# for a maalem
JOB_NEW = "job_new"
OFFER_ACCEPTED = "offer_accepted"
OFFER_REFUSED = "offer_refused"
OFFER_NOT_CHOSEN = "offer_not_chosen"
JOB_CANCELLED = "job_cancelled"
PRICE_ANSWERS = ("price_accepted", "price_refused")  # the customer answered the final price
# for the customer: what happened on their job -> the notification
FOR_CUSTOMER = {
    "offer_sent": "offer_new",
    "arrived": "maalem_arrived",
    "price_sent": "price_new",
    "finished": "job_finished",
    "maalem_cancelled": "maalem_cancelled",
    "expired": "job_expired",
}

# for the chosen maalem: the customer moved the job on (they may do it when the maalem forgets)
FOR_MAALEM = {
    "arrived_by_customer": "customer_says_arrived",
    "finished_by_customer": "customer_says_finished",
    "closed": "job_closed",
}

_REFUSED = text("SELECT maalem_id FROM offers WHERE job_id = :job AND status = 'refused'")
_NOT_CHOSEN = text("SELECT id, maalem_id FROM offers WHERE job_id = :job AND status = 'not_chosen'")
_CUSTOMER = text("SELECT customer_id FROM jobs WHERE id = :job")
_MAALEM = text("SELECT maalem_id FROM jobs WHERE id = :job")
# Everybody who may have this job on the screen.
_PEOPLE = text(
    """
    SELECT customer_id FROM jobs WHERE id = :job
    UNION SELECT maalem_id FROM offers WHERE job_id = :job
    UNION SELECT CAST(jsonb_array_elements_text(data -> 'maalem_ids') AS integer) FROM job_events
          WHERE job_id = :job AND data ? 'maalem_ids'
    """
)


def _write(connection, rows: list[dict]) -> None:
    if rows:
        connection.execute(insert(Notification).on_conflict_do_nothing(constraint="notifications_once_per_offer"), rows)


@event.listens_for(JobEvent, "after_insert")
def _on_job_event(_mapper, connection, job_event: JobEvent) -> None:
    job, kind, data = job_event.job_id, job_event.kind, job_event.data or {}

    def row(user_id: int, what: str, offer_id: int | None = None) -> dict:
        return {"user_id": user_id, "kind": what, "job_id": job, "offer_id": offer_id}

    rows = []
    if kind in ("sent", "sent_again", "maalem_cancelled"):  # the job is open: tell the maalems near it
        refused = set(connection.scalars(_REFUSED, {"job": job}))
        rows += [row(maalem, JOB_NEW) for maalem in data.get("maalem_ids", []) if maalem not in refused]
    if kind == "accepted":
        rows.append(row(data["maalem_id"], OFFER_ACCEPTED, data["offer_id"]))
    if kind in PRICE_ANSWERS:
        rows.append(row(connection.scalar(_MAALEM, {"job": job}), kind))
    if kind == "offer_refused":
        rows.append(row(data["maalem_id"], OFFER_REFUSED, data["offer_id"]))
    if kind in ("accepted", "cancelled", "expired"):  # the offers that waited have their answer
        rows += [row(o.maalem_id, OFFER_NOT_CHOSEN, o.id) for o in connection.execute(_NOT_CHOSEN, {"job": job})]
    # The chosen maalem loses the job, unless it was their own decision.
    chosen = data.get("maalem_id")
    if kind in ("cancelled", "sent_again") and chosen and chosen != job_event.actor_id:
        rows.append(row(chosen, JOB_CANCELLED))
    if kind == "cancelled" and chosen and chosen == job_event.actor_id:
        rows.append(row(connection.scalar(_CUSTOMER, {"job": job}), "maalem_cancelled"))
    if kind in FOR_CUSTOMER:
        rows.append(row(connection.scalar(_CUSTOMER, {"job": job}), FOR_CUSTOMER[kind], data.get("offer_id")))
    after_refusal = data.get("result") == "visit_only"  # `price_refused` already says it
    if kind in FOR_MAALEM and not after_refusal and (maalem := connection.scalar(_MAALEM, {"job": job})):
        rows.append(row(maalem, FOR_MAALEM[kind]))
    _write(connection, rows)
    people = set(connection.scalars(_PEOPLE, {"job": job}))
    announce(connection, job, people, {item["user_id"] for item in rows})


# ---------------------------------------------------------------- reading them


def list_notifications(db: Session, user_id: int, before: int | None, limit: int) -> list[Notification]:
    query = select(Notification).where(Notification.user_id == user_id).options(joinedload(Notification.job))
    if before is not None:
        query = query.where(Notification.id < before)
    return list(db.scalars(query.order_by(Notification.id.desc()).limit(limit)))


def unread_count(db: Session, user_id: int) -> int:
    return db.scalar(
        select(func.count()).where(Notification.user_id == user_id, Notification.read_at.is_(None))
    )


def mark_read(db: Session, user_id: int, notification_id: int) -> None:
    note = db.get(Notification, notification_id)
    if note is None or note.user_id != user_id:
        raise not_found()
    if note.read_at is None:
        note.read_at = func.now()
    db.commit()


def mark_all_read(db: Session, user_id: int, up_to: int) -> None:
    """`up_to`: the newest one on the screen. One that arrives meanwhile stays unread."""
    db.execute(
        update(Notification)
        .where(Notification.user_id == user_id, Notification.id <= up_to, Notification.read_at.is_(None))
        .values(read_at=func.now())
    )
    db.commit()
