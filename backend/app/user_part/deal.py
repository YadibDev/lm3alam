"""Accepting an offer, answering a final price, saying the maalem arrived and finished,
confirming the end, rating.

Rules of docs/user-part.md, section 8: 9, 10, 11, 12, 13, 16, 17 and 18.
"""

from datetime import timedelta

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .errors import RuleError, not_found
from .events import add_event, last_event
from .jobs import expire_due_jobs, job_for_customer, lock, utcnow
from .models import Job, Rating
from .others import User, get_offer, get_price_change, pending_price
from .settings import settings

ONE_ACCEPTANCE_AT_A_TIME = 1  # key of the advisory lock of rule 10


def accept_offer(db: Session, user: User, offer_id: int, seen_amount: int) -> Job:
    """Rule 9 and 10: the user accepts the amount on the screen. When two users
    accept the same maalem at the same moment, the first one wins."""
    try:
        db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": ONE_ACCEPTANCE_AT_A_TIME})
        offer = get_offer(db, offer_id)
        if offer is None:
            raise not_found()
        job = db.get(Job, offer.job_id, populate_existing=True)
        if job is None or job.customer_id != user.id:
            raise not_found()

        if offer.status == "accepted":  # the same press twice (rule 18)
            if job.maalem_id == offer.maalem_id and offer.amount == seen_amount:
                db.commit()
                return job
            raise RuleError("offer_gone")
        if job.status == "open" and job.expires_at <= utcnow():
            db.rollback()
            expire_due_jobs(db, job_id=job.id)
            raise RuleError("job_gone")
        if job.status != "open":
            raise RuleError("job_gone")

        won = db.execute(
            text(
                """
                UPDATE offers SET status = 'accepted'
                WHERE id = :offer AND status = 'sent' AND amount = :seen
                RETURNING job_id, maalem_id, kind, amount, eta_minutes
                """
            ),
            {"offer": offer_id, "seen": seen_amount},
        ).first()
        if won is None:
            if offer.status == "sent" and offer.amount != seen_amount:
                raise RuleError("price_changed")
            raise RuleError("offer_gone")

        assigned = db.execute(
            text(
                """
                UPDATE jobs
                   SET status = 'assigned', maalem_id = :maalem,
                       agreed_price = CASE WHEN :kind = 'fixed' THEN :amount END,
                       visit_price  = CASE WHEN :kind = 'visit' THEN :amount END,
                       accepted_at = now(), arrives_at = now() + make_interval(mins => :eta)
                 WHERE id = :job AND customer_id = :me AND status = 'open' AND expires_at > now()
                RETURNING id
                """
            ),
            {
                "maalem": won.maalem_id,
                "kind": won.kind,
                "amount": won.amount,
                "eta": won.eta_minutes,
                "job": won.job_id,
                "me": user.id,
            },
        ).first()
        if assigned is None:
            raise RuleError("job_gone")

        db.execute(
            text(
                """
                UPDATE offers
                   SET status = CASE WHEN job_id = :job THEN 'not_chosen' ELSE 'withdrawn' END
                 WHERE status = 'sent' AND (job_id = :job OR maalem_id = :maalem)
                """
            ),
            {"job": won.job_id, "maalem": won.maalem_id},
        )
        add_event(
            db,
            won.job_id,
            user.id,
            "accepted",
            offer_id=offer_id,
            maalem_id=won.maalem_id,
            kind=won.kind,
            amount=won.amount,
            eta_minutes=won.eta_minutes,
        )
        db.commit()
    except IntegrityError:  # this maalem got another job at the same moment
        db.rollback()
        raise RuleError("offer_gone")
    except RuleError:
        db.rollback()
        raise
    return db.get(Job, offer.job_id, populate_existing=True)


