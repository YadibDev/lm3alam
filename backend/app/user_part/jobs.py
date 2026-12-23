"""Sending a job and what the user can do while it is open.

Rules of docs/user-part.md, section 8: 5, 6, 7, 8, 14, 15 and 18.
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .errors import RuleError, not_found
from .events import add_event, last_event
from .geo import LatLng, in_morocco, nearest_area_name
from .media import attach_media, copy_media
from .models import Job, JobEvent, ProblemType, Trade
from .others import User, get_user, maalems_for_job
from .settings import settings

SEND_EVENTS = ("sent", "sent_again", "maalem_cancelled")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def open_until() -> datetime:
    return utcnow() + timedelta(minutes=settings.job_open_minutes)


# ---------------------------------------------------------------- expiry (rule 5)


def expire_due_jobs(db: Session, job_id: int | None = None, customer_id: int | None = None) -> list[int]:
    """Open jobs past expires_at become `expired`. Safe to run twice at once."""
    sql = "UPDATE jobs SET status = 'expired' WHERE status = 'open' AND expires_at <= now()"
    params: dict = {}
    if job_id is not None:
        sql += " AND id = :id"
        params["id"] = job_id
    if customer_id is not None:
        sql += " AND customer_id = :customer"
        params["customer"] = customer_id
    ids = [r.id for r in db.execute(text(sql + " RETURNING id"), params)]
    for expired_id in ids:
        db.execute(
            text("UPDATE offers SET status = 'not_chosen' WHERE job_id = :job AND status = 'sent'"),
            {"job": expired_id},
        )
        add_event(db, expired_id, None, "expired")
    db.commit()
    return ids


def auto_close_finished(db: Session) -> list[int]:
    """Rule 16: a finished job the user never confirms closes by itself."""
    ids = [
        r.id
        for r in db.execute(
            text(
                """
                UPDATE jobs SET status = 'closed',
                                amount_paid = COALESCE(amount_paid, agreed_price),
                                result = COALESCE(result, 'repaired')
                WHERE status = 'finished' AND finished_at <= now() - make_interval(hours => :hours)
                RETURNING id
                """
            ),
            {"hours": settings.auto_close_hours},
        )
    ]
    for closed_id in ids:
        add_event(db, closed_id, None, "closed", auto=True)
    db.commit()
    return ids


def job_for_customer(db: Session, user_id: int, job_id: int) -> Job:
    """The job if it belongs to this user, else 404 (rule 1). Checks expires_at."""
    job = db.get(Job, job_id, populate_existing=True)
    if job is None or job.customer_id != user_id:
        raise not_found()
    if job.status == "open" and job.expires_at <= utcnow():
        expire_due_jobs(db, job_id=job.id)
        db.refresh(job)
    return job


def lock(db: Session, job: Job) -> Job:
    db.refresh(job, with_for_update=True)
    return job


# ---------------------------------------------------------------- sending


def check_price(price: int | None) -> None:
    if price is not None and not settings.price_min <= price <= settings.price_max:
        raise RuleError("bad_price", 422)


def check_place(point: LatLng) -> None:
    if not in_morocco(point):
        raise RuleError("outside_area")


def _tell_maalems(db: Session, job: Job) -> list[int]:
    told = maalems_for_job(db, job.trade_id, job.point, job.customer_id, job.id)
    job.maalems_told = len(told)
    return told


def _check_how_often(db: Session, user_id: int) -> None:
    """Every job sent notifies the maalems near it, so nobody sends and cancels without end."""
    sent = db.scalar(
        select(func.count())
        .select_from(JobEvent)
        .join(Job, Job.id == JobEvent.job_id)
        .where(
            Job.customer_id == user_id,
            JobEvent.kind == "sent",
            JobEvent.created_at > utcnow() - timedelta(hours=1),
        )
    )
    if sent >= settings.jobs_per_hour:
        raise RuleError("too_many_jobs", 429)


def _same_press(db: Session, user_id: int, key: str | None) -> Job | None:
    """A job already sent with this Idempotency-Key (rule 18)."""
    if not key:
        return None
    return db.scalars(
        select(Job)
        .join(JobEvent, JobEvent.job_id == Job.id)
        .where(Job.customer_id == user_id, JobEvent.kind == "sent", JobEvent.data["client_key"].astext == key)
        .limit(1)
    ).first()


def create_job(db: Session, user: User, body, client_key: str | None = None) -> Job:
    already = _same_press(db, user.id, client_key)
    if already is not None:
        return already

    trade = db.get(Trade, body.trade_id)
    if trade is None:
        raise RuleError("bad_trade", 422)
    if not trade.is_open:
        raise RuleError("trade_closed")
    problem = db.get(ProblemType, body.problem_type_id)
    if problem is None or problem.trade_id != trade.id:
        raise RuleError("bad_problem", 422)
    description = body.description.strip()
    if problem.needs_description and not description:
        raise RuleError("description_needed", 422)
    point = LatLng(body.lat, body.lng)
    check_place(point)
    check_price(body.customer_price)

    expire_due_jobs(db, customer_id=user.id)  # a job past its time does not block
    if db.scalars(select(Job.id).where(Job.customer_id == user.id, Job.status == "open")).first():
        raise RuleError("job_already_open")
    _check_how_often(db, user.id)

    job = Job(
        customer_id=user.id,
        trade_id=trade.id,
        problem_type_id=problem.id,
        description=description,
        area_name=nearest_area_name(point),  # the server names the place, from the point
        point=point,
        address_note=body.address_note.strip(),
        status="open",
        customer_price=body.customer_price,
        created_at=utcnow(),
        expires_at=open_until(),
    )
    db.add(job)
    try:
        db.flush()
    except IntegrityError:  # another tab sent a job at the same moment
        db.rollback()
        raise RuleError("job_already_open")
    attach_media(db, user.id, job, body.media_ids, settings.max_photos)
    told = _tell_maalems(db, job)
    add_event(db, job.id, user.id, "sent", maalem_ids=told, client_key=client_key)
    db.commit()
    return job


def change_job(db: Session, user: User, job_id: int, body) -> Job:
    """PATCH: change the user's price (rule 8) or add a photo, while the job is open."""
    job = lock(db, job_for_customer(db, user.id, job_id))
    if job.status != "open":
        raise RuleError("job_gone")
    if "customer_price" in body.model_fields_set and body.customer_price != job.customer_price:
        check_price(body.customer_price)
        if job.price_changes_used >= settings.price_changes_max:
            raise RuleError("price_limit")
        add_event(db, job.id, user.id, "price_changed", old=job.customer_price, new=body.customer_price)
        job.customer_price = body.customer_price
        job.price_changes_used += 1
    if body.media_ids:
        attach_media(db, user.id, job, body.media_ids, settings.max_photos)
        add_event(db, job.id, user.id, "media_added", media_ids=body.media_ids)
    db.commit()
    return job


