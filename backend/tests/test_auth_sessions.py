import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from http.cookies import SimpleCookie

import httpx
import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, func, or_, select
from sqlalchemy.orm import sessionmaker
from starlette.requests import Request
from starlette.responses import Response

from app.auth.dependencies import get_current_user
from app.database import Base, get_db
from app.main import app
from app.models.session import Session
from app.models.user import User


@pytest.fixture
def auth_db(tmp_path):
    engine = create_engine(
        f"sqlite+pysqlite:///{tmp_path / 'auth-sessions.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        with factory() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    yield factory
    app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def _create_user(db_factory):
    with db_factory() as db:
        user = User(
            google_subject="session-test-subject",
            email="user@example.com",
            full_name="Session Test User",
            photo_key="https://example.com/avatar.png",
        )
        db.add(user)
        db.commit()
        return user.id


def _create_browser_session(db_factory):
    from app.auth.sessions import create_session

    user_id = _create_user(db_factory)
    with db_factory() as db:
        user = db.get(User, user_id)
        response = Response()
        session = create_session(db, user, response)
        db.commit()
        cookie = SimpleCookie(response.headers["set-cookie"])["lm3alam_session"].value
        return cookie, session.id, session.csrf_token


def _count(db_factory, model):
    with db_factory() as db:
        return db.scalar(select(func.count()).select_from(model))


def _request_with_cookie(cookie=None):
    headers = []
    if cookie is not None:
        headers.append((b"cookie", f"lm3alam_session={cookie}".encode()))
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/",
            "headers": headers,
        }
    )


def test_current_user_dependency_returns_user_for_live_session(auth_db):
    cookie, _, _ = _create_browser_session(auth_db)
    with auth_db() as db:
        user = get_current_user(_request_with_cookie(cookie), db)

    assert user.id == _user_id(auth_db)


def test_current_user_dependency_rejects_anonymous_request(auth_db):
    with auth_db() as db:
        with pytest.raises(HTTPException) as error:
            get_current_user(_request_with_cookie(), db)

    assert error.value.status_code == 401


@pytest.mark.anyio
async def test_me_returns_exact_anonymous_shape(auth_db):
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as client:
        response = await client.get("/api/auth/me")

    assert response.status_code == 200
    assert response.json() == {"authenticated": False}


@pytest.mark.anyio
async def test_me_returns_public_user_fields_only(auth_db):
    cookie, _, _ = _create_browser_session(auth_db)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        cookies={"lm3alam_session": cookie},
    ) as client:
        response = await client.get("/api/auth/me")

    assert response.status_code == 200
    assert response.json() == {
        "authenticated": True,
        "user": {
            "id": _user_id(auth_db),
            "email": "user@example.com",
            "full_name": "Session Test User",
            "first_name": "Session",
            "photo_url": "https://example.com/avatar.png",
            "phone": None,
            "language": "fr",
            "profile_complete": False,
        },
    }


def _user_id(db_factory):
    with db_factory() as db:
        return db.scalar(select(User.id))


@pytest.mark.anyio
@pytest.mark.parametrize("invalid_state", ["expired", "revoked"])
async def test_me_returns_anonymous_shape_for_expired_or_revoked_session(
    auth_db, invalid_state
):
    cookie, session_id, _ = _create_browser_session(auth_db)
    with auth_db() as db:
        session = db.get(Session, session_id)
        if invalid_state == "expired":
            session.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        else:
            session.revoked_at = datetime.now(timezone.utc)
        db.commit()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        cookies={"lm3alam_session": cookie},
    ) as client:
        response = await client.get("/api/auth/me")

    assert response.status_code == 200
    assert response.json() == {"authenticated": False}


@pytest.mark.anyio
async def test_csrf_requires_live_session_and_returns_its_token(auth_db):
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as anonymous_client:
        anonymous_response = await anonymous_client.get("/api/auth/csrf")

    cookie, _, csrf_token = _create_browser_session(auth_db)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        cookies={"lm3alam_session": cookie},
    ) as authenticated_client:
        authenticated_response = await authenticated_client.get("/api/auth/csrf")

    assert anonymous_response.status_code == 401
    assert authenticated_response.status_code == 200
    assert authenticated_response.json() == {"csrf_token": csrf_token}


