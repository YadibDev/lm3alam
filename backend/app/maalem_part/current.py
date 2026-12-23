"""Which maalem is calling, and whether they can take a job now.

The login is only here: `current_maalem` stands on `current_user` of the user
part, which reads the session of the login.
"""

import os
from dataclasses import dataclass
from datetime import datetime

from fastapi import Depends
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.auth.profile import photo_url
from app.database import get_db
from app.models.user import User
from app.user_part.auth import current_user
from app.user_part.errors import RuleError
from app.user_part.geo import LatLng
from app.user_part.jobs import check_place
from app.user_part.models import MAALEM_BUSY_STATUSES, Trade

# The day of a maalem ends at this hour, in Morocco.
DAY_ENDS = "21 hours"


@dataclass
class Maalem:
    id: int
    first_name: str
    photo_url: str | None
    trades: list[str]
    point: LatLng | None
    available_until: datetime
    is_available: bool
    is_busy: bool  # has an active job

    @property
    def can_take_jobs(self) -> bool:
        return self.is_available and not self.is_busy and self.point is not None


def get_maalem(db: Session, user: User) -> Maalem:
    """The approved maalem of this user, else 403 `not_maalem`, or `maalem_pending` before the approval."""
    row = db.execute(
        text(
            """
            SELECT COALESCE(m.last_point, m.base_point) AS point, m.available_until,
                   COALESCE(m.available_until > now(), false) AS is_available,
                   ARRAY(SELECT trade_id FROM maalem_trades WHERE maalem_id = m.user_id) AS trades,
                   EXISTS (SELECT 1 FROM jobs WHERE maalem_id = m.user_id AND status = ANY(:busy)) AS is_busy
            FROM maalems m WHERE m.user_id = :id AND m.status = 'approved'
            """
        ),
        {"id": user.id, "busy": list(MAALEM_BUSY_STATUSES)},
    ).first()
    if row is None:
        waiting = db.scalar(text("SELECT status = 'pending' FROM maalems WHERE user_id = :id"), {"id": user.id})
        raise RuleError("maalem_pending" if waiting else "not_maalem", 403)
    return Maalem(
        id=user.id,
        first_name=user.first_name,
        photo_url=photo_url(user.photo_key),
        trades=row.trades,
        point=row.point,
        available_until=row.available_until,
        is_available=row.is_available,
        is_busy=row.is_busy,
    )


def current_maalem(user: User = Depends(current_user), db: Session = Depends(get_db)) -> Maalem:
    return get_maalem(db, user)


def register_maalem(db: Session, user: User, trades: set[str], point: LatLng) -> None:
    """A signed-in user becomes a maalem.

    A chosen maalem sees the phone and address of the customer, so a new one waits until
    the team approves them. In development there is no team: approved at once.
    """
    if not user.profile_complete:  # the customer needs a name and a phone
        raise RuleError("profile_incomplete")
    check_place(point)
    found = db.scalar(select(func.count()).select_from(Trade).where(Trade.id.in_(trades), Trade.is_open))
    if found != len(trades):
        raise RuleError("bad_trade", 422)
    status = "approved" if os.environ.get("APP_ENV", "").lower() == "dev" else "pending"
    new = db.scalar(
        text(
            "INSERT INTO maalems (user_id, status, base_point) VALUES (:id, :status, :point)"
            " ON CONFLICT (user_id) DO NOTHING RETURNING user_id"
        ),
        {"id": user.id, "status": status, "point": point},
    )
    if new is None:
        raise RuleError("already_maalem")
    db.execute(
        text("INSERT INTO maalem_trades (maalem_id, trade_id) VALUES (:id, :trade)"),
        [{"id": user.id, "trade": trade} for trade in sorted(trades)],
    )
    db.commit()


def set_available(db: Session, maalem_id: int, available: bool) -> None:
    """Switched on until the end of the day (the next one when it is already late)."""
    db.execute(
        text(
            """
            UPDATE maalems SET available_until = CASE WHEN NOT :on THEN now() ELSE (
                date_trunc('day', (now() AT TIME ZONE 'Africa/Casablanca') + interval '1 day' - CAST(:ends AS interval))
                + CAST(:ends AS interval)
            ) AT TIME ZONE 'Africa/Casablanca' END
            WHERE user_id = :id
            """
        ),
        {"on": available, "ends": DAY_ENDS, "id": maalem_id},
    )
    db.commit()