def send_again(db: Session, user: User, job_id: int) -> Job:
    """An expired or cancelled job goes out again as a new job, same photos and price."""
    old = job_for_customer(db, user.id, job_id)
    again = db.scalars(
        select(Job)
        .join(JobEvent, JobEvent.job_id == Job.id)
        .where(
            Job.customer_id == user.id,
            Job.status == "open",
            JobEvent.kind == "sent",
            JobEvent.data["again_from"].astext == str(old.id),
        )
        .limit(1)
    ).first()
    if again is not None:  # the same press twice (rule 18)
        return again
    if old.status not in ("expired", "cancelled"):
        raise RuleError("job_gone")
    trade = db.get(Trade, old.trade_id)
    if trade is None or not trade.is_open:
        raise RuleError("trade_closed")
    expire_due_jobs(db, customer_id=user.id)
    if db.scalars(select(Job.id).where(Job.customer_id == user.id, Job.status == "open")).first():
        raise RuleError("job_already_open")
    _check_how_often(db, user.id)

    job = Job(
        customer_id=user.id,
        trade_id=old.trade_id,
        problem_type_id=old.problem_type_id,
        description=old.description,
        area_name=old.area_name,
        point=old.point,
        address_note=old.address_note,
        status="open",
        customer_price=old.customer_price,
        created_at=utcnow(),
        expires_at=open_until(),
    )
    db.add(job)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise RuleError("job_already_open")
    copy_media(db, old.id, job)
    told = _tell_maalems(db, job)
    add_event(db, job.id, user.id, "sent", maalem_ids=told, again_from=str(old.id))
    db.commit()
    return job


# ---------------------------------------------------------------- lateness and cancelling


