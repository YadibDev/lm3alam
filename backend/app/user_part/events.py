"""One row in job_events for each action on a job."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import JobEvent


def add_event(db: Session, job_id: int, actor_id: int | None, kind: str, /, **data) -> JobEvent:
    """`data` may use any key, even `kind`: the first four are positional only."""
    event = JobEvent(job_id=job_id, actor_id=actor_id, kind=kind, data=data)
    db.add(event)
    return event


def last_event(db: Session, job_id: int, kinds: tuple[str, ...]) -> JobEvent | None:
    return db.scalars(
        select(JobEvent)
        .where(JobEvent.job_id == job_id, JobEvent.kind.in_(kinds))
        .order_by(JobEvent.id.desc())
        .limit(1)
    ).first()
