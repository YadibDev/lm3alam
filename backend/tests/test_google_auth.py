import hashlib
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from app.auth.settings import AuthConfigurationError, GoogleAuthSettings
from app.database import Base, get_db
from app.models.session import Session as AuthSession
from app.models.user import User
from app.main import app, google_oauth


def _google_client_with_mock_discovery(monkeypatch):
    google = google_oauth.create_client("google")

    async def load_server_metadata():
        return {
            "authorization_endpoint": "https://accounts.google.com/o/oauth2/v2/auth",
            "issuer": "https://accounts.google.com",
            "token_endpoint": "https://oauth2.googleapis.com/token",
            "jwks_uri": "https://www.googleapis.com/oauth2/v3/certs",
        }

    monkeypatch.setattr(google, "load_server_metadata", load_server_metadata)
    return google


def test_missing_oauth_settings_raise_configuration_error():
    with pytest.raises(ValueError, match="GOOGLE_CLIENT_ID"):
        GoogleAuthSettings.from_env({})


@pytest.mark.anyio
async def test_login_sets_short_lived_secure_oauth_cookie(monkeypatch):
    _google_client_with_mock_discovery(monkeypatch)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as client:
        response = await client.get(
            "/api/auth/google/login",
            follow_redirects=False,
        )

    assert response.status_code == 302
    params = parse_qs(urlparse(response.headers["location"]).query)
    assert params["state"][0]
    assert params["nonce"][0]
    cookie = response.headers["set-cookie"].lower()
    assert "lm3alam_oauth=" in cookie
    assert "httponly" in cookie
    assert "secure" in cookie
    assert "samesite=lax" in cookie
    assert "max-age=600" in cookie


@pytest.mark.anyio
async def test_callback_rejects_mismatched_state_before_token_exchange(monkeypatch):
    google = _google_client_with_mock_discovery(monkeypatch)

    async def unexpected_token_exchange(*args, **kwargs):
        pytest.fail("state mismatch must be rejected before token exchange")

    monkeypatch.setattr(google, "authorize_access_token", unexpected_token_exchange)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as client:
        login = await client.get("/api/auth/google/login", follow_redirects=False)
        state = parse_qs(urlparse(login.headers["location"]).query)["state"][0]
        response = await client.get(
            "/api/auth/google/callback",
            params={"state": f"{state}-mismatch", "code": "unused"},
            follow_redirects=False,
        )

    assert response.status_code == 303
    assert response.headers["location"] == "/login?error=oauth"
    assert "lm3alam_oauth=null" in response.headers["set-cookie"]
    assert "expires=Thu, 01 Jan 1970" in response.headers["set-cookie"]


@pytest.mark.anyio
async def test_callback_rejects_mismatched_nonce(monkeypatch):
    google = _google_client_with_mock_discovery(monkeypatch)

    async def token_with_wrong_nonce(*args, **kwargs):
        return {"userinfo": {"sub": "google-user", "nonce": "wrong-nonce"}}

    monkeypatch.setattr(google, "authorize_access_token", token_with_wrong_nonce)

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
    ) as client:
        login = await client.get("/api/auth/google/login", follow_redirects=False)
        state = parse_qs(urlparse(login.headers["location"]).query)["state"][0]
        response = await client.get(
            "/api/auth/google/callback",
            params={"state": state, "code": "unused"},
            follow_redirects=False,
        )

    assert response.status_code == 303
    assert response.headers["location"] == "/login?error=identity"
    assert "lm3alam_oauth=null" in response.headers["set-cookie"]
    assert "expires=Thu, 01 Jan 1970" in response.headers["set-cookie"]


@pytest.mark.anyio
async def test_valid_callback_creates_google_user(monkeypatch, tmp_path):
    google = _google_client_with_mock_discovery(monkeypatch)
    engine = create_engine(f"sqlite+pysqlite:///{tmp_path / 'callback.db'}")
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False)

    def override_get_db():
        db = factory()
        try:
            yield db
        finally:
            db.close()

    nonce = None

    async def token_with_verified_claims(*args, **kwargs):
        return {
            "userinfo": {
                "sub": "google-user",
                "email": "Person@Example.com",
                "email_verified": True,
                "name": "Google Person",
                "picture": None,
                "nonce": nonce,
            }
        }

    monkeypatch.setattr(google, "authorize_access_token", token_with_verified_claims)
    app.dependency_overrides[get_db] = override_get_db
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="https://testserver",
        ) as client:
            login = await client.get("/api/auth/google/login", follow_redirects=False)
            login_params = parse_qs(urlparse(login.headers["location"]).query)
            nonce = login_params["nonce"][0]
            response = await client.get(
                "/api/auth/google/callback",
                params={"state": login_params["state"][0], "code": "unused"},
                follow_redirects=False,
            )

        assert response.status_code == 303
        assert response.headers["location"] == "/welcome"
        session_cookie = next(
            value
            for value in response.headers.get_list("set-cookie")
            if value.startswith("lm3alam_session=")
        )
        parsed_cookie = SimpleCookie()
        parsed_cookie.load(session_cookie)
        cookie_value = parsed_cookie["lm3alam_session"].value
        assert parsed_cookie["lm3alam_session"]["httponly"]
        assert parsed_cookie["lm3alam_session"]["secure"]
        assert parsed_cookie["lm3alam_session"]["samesite"].lower() == "lax"
        assert parsed_cookie["lm3alam_session"]["max-age"] == "604800"
        with factory() as db:
            user = db.scalar(select(User))
            assert user is not None
            assert user.email == "person@example.com"
            session = db.scalar(select(AuthSession))
            assert session is not None
            assert session.id == hashlib.sha256(cookie_value.encode()).hexdigest()
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()


@pytest.mark.parametrize(
    ("redirect_uri", "accepted"),
    [
        ("https://maalem.example/api/auth/google/callback", True),
        ("http://localhost:4200/api/auth/google/callback", True),
        ("http://maalem.example/api/auth/google/callback", False),
        ("http://localhost.evil.com/api/auth/google/callback", False),
    ],
)
def test_the_callback_uses_https_except_on_localhost(redirect_uri, accepted):
    environment = {
        "GOOGLE_CLIENT_ID": "id",
        "GOOGLE_CLIENT_SECRET": "secret",
        "GOOGLE_REDIRECT_URI": redirect_uri,
        "AUTH_SESSION_SECRET": "x" * 32,
    }
    if accepted:
        assert GoogleAuthSettings.from_env(environment).redirect_uri == redirect_uri
    else:
        with pytest.raises(AuthConfigurationError):
            GoogleAuthSettings.from_env(environment)