def late_minutes(job: Job) -> int:
    if job.status != "assigned" or job.arrives_at is None:
        return 0
    return max(0, int((utcnow() - job.arrives_at).total_seconds() // 60))


def is_late(job: Job) -> bool:
    """Rule 15: the maalem is this many minutes late."""
    return job.status == "assigned" and job.arrives_at is not None and (
        utcnow() >= job.arrives_at + timedelta(minutes=settings.late_minutes)
    )


def cancel_rule(job: Job) -> str:
    """Rule 14. 'free', 'with_reason' or 'no'."""
    if job.status == "open":
        return "free"
    if job.status == "assigned":
        return "with_reason"
    if job.status == "arrived" and job.visit_price is None:
        return "with_reason"  # fixed price, the work has not started
    return "no"  # a visit maalem is there, or the work started


def reopen_job(db: Session, job: Job, actor_id: int | None, kind: str, **data) -> list[int]:
    """The job is open again for new minutes. The chosen maalem's offer becomes
    `cancelled`, so he cannot answer this job again (rule 15)."""
    old_maalem = job.maalem_id
    maalem = get_user(db, old_maalem) if old_maalem else None
    db.execute(
        text("UPDATE offers SET status = 'cancelled' WHERE job_id = :job AND status = 'accepted'"), {"job": job.id}
    )
    db.execute(
        text("UPDATE price_changes SET status = 'refused' WHERE job_id = :job AND status = 'pending'"),
        {"job": job.id},
    )
    job.status = "open"
    job.maalem_id = None
    job.visit_price = None
    job.agreed_price = None
    job.accepted_at = None
    job.arrives_at = None
    job.expires_at = open_until()
    db.flush()  # may break jobs_one_open_per_customer: the caller decides
    told = _tell_maalems(db, job)
    add_event(
        db,
        job.id,
        actor_id,
        kind,
        maalem_id=old_maalem,
        maalem_name=maalem.first_name if maalem else "",
        maalem_ids=told,
        **data,
    )
    return told


def cancel_job(db: Session, user: User, job_id: int, reason: str, send_again_now: bool) -> Job:
    job = lock(db, job_for_customer(db, user.id, job_id))
    reason = reason.strip()

    if send_again_now:
        last = last_event(db, job.id, SEND_EVENTS)
        if job.status == "open" and last is not None and last.kind == "sent_again":
            return job  # the same press twice (rule 18)
        if job.status != "assigned":
            raise RuleError("too_late")
        if not is_late(job):
            raise RuleError("not_late")
        try:
            reopen_job(db, job, user.id, "sent_again", reason=reason or "late")
        except IntegrityError:
            db.rollback()
            raise RuleError("job_already_open")
        db.commit()
        return job

    if job.status == "cancelled":
        return job  # the same press twice (rule 18)
    rule = cancel_rule(job)
    if rule == "no":
        raise RuleError("too_late")
    if rule == "with_reason" and not reason:
        raise RuleError("reason_needed", 422)

    if job.status == "open":
        db.execute(
            text("UPDATE offers SET status = 'not_chosen' WHERE job_id = :job AND status = 'sent'"), {"job": job.id}
        )
    else:
        db.execute(
            text("UPDATE offers SET status = 'cancelled' WHERE job_id = :job AND status = 'accepted'"),
            {"job": job.id},
        )
        db.execute(
            text("UPDATE price_changes SET status = 'refused' WHERE job_id = :job AND status = 'pending'"),
            {"job": job.id},
        )
    add_event(db, job.id, user.id, "cancelled", reason=reason, maalem_id=job.maalem_id, status=job.status)
    job.status = "cancelled"
    db.commit()
    return job


def maalem_cancels(db: Session, job_id: int, maalem_id: int) -> Job:
    """For person 2: the chosen maalem cancels. The job is open again for new
    minutes and new offers can come. If the user has opened another job
    meanwhile, this one is cancelled instead."""
    job = db.get(Job, job_id, populate_existing=True)
    if job is None or job.maalem_id != maalem_id or job.status not in ("assigned", "arrived"):
        raise RuleError("job_gone")
    lock(db, job)
    try:
        reopen_job(db, job, maalem_id, "maalem_cancelled")
        db.commit()
    except IntegrityError:
        db.rollback()
        job = lock(db, db.get(Job, job_id, populate_existing=True))
        db.execute(
            text("UPDATE offers SET status = 'cancelled' WHERE job_id = :job AND status = 'accepted'"),
            {"job": job.id},
        )
        add_event(db, job.id, maalem_id, "cancelled", reason="maalem_cancelled", maalem_id=maalem_id)
        job.status = "cancelled"
        db.commit()
    return job
