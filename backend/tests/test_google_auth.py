from urllib.parse import parse_qs, urlparse

import httpx
import pytest

from app.auth.settings import GoogleAuthSettings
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
