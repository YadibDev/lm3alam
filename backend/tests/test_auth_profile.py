from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from starlette.responses import Response

from app.auth.next_page import safe_next
from app.auth.sessions import SESSION_COOKIE_NAME, create_session
from app.auth.users import find_or_create_google_user
from app.database import Base, get_db
from app.main import app, google_oauth
from app.models.user import User

CLAIMS = {
    "sub": "google-user-1",
    "email": "person@example.com",
    "email_verified": True,
    "name": "Google Person",
    "picture": None,
}
PROFILE = {"full_name": "Fatima Zahra", "phone": "06 12 34 56 78", "language": "ar"}


@pytest.fixture
def profile_db(tmp_path):
    engine = create_engine(
        f"sqlite+pysqlite:///{tmp_path / 'profile.db'}",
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


@pytest.fixture
def signed_in(profile_db):
    response = Response()
    with profile_db() as db:
        user = find_or_create_google_user(db, CLAIMS)
        session = create_session(db, user, response)
        db.commit()
        csrf = session.csrf_token
    cookie = response.headers["set-cookie"].split(";")[0].split("=", 1)[1]
    return {
        "cookies": {SESSION_COOKIE_NAME: cookie},
        "headers": {"X-CSRF-Token": csrf},
    }


def _client(**options):
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="https://testserver",
        **options,
    )


def _saved_user(factory):
    with factory() as db:
        return db.scalar(select(User))


@pytest.mark.anyio
async def test_new_google_user_has_an_incomplete_profile(signed_in):
    async with _client(**signed_in) as client:
        user = (await client.get("/api/auth/me")).json()["user"]

    assert user["profile_complete"] is False
    assert user["full_name"] == "Google Person"
    assert user["phone"] is None
    assert user["language"] == "fr"


@pytest.mark.anyio
async def test_saving_the_profile_completes_it(profile_db, signed_in):
    async with _client(**signed_in) as client:
        saved = await client.put("/api/auth/profile", json=PROFILE)
        me = await client.get("/api/auth/me")

    assert saved.status_code == 200
    assert saved.json() == me.json()["user"]
    assert saved.json()["profile_complete"] is True
    user = _saved_user(profile_db)
    assert (user.full_name, user.phone, user.language) == (
        "Fatima Zahra",
        "+212612345678",
        "ar",
    )


@pytest.mark.anyio
async def test_next_google_login_keeps_the_saved_profile(profile_db, signed_in):
    async with _client(**signed_in) as client:
        await client.put("/api/auth/profile", json=PROFILE)
    with profile_db() as db:
        find_or_create_google_user(db, {**CLAIMS, "name": "New Google Name"})
        db.commit()

    user = _saved_user(profile_db)
    assert user.full_name == "Fatima Zahra"
    assert user.profile_complete is True


@pytest.mark.anyio
@pytest.mark.parametrize(
    "phone",
    ["612345678", "0612345678", "+212 6 12 34 56 78", "00212612345678", "+2120612345678"],
)
async def test_phone_is_stored_in_one_format(profile_db, signed_in, phone):
    async with _client(**signed_in) as client:
        response = await client.put("/api/auth/profile", json={**PROFILE, "phone": phone})

    assert response.status_code == 200
    assert _saved_user(profile_db).phone == "+212612345678"


@pytest.mark.anyio
@pytest.mark.parametrize(
    "change",
    [
        {"full_name": "   "},
        {"full_name": "x" * 121},
        {"phone": ""},
        {"phone": "061234567"},
        {"phone": "+33612345678"},
        {"phone": "٠٦١٢٣٤٥٦٧٨"},
        {"language": "en"},
    ],
)
async def test_invalid_profile_is_rejected_and_not_saved(profile_db, signed_in, change):
    async with _client(**signed_in) as client:
        response = await client.put("/api/auth/profile", json={**PROFILE, **change})

    assert response.status_code == 422
    assert _saved_user(profile_db).profile_complete is False


@pytest.mark.anyio
async def test_profile_needs_a_session_and_a_csrf_token(profile_db, signed_in):
    async with _client() as anonymous:
        no_session = await anonymous.put("/api/auth/profile", json=PROFILE)
    async with _client(cookies=signed_in["cookies"]) as client:
        no_csrf = await client.put("/api/auth/profile", json=PROFILE)

    assert no_session.status_code == 401
    assert no_csrf.status_code == 403
    assert _saved_user(profile_db).profile_complete is False


@pytest.mark.parametrize(
    ("asked", "given"),
    [
        ("/new/plumber?step=2&send=1", "/new/plumber?step=2&send=1"),
        (None, "/"),
        ("", "/"),
        ("https://evil.com", "/"),
        ("//evil.com", "/"),
        ("/\\evil.com", "/"),
        ("/\t/evil.com", "/"),
    ],
)
def test_next_is_always_a_page_of_this_website(asked, given):
    assert safe_next(asked) == given


@pytest.mark.anyio
async def test_google_login_leads_back_to_the_page_the_user_wanted(profile_db, monkeypatch):
    google = google_oauth.create_client("google")
    nonce = None

    async def metadata():
        return {"authorization_endpoint": "https://accounts.google.com/auth"}

    async def token(_request):
        return {"userinfo": {**CLAIMS, "nonce": nonce}}

    monkeypatch.setattr(google, "load_server_metadata", metadata)
    monkeypatch.setattr(google, "authorize_access_token", token)
    wanted = "/new/plumber?step=2&send=1"

    async def sign_in(client, state=None):
        nonlocal nonce
        login = await client.get("/api/auth/google/login", params={"next": wanted})
        query = parse_qs(urlparse(login.headers["location"]).query)
        nonce = query["nonce"][0]
        callback = await client.get(
            "/api/auth/google/callback", params={"state": state or query["state"][0], "code": "x"}
        )
        page = urlparse(callback.headers["location"])
        return page.path, parse_qs(page.query), callback.headers["location"]

    async with _client() as client:
        assert (await sign_in(client, state="wrong"))[:2] == (
            "/login",
            {"error": ["oauth"], "next": [wanted]},
        )
        assert (await sign_in(client))[:2] == ("/welcome", {"next": [wanted]})
        csrf = (await client.get("/api/auth/csrf")).json()["csrf_token"]
        await client.put("/api/auth/profile", json=PROFILE, headers={"X-CSRF-Token": csrf})
        assert (await sign_in(client))[2] == wanted
