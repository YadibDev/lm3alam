"""Reads and writes of tables owned by the others, with plain SQL.

users (person 1), maalems, maalem_trades, offers, price_changes (person 2).
Only the column names of docs/user-part.md, section 6 are used, so this file
keeps working when their real tables replace the stand-ins.
"""

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth.profile import photo_url
from app.models.user import User

from .geo import LatLng, area_name_ar, nearest_area_name
from .models import MAALEM_BUSY_STATUSES
from .settings import settings

_BUSY = ", ".join(f"'{s}'" for s in MAALEM_BUSY_STATUSES)

# A maalem can get jobs when approved, switched on, and without an active job.
_AVAILABLE_MAALEM = f"""
    m.status = 'approved'
    AND m.available_until > now()
    AND COALESCE(m.last_point, m.base_point) IS NOT NULL
    AND NOT EXISTS (
        SELECT 1 FROM jobs busy WHERE busy.maalem_id = m.user_id AND busy.status IN ({_BUSY})
    )
"""


def get_user(db: Session, user_id: int) -> User | None:
    return db.get(User, user_id)


def available_counts(db: Session, near: LatLng | None = None) -> dict[str, int]:
    """How many maalems of each trade are available now.

    With `near`, count only the ones that would get a job sent from there.
    """
    if near is None:
        rows = db.execute(
            text(
                f"""
                SELECT mt.trade_id, count(*) AS n
                FROM maalems m JOIN maalem_trades mt ON mt.maalem_id = m.user_id
                WHERE {_AVAILABLE_MAALEM}
                GROUP BY mt.trade_id
                """
            )
        )
        return {r.trade_id: r.n for r in rows}
    rows = db.execute(
        text(
            f"""
            SELECT mt.trade_id, least(count(*), :max) AS n
            FROM maalems m JOIN maalem_trades mt ON mt.maalem_id = m.user_id
            WHERE {_AVAILABLE_MAALEM}
              AND km_between(COALESCE(m.last_point, m.base_point), :p) <= :radius
            GROUP BY mt.trade_id
            """
        ),
        {"p": near, "radius": settings.dispatch_radius_km, "max": settings.dispatch_max},
    )
    return {r.trade_id: r.n for r in rows}


def maalems_for_job(
    db: Session, trade_id: str, point: LatLng, customer_id: int, job_id: int | None
) -> list[int]:
    """Rule 7: the nearest approved maalems within the radius who do this trade,
    are switched on and have no active job. A maalem with a cancelled offer on
    this job cannot answer it again."""
    rows = db.execute(
        text(
            f"""
            SELECT m.user_id
            FROM maalems m JOIN maalem_trades mt ON mt.maalem_id = m.user_id AND mt.trade_id = :trade
            WHERE {_AVAILABLE_MAALEM}
              AND m.user_id <> :customer
              AND km_between(COALESCE(m.last_point, m.base_point), :p) <= :radius
              AND NOT EXISTS (
                  SELECT 1 FROM offers o
                  WHERE o.job_id = :job AND o.maalem_id = m.user_id AND o.status = 'cancelled'
              )
            ORDER BY km_between(COALESCE(m.last_point, m.base_point), :p), m.user_id
            LIMIT :max
            """
        ),
        {
            "trade": trade_id,
            "customer": customer_id,
            "p": point,
            "radius": settings.dispatch_radius_km,
            "job": job_id or 0,
            "max": settings.dispatch_max,
        },
    )
    return [r.user_id for r in rows]


def maalem_cards(db: Session, maalem_ids: list[int]) -> dict[int, dict]:
    """Public facts about maalems: name, photo, town, rating, jobs done. Never the phone."""
    if not maalem_ids:
        return {}
    rows = db.execute(
        text(
            """
            SELECT u.id, u.full_name, u.photo_key, m.base_point,
                   (SELECT round(avg(r.stars)::numeric, 1) FROM ratings r WHERE r.to_user = u.id) AS rating,
                   (SELECT count(*) FROM ratings r WHERE r.to_user = u.id) AS ratings_count,
                   (SELECT count(*) FROM jobs j WHERE j.maalem_id = u.id AND j.status = 'closed') AS jobs_done
            FROM users u LEFT JOIN maalems m ON m.user_id = u.id
            WHERE u.id = ANY(:ids)
            """
        ),
        {"ids": list(maalem_ids)},
    )
    cards = {}
    for r in rows:
        cards[r.id] = {
            "id": r.id,
            "name": (r.full_name or "").split(" ")[0],
            "photo_url": photo_url(r.photo_key),
            "area_name": nearest_area_name(r.base_point),
            "area_name_ar": area_name_ar(nearest_area_name(r.base_point)),
            "rating": float(r.rating) if r.rating is not None else None,
            "ratings_count": r.ratings_count,
            "jobs_done": r.jobs_done,
        }
    return cards


