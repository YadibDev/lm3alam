from contextlib import asynccontextmanager
from datetime import datetime, timezone
from urllib.parse import urlencode

from authlib.integrations.base_client import OAuthError
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from joserfc.errors import JoseError
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.middleware.sessions import SessionMiddleware
from starlette.responses import RedirectResponse

from app import live, maalem_part, user_part
from app.auth.dependencies import require_csrf
from app.auth.google import (
    GoogleIdentityError,
    build_google_login_redirect,
    create_google_oauth,
    validate_google_callback,
)
from app.auth.password import Credentials, NewCredentials, forget_tries, limit_tries, register, sign_in
from app.auth.profile import ProfileUpdate, serialize_user
from app.auth.sessions import (
    create_session,
    expire_session_cookie,
    get_session,
)
from app.auth.next_page import safe_next
from app.auth.settings import GoogleAuthSettings
from app.auth.users import EmailConflictError, find_or_create_google_user
from app.bouch3ayb.router import router as bouch3ayb_router
from app.database import get_db
from app.maalem_profile import router as maalem_profile_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Each part can add its own start/stop work here.
    async with user_part.lifespan(app), live.lifespan():
        yield


auth_settings = GoogleAuthSettings.from_env()
google_oauth = create_google_oauth(auth_settings)
google_client = google_oauth.create_client("google")

app = FastAPI(
    title="Website API",
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)
app.add_middleware(
    SessionMiddleware,
    secret_key=auth_settings.session_secret,
    session_cookie="lm3alam_oauth",
    max_age=600,
    same_site="lax",
    https_only=True,
)
app.include_router(bouch3ayb_router)

user_part.install(app)  # person 3: /api/v1 requests of the normal user
maalem_part.install(app)  # person 2: /api/v1/maalem and /api/v1/notifications
app.include_router(live.router)  # /api/v1/live: tells the open pages what changed
app.include_router(maalem_profile_router)  # person 1: /api/v1/maalems/{id}


@app.get("/api/health", tags=["health"])
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}


def _page(path: str, next_page: str, **query: str) -> str:
    """A page of the website that must lead on to `next_page`."""
    if next_page != "/":
        query["next"] = next_page
    return f"{path}?{urlencode(query)}" if query else path


@app.get("/api/auth/google/login", tags=["auth"])
async def google_login(request: Request, next: str = "/"):
    request.session["next"] = safe_next(next)
    return await build_google_login_redirect(request, google_client, auth_settings)


@app.get("/api/auth/google/callback", tags=["auth"])
async def google_callback(
    request: Request,
    db: Session = Depends(get_db),
):
    next_page = safe_next(request.session.get("next"))

    def back_to_login(error: str) -> RedirectResponse:
        return RedirectResponse(_page("/login", next_page, error=error), status_code=303)

    try:
        claims = await validate_google_callback(request, google_client)
        user = find_or_create_google_user(db, claims)
        response = RedirectResponse(
            next_page if user.profile_complete else _page("/welcome", next_page),
            status_code=303,
        )
        create_session(db, user, response, auth_settings.session_days)
        db.commit()
        return response
    except EmailConflictError:
        return back_to_login("email_conflict")
    except OAuthError:
        return back_to_login("oauth")
    except (GoogleIdentityError, JoseError):
        return back_to_login("identity")
    finally:
        request.session.clear()


@app.post("/api/auth/register", tags=["auth"], status_code=201)
def register_with_password(
    credentials: NewCredentials,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """A new account, signed in. The profile form asks for the name and phone next."""
    limit_tries(request, credentials.email)
    user = register(db, credentials)
    create_session(db, user, response, auth_settings.session_days)
    db.commit()
    return serialize_user(user)


@app.post("/api/auth/login", tags=["auth"])
def login_with_password(
    credentials: Credentials,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    limit_tries(request, credentials.email)
    user = sign_in(db, credentials)
    forget_tries(request, credentials.email)
    create_session(db, user, response, auth_settings.session_days)
    db.commit()
    return serialize_user(user)


@app.get("/api/auth/me", tags=["auth"])
def current_user(request: Request, db: Session = Depends(get_db)):
    session = get_session(request, db)
    if session is None:
        return {"authenticated": False}
    return {"authenticated": True, "user": serialize_user(session.user)}


@app.put("/api/auth/profile", tags=["auth"])
def update_profile(
    profile: ProfileUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    session = get_session(request, db)
    if session is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    require_csrf(request, session)
    user = session.user
    user.full_name = profile.full_name
    user.phone = profile.phone
    user.language = profile.language
    db.commit()
    return serialize_user(user)


@app.get("/api/auth/csrf", tags=["auth"])
def get_csrf_token(request: Request, db: Session = Depends(get_db)):
    session = get_session(request, db)
    if session is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"csrf_token": session.csrf_token}


@app.post("/api/auth/logout", tags=["auth"])
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    session = get_session(request, db)
    if session is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    require_csrf(request, session)
    session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    expire_session_cookie(response)
    response.status_code = 204
    return response
