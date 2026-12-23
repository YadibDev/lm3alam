"""Bouch3ayb answers everybody, so one address cannot ask without end (each answer costs a call to Google)."""

import pytest

from app import limits
from app.bouch3ayb import router


@pytest.fixture(autouse=True)
def fresh_counters():
    limits.forget_all()
    yield
    limits.forget_all()


def ask(client, address):
    return client.post("/api/chat", json={"question": "bonjour"}, headers={"X-Real-IP": address})


def test_too_many_questions_from_one_address(client, monkeypatch):
    monkeypatch.setattr(router, "PER_MINUTE", 3)
    assert [ask(client, "1.1.1.1").status_code for _ in range(4)] == [200, 200, 200, 429]
    assert ask(client, "1.1.1.1").json() == {"error": "too_many"}
    assert ask(client, "2.2.2.2").status_code == 200
