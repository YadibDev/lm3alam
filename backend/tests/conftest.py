"""For all the tests: settings, only so the app can be imported.

These tests never reach this database or Google. The user part chooses its own database (user_part/fixtures.py).
"""

import os

import pytest

os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("GOOGLE_CLIENT_ID", "test-google-client-id")
os.environ.setdefault("GOOGLE_CLIENT_SECRET", "test-google-client-secret")
os.environ.setdefault("GOOGLE_REDIRECT_URI", "https://localhost:8443/api/auth/google/callback")
os.environ.setdefault("AUTH_SESSION_SECRET", "test-only-auth-secret-that-is-at-least-32-bytes")


@pytest.fixture
def anyio_backend():
    return "asyncio"
