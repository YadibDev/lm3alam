import httpx
import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

from app.auth import password as password_module
from app.auth.password import MAX_PER_ACCOUNT, hash_password, password_matches
from app.auth.users import EmailConflictError, find_or_create_google_user
from app.database import Base, get_db
from app.main import app
from app.models.user import User

FATIMA = {"email": "Fatima@Example.com ", "password": "tajine-au-poulet"}
GOOGLE = {"sub": "g-1", "email": "fatima@example.com", "email_verified": True, "name": "Fatima"}


@pytest.fixture
def factory(tmp_path):
    engine = create_engine(
        f"sqlite+pysqlite:///{tmp_path / 'password.db'}", connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        with factory() as db:
            yield db

    app.dependency_overrides[get_db] = override_get_db
    password_module._tries.clear()
    yield factory
    app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def _browser(address="1.1.1.1"):
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="https://testserver", headers={"X-Real-IP": address}
    )


@pytest.mark.anyio
async def test_register_signs_in_and_the_profile_comes_next(factory):
    async with _browser() as browser:
        created = await browser.post("/api/auth/register", json=FATIMA)
        me = (await browser.get("/api/auth/me")).json()
    assert created.status_code == 201
    assert "password" not in created.text
    assert me["authenticated"] and me["user"]["email"] == "fatima@example.com"
    assert me["user"]["profile_complete"] is False
    cookie = created.headers["set-cookie"].lower()
    assert "httponly" in cookie and "secure" in cookie and "samesite=lax" in cookie
    with factory() as db:
        stored = db.scalar(select(User.password_hash))
    assert FATIMA["password"] not in stored


@pytest.mark.anyio
async def test_login_works_from_another_browser_whatever_the_case(factory):
    async with _browser() as browser:
        await browser.post("/api/auth/register", json=FATIMA)
    async with _browser() as other:
        answer = await other.post("/api/auth/login", json={**FATIMA, "email": "FATIMA@example.com"})
        assert answer.status_code == 200
        assert (await other.get("/api/auth/me")).json()["authenticated"]


@pytest.mark.anyio
async def test_a_wrong_password_and_an_unknown_email_get_the_same_answer(factory):
    async with _browser() as browser:
        await browser.post("/api/auth/register", json=FATIMA)
        browser.cookies.clear()
        wrong = await browser.post("/api/auth/login", json={**FATIMA, "password": "couscous-royal"})
        unknown = await browser.post("/api/auth/login", json={**FATIMA, "email": "omar@example.com"})
        me = (await browser.get("/api/auth/me")).json()
    assert (wrong.status_code, wrong.text) == (unknown.status_code, unknown.text)
    assert wrong.status_code == 401 and me == {"authenticated": False}


@pytest.mark.anyio
async def test_an_email_has_one_account(factory):
    async with _browser() as browser:
        await browser.post("/api/auth/register", json=FATIMA)
        again = await browser.post("/api/auth/register", json={**FATIMA, "password": "another-password"})
    assert again.status_code == 409
    with factory() as db:
        assert db.scalar(select(func.count()).select_from(User)) == 1


@pytest.mark.anyio
async def test_google_and_password_accounts_never_join(factory):
    async with _browser() as browser:
        await browser.post("/api/auth/register", json=FATIMA)
    with factory() as db, pytest.raises(EmailConflictError):
        find_or_create_google_user(db, GOOGLE)


@pytest.mark.anyio
async def test_a_google_account_has_no_password_to_guess(factory):
    with factory() as db:
        find_or_create_google_user(db, GOOGLE)
        db.commit()
    async with _browser() as browser:
        assert (await browser.post("/api/auth/login", json=FATIMA)).status_code == 401
        assert (await browser.post("/api/auth/login", json={**FATIMA, "password": ""})).status_code == 422
        assert (await browser.post("/api/auth/register", json=FATIMA)).status_code == 409


@pytest.mark.anyio
@pytest.mark.parametrize(
    "change", [{"password": "short"}, {"password": "x" * 129}, {"email": "fatima"}, {"email": "a b@c.d"}, {"email": None}]
)
async def test_bad_registrations_are_refused(factory, change):
    async with _browser() as browser:
        assert (await browser.post("/api/auth/register", json={**FATIMA, **change})).status_code == 422


@pytest.mark.anyio
async def test_guessing_is_stopped_but_the_owner_still_gets_in(factory):
    async with _browser() as owner:
        await owner.post("/api/auth/register", json=FATIMA)
    async with _browser("6.6.6.6") as thief:
        codes = [
            (await thief.post("/api/auth/login", json={**FATIMA, "password": f"guess-{n}"})).status_code
            for n in range(MAX_PER_ACCOUNT)
        ]
        stopped = await thief.post("/api/auth/login", json=FATIMA)  # even with the right one
    assert set(codes) == {401} and stopped.status_code == 429
    async with _browser() as owner:
        assert (await owner.post("/api/auth/login", json=FATIMA)).status_code == 200


def test_the_same_password_is_stored_differently_each_time():
    one, two = hash_password("tajine"), hash_password("tajine")
    assert one != two
    assert password_matches("tajine", one) and password_matches("tajine", two)
    assert not password_matches("Tajine", one)
