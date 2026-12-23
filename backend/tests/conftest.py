import os

import pytest
from fastapi.testclient import TestClient

# Only so the app can be imported: these tests never reach this database or Google.
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("GOOGLE_CLIENT_ID", "test-google-client-id")
os.environ.setdefault("GOOGLE_CLIENT_SECRET", "test-google-client-secret")
os.environ.setdefault("GOOGLE_REDIRECT_URI", "https://localhost:8443/api/auth/google/callback")
os.environ.setdefault("AUTH_SESSION_SECRET", "test-only-auth-secret-that-is-at-least-32-bytes")

from app.main import app  # noqa: E402


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture(autouse=True)
def no_real_llm(monkeypatch):
    """Tests never call Gemini: they must be free, fast and work offline."""
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)


@pytest.fixture(scope="session")
def client():
    return TestClient(app)


@pytest.fixture
def ask(client):
    def _ask(question, topic=None):
        response = client.post("/api/chat", json={"question": question, "topic": topic})
        assert response.status_code == 200, response.text
        return response.json()

    return _ask
