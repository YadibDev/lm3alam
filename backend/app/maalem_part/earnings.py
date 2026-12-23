""""Gains": what the maalem received, their rating and their closed jobs."""

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.user_part.others import maalem_cards

# The day and the money: a job counts on the day it closed, in Morocco. "This week" is today and the 6 days before.
_WEEK = text(
    """
    SELECT COALESCE(sum(j.amount_paid), 0)
    FROM jobs j JOIN job_events e ON e.job_id = j.id AND e.kind = 'closed'
    WHERE j.maalem_id = :id AND j.status = 'closed'
      AND e.created_at >= (date_trunc('day', now() AT TIME ZONE 'Africa/Casablanca') - interval '6 days')
                          AT TIME ZONE 'Africa/Casablanca'
    """
)
# Only what the maalem cancelled. The customer's cancellations are not their fault.
_CANCELLED = text(
    """
    SELECT count(*) FROM job_events
    WHERE created_at >= now() - interval '30 days'
      AND ((kind = 'maalem_cancelled' AND CAST(data ->> 'maalem_id' AS integer) = :id)
           OR (kind = 'cancelled' AND actor_id = :id))
    """
)
_JOBS = text(
    """
    SELECT e.id AS event_id, e.created_at, j.id, j.trade_id, j.amount_paid, j.result,
           p.name_fr, p.name_ar, u.full_name, r.stars
    FROM jobs j
    JOIN job_events e ON e.job_id = j.id AND e.kind = 'closed'
    JOIN problem_types p ON p.id = j.problem_type_id
    JOIN users u ON u.id = j.customer_id
    LEFT JOIN ratings r ON r.job_id = j.id AND r.to_user = j.maalem_id
    WHERE j.maalem_id = :id AND j.status = 'closed'
      AND (CAST(:before AS integer) IS NULL
           OR (e.created_at, e.id) < (SELECT created_at, id FROM job_events WHERE id = :before))
    ORDER BY e.created_at DESC, e.id DESC
    LIMIT :limit
    """
)


def earnings_json(db: Session, maalem_id: int, before: int | None, limit: int) -> dict:
    found = db.execute(_JOBS, {"id": maalem_id, "before": before, "limit": limit + 1}).all()
    page = found[:limit]
    card = maalem_cards(db, [maalem_id])[maalem_id]
    return {
        "week": db.scalar(_WEEK, {"id": maalem_id}),
        "rating": card["rating"],
        "ratings_count": card["ratings_count"],
        "cancellations": db.scalar(_CANCELLED, {"id": maalem_id}),
        "jobs": [
            {
                "id": job.id,
                "trade_id": job.trade_id,
                "problem": {"name": job.name_fr, "name_ar": job.name_ar},
                "visit_only": job.result == "visit_only",
                "customer": (job.full_name or "").split(" ")[0],
                "closed_at": job.created_at.isoformat(),
                "stars": job.stars,
                "amount": job.amount_paid or 0,
            }
            for job in page
        ],
        "next": page[-1].event_id if len(found) > limit else None,
    }
