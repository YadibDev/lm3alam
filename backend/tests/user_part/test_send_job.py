"""Sending a job: rules 1, 5, 6, 7, 8 and 18, and cancelling an open job."""

from datetime import datetime, timedelta

from app.database import SessionLocal
from app.user_part.geo import LatLng
from app.user_part.jobs import expire_due_jobs

from .helpers import (
    HOME,
    events,
    headers,
    job_body,
    job_row,
    make_maalem,
    make_offer,
    make_user,
    now,
    offer_status,
    send_job,
    sql,
)


def test_send_a_job(client):
    customer = make_user()
    told = [make_maalem(f"M{i}") for i in range(3)]
    job = send_job(client, customer)

    assert job["status"] == "open"
    assert job["customer_price"] == 150
    assert job["maalems_told"] == 3
    assert job["trade"] == {"id": "plumber", "name": "Plombier", "name_ar": "سبّاك"}
    assert job["problem"] == {"id": "leak", "name": "Fuite d’eau", "name_ar": "تسرّب الماء"}
    assert job["address_note"] == "Rue 12, 2e étage"
    assert job["maalem"] is None
    expires = datetime.fromisoformat(job["expires_at"])
    assert timedelta(minutes=29) < expires - now() <= timedelta(minutes=30)
    sent = sql("SELECT data FROM job_events WHERE job_id = :j AND kind = 'sent'", j=job["id"])[0]["data"]
    assert sorted(sent["maalem_ids"]) == sorted(told)


def test_after_a_reload_the_same_job_comes_back(client):
    customer = make_user()
    job = send_job(client, customer, customer_price=170)
    again = client.get(f"/api/v1/jobs/{job['id']}", headers=headers(customer)).json()
    assert again["customer_price"] == 170
    assert again["expires_at"] == job["expires_at"]
    active = client.get("/api/v1/jobs?state=active", headers=headers(customer)).json()
    assert [j["id"] for j in active] == [job["id"]]


def test_job_without_price_is_allowed(client):
    customer = make_user()
    job = send_job(client, customer, customer_price=None)
    assert job["customer_price"] is None


def test_rule_5_one_open_job_per_user(client):
    customer = make_user()
    first = send_job(client, customer)
    response = client.post("/api/v1/jobs", json=job_body(), headers=headers(customer))
    assert response.status_code == 409
    assert response.json() == {"error": "job_already_open"}
    # Once the first one has expired, a new job is allowed.
    sql("UPDATE jobs SET expires_at = now() - interval '1 second' WHERE id = :id", id=first["id"])
    send_job(client, customer)
    assert job_row(first["id"])["status"] == "expired"


def test_rule_5_open_job_expires_on_request_and_by_the_minute_task(client):
    customer = make_user()
    maalem = make_maalem()
    job = send_job(client, customer)
    offer = make_offer(job["id"], maalem)
    sql("UPDATE jobs SET expires_at = now() - interval '1 second' WHERE id = :id", id=job["id"])

    seen = client.get(f"/api/v1/jobs/{job['id']}", headers=headers(customer)).json()
    assert seen["status"] == "expired"
    assert offer_status(offer) == "not_chosen"
    assert events(job["id"]).count("expired") == 1

    other = send_job(client, make_user("Omar"))
    sql("UPDATE jobs SET expires_at = now() - interval '1 second' WHERE id = :id", id=other["id"])
    with SessionLocal() as db:
        assert expire_due_jobs(db) == [other["id"]]
        assert expire_due_jobs(db) == []  # running twice changes nothing
    assert job_row(other["id"])["status"] == "expired"


def test_rule_6_price_must_be_empty_or_between_20_and_1000(client):
    customer = make_user()
    for bad in (19, 0, -5, 1001):
        response = client.post("/api/v1/jobs", json=job_body(customer_price=bad), headers=headers(customer))
        assert response.status_code == 422, bad
        assert response.json() == {"error": "bad_price"}
    assert send_job(client, customer, customer_price=20)["customer_price"] == 20


