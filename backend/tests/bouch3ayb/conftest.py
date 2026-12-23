import pytest
from fastapi.testclient import TestClient

# At the top, so the chat tests and this client use the same copy of the app: the user part imports it again.
from app import limits  # isort: skip
from app.main import app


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
        limits.forget_all()  # these tests ask more than one person would
        response = client.post("/api/chat", json={"question": question, "topic": topic})
        assert response.status_code == 200, response.text
        return response.json()

    return _ask
