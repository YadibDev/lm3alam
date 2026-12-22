import os

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(autouse=True)
def no_real_llm(monkeypatch):
    """Tests never call Gemini: they must be free, fast and work offline."""
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)


@pytest.fixture(scope="session")
def client():
    # The chat does not use the database; this only lets app.database be imported.
    os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://test:test@localhost/test")
    # Imported here, not at the top: the user part must choose its test database first, because it empties it.
    from app.main import app

    return TestClient(app)


@pytest.fixture
def ask(client):
    def _ask(question, topic=None):
        response = client.post("/api/chat", json={"question": question, "topic": topic})
        assert response.status_code == 200, response.text
        return response.json()

    return _ask
