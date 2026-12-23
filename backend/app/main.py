from datetime import datetime, timezone

from authlib.integrations.base_client import OAuthError
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from joserfc.errors import JoseError
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.middleware.sessions import SessionMiddleware
from starlette.responses import RedirectResponse

from app.auth.dependencies import require_csrf
from app.auth.google import (
    GoogleIdentityError,
    build_google_login_redirect,
    create_google_oauth,
    validate_google_callback,
)
from app.auth.profile import ProfileUpdate, serialize_user
from app.auth.sessions import (
    create_session,
    expire_session_cookie,
    get_session,
)
from app.auth.settings import GoogleAuthSettings
from app.auth.users import EmailConflictError, find_or_create_google_user
from app.database import get_db

auth_settings = GoogleAuthSettings.from_env()
google_oauth = create_google_oauth(auth_settings)
google_client = google_oauth.create_client("google")

app = FastAPI(
    title="Website API",
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
app.add_middleware(
    SessionMiddleware,
    secret_key=auth_settings.session_secret,
    session_cookie="lm3alam_oauth",
    max_age=600,
    same_site="lax",
    https_only=True,
)


@app.get("/api/health", tags=["health"])
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}


@app.get("/api/auth/google/login", tags=["auth"])
async def google_login(request: Request):
    return await build_google_login_redirect(request, google_client, auth_settings)


@app.get("/api/auth/google/callback", tags=["auth"])
async def google_callback(
    request: Request,
    db: Session = Depends(get_db),
):
    try:
        claims = await validate_google_callback(request, google_client)
        user = find_or_create_google_user(db, claims)
        response = RedirectResponse("/account", status_code=303)
        create_session(db, user, response, auth_settings.session_days)
        db.commit()
        return response
    except EmailConflictError:
        return RedirectResponse("/login?error=email_conflict", status_code=303)
    except OAuthError:
        return RedirectResponse("/login?error=oauth", status_code=303)
    except (GoogleIdentityError, JoseError):
        return RedirectResponse("/login?error=identity", status_code=303)
    finally:
        request.session.clear()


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
