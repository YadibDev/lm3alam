import sys
from pathlib import Path
import os

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("GOOGLE_CLIENT_ID", "test-google-client-id")
os.environ.setdefault("GOOGLE_CLIENT_SECRET", "test-google-client-secret")
os.environ.setdefault(
    "GOOGLE_REDIRECT_URI",
    "https://localhost:8443/api/auth/google/callback",
)
os.environ.setdefault(
    "AUTH_SESSION_SECRET",
    "test-only-auth-secret-that-is-at-least-32-bytes",
)
os.environ.setdefault("AUTH_SESSION_DAYS", "7")


@pytest.fixture
def anyio_backend():
    return "asyncio"
