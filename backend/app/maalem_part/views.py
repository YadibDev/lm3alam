"""JSON shapes of the maalem side."""

from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.user_part.geo import area_name_ar, km_between
from app.user_part.jobs import utcnow
from app.user_part.models import Job, JobMedia, ProblemType
from app.user_part.others import agreed_parts, get_user, pending_price
from app.user_part.settings import settings

from .current import Maalem
from .models import Notification, Offer
from .offers import STATE_OF

# The chosen maalem sees who and where from the acceptance until the job closes.
CONTACT_STATUSES = ("assigned", "arrived", "working", "finished")


def maalem_json(maalem: Maalem) -> dict:
    return {
        "first_name": maalem.first_name,
        "photo_url": maalem.photo_url,
        "is_available": maalem.is_available,
        "is_busy": maalem.is_busy,
        "available_until": maalem.available_until.isoformat() if maalem.available_until else None,
    }


def _problems(db: Session, jobs: list[Job]) -> dict[str, ProblemType]:
    ids = {job.problem_type_id for job in jobs}
    return {p.id: p for p in db.scalars(select(ProblemType).where(ProblemType.id.in_(ids)))}


def _media_counts(db: Session, jobs: list[Job]) -> dict[tuple[int, str], int]:
    rows = db.execute(
        select(JobMedia.job_id, JobMedia.kind, func.count())
        .where(JobMedia.job_id.in_([job.id for job in jobs]))
        .group_by(JobMedia.job_id, JobMedia.kind)
    )
    return {(job_id, kind): n for job_id, kind, n in rows}


def offer_json(offer: Offer) -> dict:
    return {
        "id": offer.id,
        "job_id": offer.job_id,
        "state": STATE_OF[offer.status],
        "refused": offer.status == "refused",  # this offer, not only "somebody else was chosen"
        "kind": offer.kind,
        "amount": offer.amount,
        "parts_included": offer.parts_included,
        "eta_minutes": offer.eta_minutes,
        "created_at": offer.created_at.isoformat(),
    }


def jobs_json(db: Session, maalem: Maalem, jobs: list[Job], offers: dict[int, Offer]) -> list[dict]:
    """Never the name, the address or the exact point of the customer."""
    problems, counts = _problems(db, jobs), _media_counts(db, jobs)
    return [
        {
            "id": job.id,
            "status": job.status,
            "is_open": job.status == "open" and job.expires_at > utcnow(),
            "problem": {
                "id": job.problem_type_id,
                "name": problems[job.problem_type_id].name_fr,
                "name_ar": problems[job.problem_type_id].name_ar,
            },
            "description": job.description,
            "area_name": job.area_name,
            "area_name_ar": area_name_ar(job.area_name),
            "distance_km": round(km_between(maalem.point, job.point), 1) if maalem.point else None,
            "customer_price": job.customer_price,
            "photos": counts.get((job.id, "photo"), 0),
            "voices": counts.get((job.id, "voice"), 0),
            "sent_at": (job.expires_at - timedelta(minutes=settings.job_open_minutes)).isoformat(),
            "my_offer": offer_json(offers[job.id]) if job.id in offers else None,
        }
        for job in jobs
    ]


def job_detail_json(db: Session, maalem: Maalem, job: Job, offer: Offer | None) -> dict:
    result = jobs_json(db, maalem, [job], {job.id: offer} if offer else {})[0]
    media = db.scalars(select(JobMedia).where(JobMedia.job_id == job.id).order_by(JobMedia.id))
    result["media"] = [
        {"id": m.id, "kind": m.kind, "url": f"/api/v1/maalem/jobs/{job.id}/media/{m.id}"} for m in media
    ]
    result["contact"] = None
    # The chosen maalem sees what the customer paid once the job is closed.
    result["amount_paid"] = job.amount_paid if job.maalem_id == maalem.id else None
    if job.maalem_id == maalem.id and job.status in CONTACT_STATUSES:
        customer = get_user(db, job.customer_id)
        result["contact"] = {
            "name": customer.first_name,
            "phone": customer.phone,
            "address_note": job.address_note,
            "lat": job.point.lat,
            "lng": job.point.lng,
        }
    result["work"] = _work_json(db, job) if job.maalem_id == maalem.id else None
    return result


def _work_json(db: Session, job: Job) -> dict:
    """What the chosen maalem needs to do the job, and what became of it."""
    pending = pending_price(db, job.id) if job.status in ("arrived", "working") else None
    return {
        "arrives_at": job.arrives_at.isoformat() if job.arrives_at else None,
        "visit_price": job.visit_price,
        "agreed_price": job.agreed_price,
        "parts_included": agreed_parts(db, job.id) if job.agreed_price is not None else None,
        "pending_price": pending
        and {"amount": pending.amount, "parts_included": pending.parts_included, "reason": pending.reason},
        "result": job.result,
    }


def offers_json(db: Session, maalem: Maalem, offers: list[Offer]) -> list[dict]:
    jobs = jobs_json(db, maalem, [o.job for o in offers], {o.job_id: o for o in offers})
    return [{**offer_json(offer), "job": job} for offer, job in zip(offers, jobs)]


def notifications_json(db: Session, notes: list[Notification]) -> list[dict]:
    problems = _problems(db, [n.job for n in notes if n.job])
    return [
        {
            "id": n.id,
            "kind": n.kind,
            "is_read": n.read_at is not None,
            "created_at": n.created_at.isoformat(),
            "offer_id": n.offer_id,
            "job": n.job
            and {
                "id": n.job.id,
                "problem": {
                    "name": problems[n.job.problem_type_id].name_fr,
                    "name_ar": problems[n.job.problem_type_id].name_ar,
                },
                "area_name": n.job.area_name,
                "area_name_ar": area_name_ar(n.job.area_name),
            },
        }
        for n in notes
    ]