def recent_reviews(db: Session, maalem_id: int, limit: int = 2) -> list[dict]:
    rows = db.execute(
        text(
            """
            SELECT r.stars, r.comment, r.created_at, u.full_name
            FROM ratings r JOIN users u ON u.id = r.from_user
            WHERE r.to_user = :m AND r.comment <> ''
            ORDER BY r.created_at DESC, r.id DESC
            LIMIT :limit
            """
        ),
        {"m": maalem_id, "limit": limit},
    )
    return [
        {
            "stars": r.stars,
            "comment": r.comment,
            "author_name": (r.full_name or "").split(" ")[0],
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


def maalem_position(db: Session, maalem_id: int) -> LatLng | None:
    row = db.execute(
        text("SELECT COALESCE(last_point, base_point) AS p FROM maalems WHERE user_id = :id"), {"id": maalem_id}
    ).first()
    return row.p if row else None


def sent_offers(db: Session, job_id: int) -> list:
    return list(
        db.execute(
            text(
                """
                SELECT id, job_id, maalem_id, kind, amount, parts_included, eta_minutes, note, status
                FROM offers WHERE job_id = :job AND status = 'sent' ORDER BY id
                """
            ),
            {"job": job_id},
        )
    )


def count_sent_offers_of(db: Session, job_ids: list[int]) -> dict[int, int]:
    rows = db.execute(
        text("SELECT job_id, count(*) AS n FROM offers WHERE job_id = ANY(:jobs) AND status = 'sent' GROUP BY job_id"),
        {"jobs": job_ids},
    )
    return {r.job_id: r.n for r in rows}


def count_sent_offers(db: Session, job_id: int) -> int:
    return count_sent_offers_of(db, [job_id]).get(job_id, 0)


def get_offer(db: Session, offer_id: int):
    return db.execute(
        text(
            "SELECT id, job_id, maalem_id, kind, amount, parts_included, eta_minutes, note, status"
            " FROM offers WHERE id = :id"
        ),
        {"id": offer_id},
    ).first()


def pending_price(db: Session, job_id: int):
    return db.execute(
        text(
            "SELECT id, job_id, amount, parts_included, reason, status FROM price_changes"
            " WHERE job_id = :job AND status = 'pending'"
        ),
        {"job": job_id},
    ).first()


def get_price_change(db: Session, price_change_id: int):
    return db.execute(
        text("SELECT id, job_id, amount, parts_included, reason, status FROM price_changes WHERE id = :id"),
        {"id": price_change_id},
    ).first()


def jobs_with_pending_price(db: Session, job_ids: list[int]) -> set[int]:
    return set(
        db.scalars(
            text("SELECT job_id FROM price_changes WHERE job_id = ANY(:jobs) AND status = 'pending'"), {"jobs": job_ids}
        )
    )


def agreed_parts_of(db: Session, job_ids: list[int]) -> dict[int, bool]:
    """With the parts or not, for the price the user accepted last on each job: a final price, else the offer."""
    rows = db.execute(
        text(
            """
            SELECT DISTINCT ON (job_id) job_id, parts_included FROM (
                SELECT job_id, parts_included, id, 1 AS rank FROM price_changes
                WHERE job_id = ANY(:jobs) AND status = 'accepted'
                UNION ALL
                SELECT job_id, parts_included, id, 2 FROM offers WHERE job_id = ANY(:jobs) AND status = 'accepted'
            ) agreed
            ORDER BY job_id, rank, id DESC
            """
        ),
        {"jobs": job_ids},
    )
    return {r.job_id: r.parts_included for r in rows}


def agreed_parts(db: Session, job_id: int) -> bool | None:
    return agreed_parts_of(db, [job_id]).get(job_id)
