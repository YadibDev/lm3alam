"""The test database, the app and its client for the user part's tests (loaded by conftest.py)."""

import os
import sys
import tempfile
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[2]
TEST_URL = os.environ["TEST_DATABASE_URL"]

# The app reads these when it is imported, so set them first.
os.environ["DATABASE_URL"] = TEST_URL
os.environ["APP_ENV"] = "dev"
os.environ["MAALEM_BACKGROUND_LOOP"] = "0"
os.environ["MEDIA_DIR"] = tempfile.mkdtemp(prefix="maalem-media-")
# tests/conftest.py (the chat tests) may have imported the app already, with another database:
# import it again with the settings above.
for module in [name for name in sys.modules if name == "app" or name.startswith("app.")]:
    del sys.modules[module]

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import make_url, text  # noqa: E402

from app.database import SessionLocal, engine  # noqa: E402

TABLES = "job_events, ratings, job_media, job_media_files, price_changes, offers, jobs, maalem_trades, maalems, users"


@pytest.fixture(scope="session", autouse=True)
def migrated_database():
    name = engine.url.database or ""  # the database the app really uses
    if "test" not in name or make_url(TEST_URL).database != name:
        pytest.exit(f"Refusing to empty database {name!r}: its name must contain 'test'.", returncode=2)
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
    config = Config(str(BACKEND / "alembic.ini"))
    config.attributes["url"] = TEST_URL
    config.attributes["configure_logger"] = False
    command.upgrade(config, "head")
    yield


@pytest.fixture(autouse=True)
def clean_tables(migrated_database):
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE"))
        conn.execute(text("UPDATE trades SET is_open = (id <> 'mechanic')"))
    yield


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def client():
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
