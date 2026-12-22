import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session as DatabaseSession
from starlette.requests import Request
from starlette.responses import Response

from app.models.session import Session
from app.models.user import User

SESSION_COOKIE_NAME = "lm3alam_session"


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def cleanup_sessions(db: DatabaseSession, now: datetime) -> None:
    revoked_ids = list(
        db.scalars(
            select(Session.id)
            .where(Session.revoked_at.is_not(None))
            .limit(100)
        )
    )
    remaining = 100 - len(revoked_ids)
    if remaining:
        expired_ids = list(
            db.scalars(
                select(Session.id)
                .where(
                    Session.expires_at <= now,
                    Session.revoked_at.is_(None),
                )
                .limit(remaining)
            )
        )
        revoked_ids.extend(expired_ids)
    if revoked_ids:
        db.execute(delete(Session).where(Session.id.in_(revoked_ids)))


def create_session(
    db: DatabaseSession,
    user: User,
    response: Response,
    session_days: int = 7,
) -> Session:
    now = _utc_now()
    cleanup_sessions(db, now)
    cookie_value = secrets.token_urlsafe(32)
    session = Session(
        id=hashlib.sha256(cookie_value.encode("utf-8")).hexdigest(),
        user_id=user.id,
        csrf_token=secrets.token_urlsafe(32),
        expires_at=now + timedelta(days=session_days),
    )
    db.add(session)
    db.flush()
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=cookie_value,
        max_age=session_days * 24 * 60 * 60,
        path="/",
        secure=True,
        httponly=True,
        samesite="lax",
    )
    return session


def get_session(
    request: Request,
    db: DatabaseSession,
) -> Session | None:
    cookie_value = request.cookies.get(SESSION_COOKIE_NAME)
    if not cookie_value:
        return None
    digest = hashlib.sha256(cookie_value.encode("utf-8")).hexdigest()
    return db.scalar(
        select(Session).where(
            Session.id == digest,
            Session.expires_at > _utc_now(),
            Session.revoked_at.is_(None),
        )
    )


def expire_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        secure=True,
        httponly=True,
        samesite="lax",
    )


def csrf_token_matches(request: Request, session: Session) -> bool:
    supplied_token = request.headers.get("X-CSRF-Token")
    return bool(
        supplied_token
        and secrets.compare_digest(supplied_token, session.csrf_token)
    )
