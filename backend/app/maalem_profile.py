"""The public profile of a maalem (person 1): GET /api/v1/maalems/{id}.

The same facts as on an offer, with more reviews. Never the phone: it appears
only on the job, after the user accepted an offer (rule 2).
"""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.user_part.auth import current_user
from app.user_part.errors import not_found
from app.user_part.others import maalem_cards, recent_reviews

MAX_REVIEWS = 20
MAX_ID = 2**63 - 1

router = APIRouter(prefix="/api/v1", tags=["maalem profile"])


@router.get("/maalems/{maalem_id}")
def get_maalem_profile(maalem_id: int, _user: User = Depends(current_user), db: Session = Depends(get_db)):
    # A user who is not a maalem, or not approved, answers like an id that does not exist.
    if not 0 < maalem_id <= MAX_ID or not _is_approved(db, maalem_id):
        raise not_found()
    profile = maalem_cards(db, [maalem_id])[maalem_id]
    profile["trade_ids"] = _trade_ids(db, maalem_id)
    profile["reviews"] = recent_reviews(db, maalem_id, MAX_REVIEWS)
    return profile


def _is_approved(db: Session, maalem_id: int) -> bool:
    row = db.execute(
        text("SELECT 1 FROM maalems WHERE user_id = :id AND status = 'approved'"), {"id": maalem_id}
    ).first()
    return row is not None


def _trade_ids(db: Session, maalem_id: int) -> list[str]:
    rows = db.execute(
        text(
            "SELECT t.id FROM maalem_trades mt JOIN trades t ON t.id = mt.trade_id"
            " WHERE mt.maalem_id = :id ORDER BY t.position"
        ),
        {"id": maalem_id},
    )
    return list(rows.scalars())
