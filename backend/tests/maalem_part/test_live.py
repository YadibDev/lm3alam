"""Live updates, with a real server: the test client cannot read an endless answer."""

import json
import socket
import threading
import time

import httpx
import pytest
import uvicorn

from ..user_part.helpers import headers, make_maalem, make_user, send_job, sql

VISIT = {"kind": "visit", "amount": 50, "eta_minutes": 15}


@pytest.fixture
def server():
    from app.main import app

    with socket.socket() as free:
        free.bind(("127.0.0.1", 0))
        port = free.getsockname()[1]
    running = uvicorn.Server(uvicorn.Config(app, port=port, log_level="critical", timeout_graceful_shutdown=1))
    thread = threading.Thread(target=running.run)
    thread.start()
    while not running.started:
        time.sleep(0.02)
    yield f"http://127.0.0.1:{port}"
    running.should_exit = True
    thread.join(10)


@pytest.fixture
def client(server):
    """Not the usual test client: it would start a second listener in this process."""
    with httpx.Client(base_url=server) as real:
        yield real


class Page:
    """An open page: collects the messages it receives."""

    def __init__(self, server, user_id):
        self.messages, self.open = [], threading.Event()
        self._url, self._headers = f"{server}/api/v1/live", headers(user_id)
        threading.Thread(target=self._read, daemon=True).start()
        assert self.open.wait(5)

    def _read(self):
        try:
            with httpx.stream("GET", self._url, headers=self._headers, timeout=20) as answer:
                assert answer.headers["content-type"].startswith("text/event-stream")
                for line in answer.iter_lines():
                    self.open.set()
                    if line.startswith("data: "):
                        self.messages.append(json.loads(line[6:]))
        except httpx.HTTPError:
            pass  # the server stopped

    def wait(self, *expected):
        end = time.monotonic() + 5
        while time.monotonic() < end and len([m for m in self.messages if m["job"]]) < len(expected):
            time.sleep(0.02)
        assert [m for m in self.messages if m["job"]] == list(expected)
        self.messages.clear()


def test_the_pages_of_the_people_concerned_hear_it_at_once(server, client):
    fatima, omar, said = make_user("Fatima"), make_user("Omar"), make_maalem("Said")
    pages = {user: Page(server, user) for user in (fatima, omar, said)}
    second = Page(server, said)  # a phone and a computer

    job = send_job(client, fatima)["id"]
    pages[said].wait({"job": job, "news": True})
    second.wait({"job": job, "news": True})
    pages[fatima].wait({"job": job, "news": False})

    client.post(f"/api/v1/maalem/jobs/{job}/offers", json=VISIT, headers=headers(said))
    pages[fatima].wait({"job": job, "news": True})
    pages[said].wait({"job": job, "news": False})

    # refused, so nothing changed: nobody is told
    client.post(f"/api/v1/maalem/jobs/{job}/offers", json=VISIT, headers=headers(said))
    time.sleep(0.3)
    pages[fatima].wait()
    pages[omar].wait()


def test_only_a_signed_in_person_can_listen(client):
    assert client.get("/api/v1/live").status_code == 401


def test_it_listens_again_after_losing_the_database(server, client):
    fatima, said = make_user("Fatima"), make_maalem("Said")
    page = Page(server, said)
    time.sleep(0.3)
    page.messages.clear()
    sql("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query = 'LISTEN maalem_live'")
    end = time.monotonic() + 8
    while not page.messages and time.monotonic() < end:
        time.sleep(0.05)
    assert {"job": 0, "news": True} in page.messages  # ask everything again
    page.messages.clear()
    job = send_job(client, fatima)["id"]
    page.wait({"job": job, "news": True})
