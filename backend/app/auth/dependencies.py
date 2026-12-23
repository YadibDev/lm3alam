from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session as DatabaseSession

from app.auth.sessions import csrf_token_matches, get_session
from app.database import get_db
from app.models.session import Session
from app.models.user import User


def get_current_user(
    request: Request,
    db: DatabaseSession = Depends(get_db),
) -> User:
    session = get_session(request, db)
    if session is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return session.user


def require_csrf(request: Request, session: Session) -> None:
    if not csrf_token_matches(request, session):
        raise HTTPException(status_code=403, detail="Invalid CSRF token")