@pytest.mark.anyio
@pytest.mark.parametrize("session_state", ["expired", "revoked"])
async def test_csrf_rejects_expired_or_revoked_session(auth_db, session_state):
    cookie, session_id, _ = _create_browser_session(auth_db)
    with auth_db() as db:
        session = db.get(Session, session_id)
        if session_state == "expired":
            session.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        else:
            session.revoked_at = datetime.now(timezone.utc)
        db.commit()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        cookies={"lm3alam_session": cookie},
    ) as client:
        response = await client.get("/api/auth/csrf")

    assert response.status_code == 401
    assert "csrf_token" not in response.json()


@pytest.mark.anyio
@pytest.mark.parametrize("csrf_header", [None, "incorrect-token"])
async def test_logout_rejects_invalid_csrf_without_revoking_session(
    auth_db, csrf_header
):
    cookie, session_id, _ = _create_browser_session(auth_db)
    headers = {} if csrf_header is None else {"X-CSRF-Token": csrf_header}

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        cookies={"lm3alam_session": cookie},
    ) as client:
        response = await client.post("/api/auth/logout", headers=headers)

    assert response.status_code == 403
    with auth_db() as db:
        assert db.get(Session, session_id).revoked_at is None


@pytest.mark.anyio
@pytest.mark.parametrize("session_state", ["anonymous", "expired", "revoked"])
async def test_logout_without_live_session_returns_unauthorized(auth_db, session_state):
    cookies = {}
    headers = {}
    if session_state != "anonymous":
        cookie, session_id, csrf_token = _create_browser_session(auth_db)
        cookies["lm3alam_session"] = cookie
        headers["X-CSRF-Token"] = csrf_token
        with auth_db() as db:
            session = db.get(Session, session_id)
            if session_state == "expired":
                session.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
            else:
                session.revoked_at = datetime.now(timezone.utc)
            db.commit()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        cookies=cookies,
    ) as client:
        response = await client.post("/api/auth/logout", headers=headers)

    assert response.status_code == 401


@pytest.mark.anyio
async def test_logout_revokes_session_and_expires_cookie(auth_db):
    cookie, session_id, csrf_token = _create_browser_session(auth_db)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        cookies={"lm3alam_session": cookie},
    ) as client:
        response = await client.post(
            "/api/auth/logout",
            headers={"X-CSRF-Token": csrf_token},
        )

    assert response.status_code == 204
    cookie_header = response.headers["set-cookie"].lower()
    assert "lm3alam_session=" in cookie_header
    assert "max-age=0" in cookie_header
    assert "httponly" in cookie_header
    assert "secure" in cookie_header
    assert "samesite=lax" in cookie_header
    with auth_db() as db:
        assert db.get(Session, session_id).revoked_at is not None


def test_cleanup_removes_at_most_100_expired_or_revoked_sessions(auth_db):
    from app.auth.sessions import cleanup_sessions

    user_id = _create_user(auth_db)
    now = datetime.now(timezone.utc)
    active_session = Session(
        id=hashlib.sha256(str(uuid.uuid4()).encode()).hexdigest(),
        user_id=user_id,
        csrf_token="token",
        expires_at=now + timedelta(days=1),
    )
    with auth_db() as db:
        db.add_all(
            [
                Session(
                    id=hashlib.sha256(str(uuid.uuid4()).encode()).hexdigest(),
                    user_id=user_id,
                    csrf_token="token",
                    expires_at=now - timedelta(days=1),
                )
                for _ in range(60)
            ]
            + [
                Session(
                    id=hashlib.sha256(str(uuid.uuid4()).encode()).hexdigest(),
                    user_id=user_id,
                    csrf_token="token",
                    expires_at=now + timedelta(days=1),
                    revoked_at=now,
                )
                for _ in range(45)
            ]
            + [active_session]
        )
        db.commit()
        cleanup_sessions(db, now)
        db.commit()
        eligible_remaining = db.scalar(
            select(func.count()).select_from(Session).where(
                or_(
                    Session.revoked_at.is_not(None),
                    Session.expires_at <= now,
                )
            )
        )
        assert db.get(Session, active_session.id) is not None

    assert _count(auth_db, Session) == 6
    assert eligible_remaining == 5
