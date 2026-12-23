"""Too much of something, and values the database cannot hold: a clear answer, never a 500."""

from datetime import timedelta

import pytest

from app import limits
from app.user_part import media
from app.user_part.settings import settings

from .helpers import headers, make_user, next_phone, now, send_job, sql, upload_photo

HUGE = 99_999_999_999


@pytest.fixture(autouse=True)
def fresh_counters():
    limits.forget_all()
    yield
    limits.forget_all()


def files() -> list[str]:
    return [path.name for path in settings.media_dir.glob("*") if path.is_file()]


@pytest.mark.parametrize(
    "method, path, body",
    [
        ("GET", f"/jobs/{HUGE}", None),
        ("GET", f"/jobs/{HUGE}/offers", None),
        ("GET", f"/media/{HUGE}", None),
        ("GET", f"/jobs/{10**30}", None),
        ("POST", f"/notifications/{HUGE}/read", None),
        ("POST", f"/offers/{HUGE}/accept", {"amount": 50}),
        ("POST", f"/offers/{HUGE}/refuse", None),
    ],
)
def test_an_id_too_large_does_not_exist(client, method, path, body):
    fatima = make_user("Fatima", next_phone())
    response = client.request(method, f"/api/v1{path}", json=body, headers=headers(fatima))
    assert (response.status_code, response.json()) == (404, {"error": "not_found"})


@pytest.mark.parametrize("path", [f"/notifications?before={HUGE}", f"/notifications?before={10**30}"])
def test_a_page_number_too_large_is_no_crash(client, path):
    response = client.get(f"/api/v1{path}", headers=headers(make_user("Fatima", next_phone())))
    assert response.status_code in (200, 422)


@pytest.mark.parametrize(
    "changes",
    [
        {"description": "a\x00b"},
        {"address_note": "a\x00b"},
        {"trade_id": "\x00"},
        {"media_ids": [HUGE]},
        {"media_ids": [10**30]},
        {"customer_price": 10**30},
    ],
)
def test_strange_values_in_a_job(client, changes):
    from .helpers import job_body

    fatima = make_user("Fatima", next_phone())
    response = client.post("/api/v1/jobs", json=job_body(**changes), headers=headers(fatima))
    assert response.status_code == 422, response.text


@pytest.mark.parametrize("text", ['"a\\u0000b"', '"a\\ud800b"'])
def test_strange_characters_in_a_text(client, text):
    fatima = make_user("Fatima", next_phone())
    login = {**headers(fatima), "Content-Type": "application/json"}
    profile = f'{{"full_name": {text}, "phone": "0612345678"}}'
    assert client.put("/api/auth/profile", content=profile, headers=login).status_code == 422
    account = '{"email": %s, "password": "long enough"}' % text.replace('b"', 'b@example.com"')
    assert client.post("/api/auth/register", content=account, headers=login).status_code == 422
    job = '{"trade_id":"plumber","problem_type_id":"leak","lat":30.41,"lng":-9.56,"description":%s}' % text
    assert client.post("/api/v1/jobs", content=job, headers=login).status_code == 422


def test_sending_and_cancelling_again_and_again_stops(client, monkeypatch):
    monkeypatch.setattr(settings, "jobs_per_hour", 2)
    fatima, omar = make_user("Fatima", next_phone()), make_user("Omar", next_phone())

    def cancel(job):
        client.post(f"/api/v1/jobs/{job}/cancel", json={}, headers=headers(fatima))

    first = send_job(client, fatima)["id"]
    cancel(first)
    again = client.post(f"/api/v1/jobs/{first}/again", headers=headers(fatima))
    assert again.status_code == 201
    cancel(again.json()["id"])

    from .helpers import job_body

    for path, body in (("/jobs", job_body()), (f"/jobs/{first}/again", None)):
        response = client.post(f"/api/v1{path}", json=body, headers=headers(fatima))
        assert (response.status_code, response.json()) == (429, {"error": "too_many_jobs"})
    send_job(client, omar)  # the others are not stopped

    sql("UPDATE job_events SET created_at = created_at - interval '61 minutes'")
    send_job(client, fatima)


def test_too_many_uploads_stop(client, monkeypatch):
    monkeypatch.setattr(settings, "uploads_per_hour", 2)
    fatima, omar = make_user("Fatima"), make_user("Omar")
    upload_photo(client, fatima)
    upload_photo(client, fatima)
    with pytest.raises(AssertionError, match="too_many_uploads"):
        upload_photo(client, fatima)
    upload_photo(client, omar)


def test_uploads_nobody_used_are_deleted_after_a_day(client, db):
    fatima = make_user("Fatima", next_phone())
    before = set(files())
    old, fresh, used = (upload_photo(client, fatima) for _ in range(3))
    job = send_job(client, fatima, media_ids=[used])["id"]
    client.post(f"/api/v1/jobs/{job}/cancel", json={}, headers=headers(fatima))
    client.post(f"/api/v1/jobs/{job}/again", headers=headers(fatima))  # a second row with the same file
    sql("UPDATE job_media SET created_at = :t WHERE id <> :fresh", t=now() - timedelta(hours=25), fresh=fresh)

    assert media.delete_unused(db) == 1
    left = {row["id"] for row in sql("SELECT id FROM job_media WHERE job_id IS NULL")}
    assert left == {fresh} and old not in left
    assert len(set(files()) - before) == 2  # the fresh one, and the one of the two jobs
    assert client.get(f"/api/v1/media/{used}", headers=headers(fatima)).status_code == 200

    def keys(table: str) -> set[str]:
        return {row["storage_key"] for row in sql(f"SELECT storage_key FROM {table}")}

    assert keys("job_media_files") == keys("job_media")  # the bytes of the old one are gone too


def test_the_past_jobs_do_not_ask_the_database_for_each_job(client):
    from sqlalchemy import event

    from app.database import engine

    fatima = make_user("Fatima", next_phone())
    login = headers(fatima)

    def questions() -> int:
        asked = []
        count = lambda *_: asked.append(1)  # noqa: E731
        event.listen(engine, "before_cursor_execute", count)
        try:
            assert client.get("/api/v1/jobs?state=past", headers=login).status_code == 200
        finally:
            event.remove(engine, "before_cursor_execute", count)
        return len(asked)

    def past_jobs(n):
        sql(
            "INSERT INTO jobs (customer_id, trade_id, problem_type_id, area_name, point, status, expires_at)"
            " SELECT :c, 'plumber', 'leak', 'Agadir', '(-9.56,30.41)', 'cancelled', now()"
            " FROM generate_series(1, :n)",
            c=fatima,
            n=n,
        )

    past_jobs(2)
    few = questions()
    past_jobs(30)
    assert questions() == few
