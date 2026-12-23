"""Who is calling. Every request of the user part uses `current_user`."""

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.auth.sessions import csrf_token_matches, get_session
from app.database import get_db
from app.models.user import User

from .errors import RuleError

READ_ONLY = ("GET", "HEAD", "OPTIONS")


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    session = get_session(request, db)
    if session is None:
        raise RuleError("not_signed_in", 401)
    if request.method not in READ_ONLY and not csrf_token_matches(request, session):
        raise RuleError("bad_csrf_token", 403)
    return session.user