def test_rule_6_place_must_be_in_morocco(client):
    customer = make_user()
    abroad = {"Las Palmas": (28.10, -15.42), "Tindouf": (27.67, -8.15), "Tarifa": (36.01, -5.60), "Paris": (48.86, 2.35)}
    for name, (lat, lng) in abroad.items():
        response = client.post("/api/v1/jobs", json=job_body(lat=lat, lng=lng), headers=headers(customer))
        assert response.status_code == 409, name
        assert response.json() == {"error": "outside_area"}

    # Anywhere in Morocco, the Sahara too; the place gets the name of the nearest town
    towns = {
        "Casablanca": (33.589, -7.62),
        "Marrakech": (31.63, -8.0),
        "Oujda": (34.68, -1.9),
        "Tanger": (35.77, -5.8),
        "Laâyoune": (27.15, -13.2),
        "Dakhla": (23.71, -15.93),
    }
    for town, (lat, lng) in towns.items():
        job = send_job(client, make_user(), lat=lat, lng=lng)
        assert job["area_name"] == town


def test_rule_7_far_maalems_do_not_get_the_job(client):
    make_maalem("Said")  # in Agadir
    make_maalem("Omar", at=LatLng(33.575, -7.59))  # in Casablanca
    job = send_job(client, make_user(), lat=33.58, lng=-7.6)
    assert (job["area_name"], job["maalems_told"]) == ("Casablanca", 1)


def test_closed_trade_and_wrong_problem_are_refused(client):
    customer = make_user()
    response = client.post(
        "/api/v1/jobs", json=job_body(trade_id="mechanic", problem_type_id="battery"), headers=headers(customer)
    )
    assert (response.status_code, response.json()) == (409, {"error": "trade_closed"})
    response = client.post("/api/v1/jobs", json=job_body(problem_type_id="lamp"), headers=headers(customer))
    assert (response.status_code, response.json()) == (422, {"error": "bad_problem"})


def test_other_problem_needs_a_description(client):
    customer = make_user()
    body = job_body(problem_type_id="plumber_other", description="   ")
    response = client.post("/api/v1/jobs", json=body, headers=headers(customer))
    assert (response.status_code, response.json()) == (422, {"error": "description_needed"})
    too_long = job_body(problem_type_id="plumber_other", description="x" * 301)
    assert client.post("/api/v1/jobs", json=too_long, headers=headers(customer)).status_code == 422
    ok = send_job(client, customer, problem_type_id="plumber_other", description="Le lavabo bouge.")
    assert ok["description"] == "Le lavabo bouge."


def test_rule_7_job_goes_to_the_20_nearest_available_maalems(client):
    customer = make_user()
    near = [make_maalem(f"Near{i}", at=LatLng(HOME.lat + i * 0.001, HOME.lng)) for i in range(22)]
    far = make_maalem("Far", at=LatLng(30.52, HOME.lng))  # more than 10 km
    wrong_trade = make_maalem("Karim", trade="electrician")
    off = make_maalem("Off", switched_on=False)
    pending = make_maalem("Pending", status="pending")

    job = send_job(client, customer)
    told = sql("SELECT data FROM job_events WHERE job_id = :j AND kind = 'sent'", j=job["id"])[0]["data"]["maalem_ids"]
    assert job["maalems_told"] == 20
    assert told == near[:20]  # the nearest first
    assert not {far, wrong_trade, off, pending} & set(told)


def test_rule_7_busy_maalem_does_not_get_the_job(client):
    busy = make_maalem("Busy")
    free = make_maalem("Free")
    other = send_job(client, make_user("Omar"))
    sql("UPDATE jobs SET status = 'working', maalem_id = :m, agreed_price = 100 WHERE id = :j", m=busy, j=other["id"])
    job = send_job(client, make_user("Fatima"))
    told = sql("SELECT data FROM job_events WHERE job_id = :j AND kind = 'sent'", j=job["id"])[0]["data"]["maalem_ids"]
    assert told == [free]


def test_no_maalem_available_keeps_the_job_open(client):
    job = send_job(client, make_user())
    assert job["maalems_told"] == 0
    assert job["status"] == "open"


def test_rule_1_somebody_elses_job_is_404(client):
    owner = make_user("Fatima")
    stranger = make_user("Omar")
    job = send_job(client, owner)
    for method, path, body in [
        ("get", f"/api/v1/jobs/{job['id']}", None),
        ("get", f"/api/v1/jobs/{job['id']}/offers", None),
        ("patch", f"/api/v1/jobs/{job['id']}", {"customer_price": 200}),
        ("post", f"/api/v1/jobs/{job['id']}/cancel", {"reason": ""}),
        ("post", f"/api/v1/jobs/{job['id']}/again", None),
        ("post", f"/api/v1/jobs/{job['id']}/confirm", {"amount_paid": 100}),
        ("post", f"/api/v1/jobs/{job['id']}/rating", {"stars": 5}),
    ]:
        response = client.request(method.upper(), path, json=body, headers=headers(stranger))
        assert response.status_code == 404, path
        assert response.json() == {"error": "not_found"}
    assert client.get("/api/v1/jobs/99999", headers=headers(owner)).status_code == 404
    assert client.get("/api/v1/jobs", headers=headers(stranger)).json() == []