def answer_price(db: Session, user: User, price_change_id: int, seen_amount: int, accept: bool) -> Job:
    """Rules 11, 12, 13: accept or refuse a final price (or a later change)."""
    change = get_price_change(db, price_change_id)
    if change is None:
        raise not_found()
    job = lock(db, job_for_customer(db, user.id, change.job_id))
    change = get_price_change(db, price_change_id)  # read again under the lock

    # the same press twice (rule 18)
    if accept and change.status == "accepted" and change.amount == seen_amount:
        return job
    if not accept and change.status == "refused" and change.amount == seen_amount:
        return job
    if change.status != "pending":
        raise RuleError("price_gone")
    if job.status not in ("arrived", "working"):
        raise RuleError("job_gone")
    if change.amount != seen_amount:
        raise RuleError("price_changed")

    done = db.execute(
        text(
            "UPDATE price_changes SET status = :status WHERE id = :id AND status = 'pending' AND amount = :seen"
            " RETURNING id"
        ),
        {"status": "accepted" if accept else "refused", "id": change.id, "seen": seen_amount},
    ).first()
    if done is None:
        db.rollback()
        raise RuleError("price_changed")

    if accept:
        # The new price replaces the visit price: the user never pays both (rule 11).
        add_event(
            db,
            job.id,
            user.id,
            "price_accepted",
            price_change_id=change.id,
            amount=change.amount,
            old_price=job.agreed_price,
            visit_price=job.visit_price,
        )
        job.agreed_price = change.amount
    elif job.is_visit:
        # Refusing the final price of a visit closes the job: pay the visit (rule 12).
        add_event(db, job.id, user.id, "price_refused", price_change_id=change.id, amount=change.amount)
        job.status = "closed"
        job.result = "visit_only"
        job.amount_paid = job.visit_price
        job.finished_at = utcnow()
        add_event(db, job.id, user.id, "closed", result="visit_only", amount_paid=job.visit_price)
    else:
        # Refusing a later change keeps the old price; the work continues (rule 13).
        add_event(
            db, job.id, user.id, "price_refused", price_change_id=change.id, amount=change.amount, kept=job.agreed_price
        )
    db.commit()
    return job


def mark_arrived(db: Session, user: User, job_id: int) -> Job:
    """The user says the maalem is at the house (the maalem side may say it too)."""
    job = lock(db, job_for_customer(db, user.id, job_id))
    if job.status in ("arrived", "working", "finished", "closed"):
        return job  # already there, or the same press twice (rule 18)
    if job.status != "assigned":
        raise RuleError("job_gone")
    job.status = "arrived"
    add_event(db, job.id, user.id, "arrived_by_customer", maalem_id=job.maalem_id)
    db.commit()
    return job


def mark_finished(db: Session, user: User, job_id: int) -> Job:
    """The user says the work is over; then they confirm the amount paid and rate (rules 16, 17)."""
    job = lock(db, job_for_customer(db, user.id, job_id))
    if job.status in ("finished", "closed"):
        return job  # the same press twice (rule 18)
    if job.status not in ("arrived", "working"):
        raise RuleError("job_gone")
    if pending_price(db, job.id) is not None:
        raise RuleError("price_waiting")  # the final price of the maalem needs an answer first
    job.status = "finished"
    job.finished_at = utcnow()
    add_event(db, job.id, user.id, "finished_by_customer", maalem_id=job.maalem_id)
    db.commit()
    return job


def confirm_job(db: Session, user: User, job_id: int, amount_paid: int) -> Job:
    """Rule 16: the user confirms the end and the amount paid."""
    job = lock(db, job_for_customer(db, user.id, job_id))
    if job.status == "closed" and job.amount_paid == amount_paid and job.result == "repaired":
        return job  # the same press twice (rule 18)
    if job.status != "finished":
        raise RuleError("job_gone")
    job.status = "closed"
    job.amount_paid = amount_paid
    job.result = job.result or "repaired"
    if job.agreed_price is not None and amount_paid > job.agreed_price:
        add_event(db, job.id, user.id, "paid_more", agreed_price=job.agreed_price, amount_paid=amount_paid)
    add_event(db, job.id, user.id, "closed", amount_paid=amount_paid)
    db.commit()
    return job


def closed_at(db: Session, job: Job):
    event = last_event(db, job.id, ("closed",))
    return event.created_at if event else job.finished_at


def rating_window_open(db: Session, job: Job) -> bool:
    when = closed_at(db, job)
    return job.status == "closed" and when is not None and utcnow() <= when + timedelta(days=settings.rating_days)


def my_rating(db: Session, job: Job, user_id: int) -> Rating | None:
    return db.scalars(select(Rating).where(Rating.job_id == job.id, Rating.from_user == user_id)).first()


def rate_job(db: Session, user: User, job_id: int, stars: int, comment: str) -> Rating:
    """Rule 17: 1 to 5 stars and a comment, once, within the days after the job closes."""
    job = lock(db, job_for_customer(db, user.id, job_id))
    comment = comment.strip()
    existing = my_rating(db, job, user.id)
    if existing is not None:
        if existing.stars == stars and existing.comment == comment:
            return existing  # the same press twice (rule 18)
        raise RuleError("already_rated")
    if job.status != "closed" or job.maalem_id is None:
        raise RuleError("cannot_rate")
    if not rating_window_open(db, job):
        raise RuleError("rating_closed")
    rating = Rating(job_id=job.id, from_user=user.id, to_user=job.maalem_id, stars=stars, comment=comment)
    db.add(rating)
    add_event(db, job.id, user.id, "rated", stars=stars)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = my_rating(db, job, user.id)
        if existing is not None and existing.stars == stars and existing.comment == comment:
            return existing
        raise RuleError("already_rated")
    return rating
