"""Who is calling. Every request of the user part uses `current_user`.

STAND-IN until person 1 delivers the real login: the user id comes from the
header `X-Dev-User`. It works only when APP_ENV=dev, and the server refuses
to start with it anywhere else (see `check_login_standin`).
"""

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db

from .errors import RuleError
from .others import User, get_user
from .settings import settings

DEV_USER_HEADER = "X-Dev-User"
LOGIN_IS_STANDIN = True


def check_login_standin() -> None:
    if LOGIN_IS_STANDIN and settings.app_env != "dev":
        raise RuntimeError(
            "The dev login stand-in (X-Dev-User header) is active. It only runs with APP_ENV=dev. "
            "Plug in the real login of person 1 before running anywhere else."
        )


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    if settings.app_env != "dev":  # second lock, in case the startup check was skipped
        raise RuleError("not_signed_in", 401)
    raw = request.headers.get(DEV_USER_HEADER, "").strip()
    if not raw.isdigit():
        raise RuleError("not_signed_in", 401)
    user = get_user(db, int(raw))
    if user is None:
        raise RuleError("not_signed_in", 401)
    return user
