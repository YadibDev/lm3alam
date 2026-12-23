import hashlib
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from authlib.integrations.base_client import OAuthError
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app, google_oauth
from app.models.session import Session
from app.models.user import User


@pytest.fixture
def auth_db(tmp_path):
    engine = create_engine(
        f"sqlite+pysqlite:///{tmp_path / 'auth-integration.db'}",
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


def _configure_google(monkeypatch, responses, used_codes):
    google = google_oauth.create_client("google")

    async def load_server_metadata():
        return {
            "authorization_endpoint": "https://accounts.google.com/o/oauth2/v2/auth",
            "issuer": "https://accounts.google.com",
            "token_endpoint": "https://oauth2.googleapis.com/token",
            "jwks_uri": "https://www.googleapis.com/oauth2/v3/certs",
        }

    async def authorize_access_token(request):
        code = request.query_params.get("code")
        if code in used_codes:
            raise OAuthError(description="Authorization code has already been used")
        used_codes.add(code)
        return {"userinfo": responses[code]}

    monkeypatch.setattr(google, "load_server_metadata", load_server_metadata)
    monkeypatch.setattr(google, "authorize_access_token", authorize_access_token)


async def _start_login(client):
    response = await client.get("/api/auth/google/login", follow_redirects=False)
    params = parse_qs(urlparse(response.headers["location"]).query)
    assert params["prompt"] == ["select_account"]  # Google always asks which account
    return params["state"][0], params["nonce"][0]


def _claims(**overrides):
    values = {
        "sub": "google-user-1",
        "email": "Person@Example.com",
        "email_verified": True,
        "name": "Google Person",
        "picture": "https://example.com/avatar.png",
    }
    return {**values, **overrides}


def _row_counts(factory):
    with factory() as db:
        users = db.scalar(select(func.count()).select_from(User))
        sessions = db.scalar(select(func.count()).select_from(Session))
    return users, sessions


@pytest.mark.anyio
async def test_callback_creates_account_and_replayed_code_creates_no_session(
    auth_db, monkeypatch
):
    responses = {}
    used_codes = set()
    _configure_google(monkeypatch, responses, used_codes)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as client:
        first_state, first_nonce = await _start_login(client)
        responses["single-use-code"] = {
            **_claims(),
            "nonce": first_nonce,
        }
        successful_callback = await client.get(
            "/api/auth/google/callback",
            params={"state": first_state, "code": "single-use-code"},
            follow_redirects=False,
        )
        assert successful_callback.status_code == 303
        assert successful_callback.headers["location"] == "/welcome"
        assert _row_counts(auth_db) == (1, 1)

        second_state, second_nonce = await _start_login(client)
        responses["single-use-code"] = {
            **_claims(),
            "nonce": second_nonce,
        }
        replayed_callback = await client.get(
            "/api/auth/google/callback",
            params={"state": second_state, "code": "single-use-code"},
            follow_redirects=False,
        )

    assert replayed_callback.status_code == 303
    assert replayed_callback.headers["location"] == "/login?error=oauth"
    assert _row_counts(auth_db) == (1, 1)


@pytest.mark.anyio
async def test_callback_rejects_state_cookie_query_mismatch(auth_db, monkeypatch):
    responses = {}
    used_codes = set()
    _configure_google(monkeypatch, responses, used_codes)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as client:
        state, _ = await _start_login(client)
        response = await client.get(
            "/api/auth/google/callback",
            params={"state": f"{state}-mismatch", "code": "unused-code"},
            follow_redirects=False,
        )

    assert response.status_code == 303
    assert response.headers["location"] == "/login?error=oauth"
    assert used_codes == set()
    assert _row_counts(auth_db) == (0, 0)


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("email_verified", "nonce_matches"),
    [(False, True), (True, False)],
)
async def test_callback_rejects_unverified_email_or_nonce(
    auth_db, monkeypatch, email_verified, nonce_matches
):
    responses = {}
    used_codes = set()
    _configure_google(monkeypatch, responses, used_codes)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as client:
        state, nonce = await _start_login(client)
        responses["invalid-identity-code"] = {
            **_claims(email_verified=email_verified),
            "nonce": nonce if nonce_matches else "wrong-nonce",
        }
        response = await client.get(
            "/api/auth/google/callback",
            params={"state": state, "code": "invalid-identity-code"},
            follow_redirects=False,
        )

    assert response.status_code == 303
    assert response.headers["location"] == "/login?error=identity"
    assert _row_counts(auth_db) == (0, 0)


@pytest.mark.anyio
async def test_callback_email_conflict_rejects_without_creating_user_or_session(
    auth_db, monkeypatch
):
    with auth_db() as db:
        db.add(
            User(
                google_subject="existing-google-user",
                email="person@example.com",
                full_name="Existing User",
                photo_key=None,
            )
        )
        db.commit()

    responses = {}
    used_codes = set()
    _configure_google(monkeypatch, responses, used_codes)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as client:
        state, nonce = await _start_login(client)
        responses["conflicting-email-code"] = {
            **_claims(sub="different-google-user"),
            "nonce": nonce,
        }
        response = await client.get(
            "/api/auth/google/callback",
            params={"state": state, "code": "conflicting-email-code"},
            follow_redirects=False,
        )

    assert response.status_code == 303
    assert response.headers["location"] == "/login?error=email_conflict"
    assert _row_counts(auth_db) == (1, 0)
    with auth_db() as db:
        existing_user = db.scalar(select(User))
        assert existing_user.google_subject == "existing-google-user"
        assert existing_user.full_name == "Existing User"


@pytest.mark.anyio
@pytest.mark.parametrize("session_state", ["expired", "revoked"])
async def test_expired_or_revoked_session_is_anonymous_on_auth_endpoints(
    auth_db, session_state
):
    now = datetime.now(timezone.utc)
    raw_cookie = "test-session-cookie"
    with auth_db() as db:
        user = User(
            google_subject="endpoint-google-user",
            email="endpoint@example.com",
            full_name="Endpoint User",
            photo_key=None,
        )
        db.add(user)
        db.flush()
        db.add(
            Session(
                id=hashlib.sha256(raw_cookie.encode()).hexdigest(),
                user_id=user.id,
                csrf_token="csrf-token",
                expires_at=(
                    now - timedelta(seconds=1)
                    if session_state == "expired"
                    else now + timedelta(days=1)
                ),
                revoked_at=now if session_state == "revoked" else None,
            )
        )
        db.commit()

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        cookies={"lm3alam_session": raw_cookie},
    ) as client:
        current_user = await client.get("/api/auth/me")
        csrf = await client.get("/api/auth/csrf")
        logout = await client.post(
            "/api/auth/logout",
            headers={"X-CSRF-Token": "csrf-token"},
        )

    assert current_user.status_code == 200
    assert current_user.json() == {"authenticated": False}
    assert csrf.status_code == 401
    assert "csrf_token" not in csrf.json()
    assert logout.status_code == 401