def test_rule_8_price_can_change_three_times(client):
    customer = make_user()
    job = send_job(client, customer)
    path = f"/api/v1/jobs/{job['id']}"
    for price, left in ((160, 2), (170, 1), (None, 0)):
        response = client.patch(path, json={"customer_price": price}, headers=headers(customer))
        assert response.status_code == 200
        assert (response.json()["customer_price"], response.json()["price_changes_left"]) == (price, left)
    response = client.patch(path, json={"customer_price": 180}, headers=headers(customer))
    assert (response.status_code, response.json()) == (409, {"error": "price_limit"})
    # The same price again is not a change (rule 18).
    assert client.patch(path, json={"customer_price": None}, headers=headers(customer)).status_code == 200
    assert events(job["id"]).count("price_changed") == 3


def test_rule_8_changed_price_is_checked_and_needs_an_open_job(client):
    customer = make_user()
    job = send_job(client, customer)
    path = f"/api/v1/jobs/{job['id']}"
    assert client.patch(path, json={"customer_price": 5}, headers=headers(customer)).json() == {"error": "bad_price"}
    client.post(f"{path}/cancel", json={}, headers=headers(customer))
    response = client.patch(path, json={"customer_price": 200}, headers=headers(customer))
    assert (response.status_code, response.json()) == (409, {"error": "job_gone"})


def test_rule_18_same_send_twice_gives_the_same_job(client):
    customer = make_user()
    key = {"Idempotency-Key": "press-1", **headers(customer)}
    first = client.post("/api/v1/jobs", json=job_body(), headers=key)
    second = client.post("/api/v1/jobs", json=job_body(), headers=key)
    assert first.status_code == second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert sql("SELECT count(*) AS n FROM jobs")[0]["n"] == 1


def test_cancel_an_open_job_freely(client):
    customer = make_user()
    maalem = make_maalem()
    job = send_job(client, customer)
    offer = make_offer(job["id"], maalem)
    response = client.post(f"/api/v1/jobs/{job['id']}/cancel", json={}, headers=headers(customer))
    assert response.status_code == 200
    assert response.json()["status"] == "cancelled"
    assert offer_status(offer) == "not_chosen"
    # Pressing again gives the same answer and changes nothing (rule 18).
    again = client.post(f"/api/v1/jobs/{job['id']}/cancel", json={}, headers=headers(customer))
    assert again.status_code == 200 and again.json()["status"] == "cancelled"
    assert events(job["id"]).count("cancelled") == 1


def test_send_again_an_expired_job_with_the_same_photos_and_price(client):
    customer = make_user()
    make_maalem()
    upload = client.post(
        "/api/v1/uploads",
        files={"file": ("p.jpg", _tiny_jpeg(), "image/jpeg")},
        data={"kind": "photo"},
        headers=headers(customer),
    ).json()
    job = send_job(client, customer, customer_price=130, media_ids=[upload["id"]])
    sql("UPDATE jobs SET expires_at = now() - interval '1 second' WHERE id = :id", id=job["id"])

    response = client.post(f"/api/v1/jobs/{job['id']}/again", headers=headers(customer))
    assert response.status_code == 201
    new = response.json()
    assert new["id"] != job["id"]
    assert (new["status"], new["customer_price"], new["maalems_told"]) == ("open", 130, 1)
    assert [m["kind"] for m in new["media"]] == ["photo"]
    photo = client.get(new["media"][0]["url"], headers=headers(customer))
    assert photo.status_code == 200 and photo.content[:2] == b"\xff\xd8"
    # The same press twice gives the same new job.
    twice = client.post(f"/api/v1/jobs/{job['id']}/again", headers=headers(customer))
    assert twice.status_code == 201 and twice.json()["id"] == new["id"]


def test_send_again_needs_an_expired_or_cancelled_job(client):
    customer = make_user()
    job = send_job(client, customer)
    response = client.post(f"/api/v1/jobs/{job['id']}/again", headers=headers(customer))
    assert (response.status_code, response.json()) == (409, {"error": "job_gone"})


def _tiny_jpeg() -> bytes:
    import io

    from PIL import Image

    out = io.BytesIO()
    Image.new("RGB", (20, 10), (200, 30, 30)).save(out, format="JPEG")
    return out.getvalue()
