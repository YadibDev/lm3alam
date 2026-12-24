"""Jobs near a maalem, offers, answers of the customer, notifications."""

import threading

import pytest
from sqlalchemy.exc import IntegrityError

from ..user_part.helpers import (
    HOME,
    accept,
    headers,
    make_maalem,
    make_user,
    next_phone,
    offer_status,
    one,
    send_job,
    set_status,
    sql,
    upload_photo,
)

VISIT = {"kind": "visit", "amount": 50, "eta_minutes": 15}
FIXED = {"kind": "fixed", "amount": 150, "eta_minutes": 10, "parts_included": True}
FAR = type(HOME)(33.5731, -7.5898)  # Casablanca


@pytest.fixture
def people():
    return make_user("Fatima Zahra", next_phone()), make_maalem("Said")


def call(client, method, path, user, body=None):
    return client.request(method, f"/api/v1{path}", json=body, headers=headers(user))


def nearby(client, maalem):
    response = call(client, "GET", "/maalem/jobs", maalem)
    assert response.status_code == 200, response.text
    return response.json()


def apply(client, maalem, job_id, body=VISIT):
    return call(client, "POST", f"/maalem/jobs/{job_id}/offers", maalem, body)


def applied(client, maalem, job_id, body=VISIT) -> int:
    response = apply(client, maalem, job_id, body)
    assert response.status_code == 201, response.text
    return response.json()["id"]


def refuse(client, customer, offer_id):
    return call(client, "POST", f"/offers/{offer_id}/refuse", customer)


def mine(client, maalem, query=""):
    return call(client, "GET", f"/maalem/offers{query}", maalem).json()


def news(client, user):
    return [n["kind"] for n in call(client, "GET", "/notifications", user).json()["notifications"]]


def error(response, code, status=409):
    assert (response.status_code, response.json()) == (status, {"error": code})


# ---------------------------------------------------------------- jobs near the maalem


def test_a_nearby_job_shows_what_the_maalem_needs_and_nothing_private(client, people):
    fatima, said = people
    photo = upload_photo(client, fatima)
    sent = send_job(client, fatima, media_ids=[photo], description="Sous l'évier")
    [job] = nearby(client, said)
    assert job["id"] == sent["id"]
    assert job["problem"]["name"] == "Fuite d’eau"
    assert (job["customer_price"], job["distance_km"], job["photos"], job["voices"]) == (150, 0.0, 1, 0)
    assert job["description"] == "Sous l'évier" and job["my_offer"] is None

    detail = call(client, "GET", f"/maalem/jobs/{job['id']}", said)
    assert detail.json()["contact"] is None
    assert "Rue 12" not in detail.text and "Fatima" not in detail.text and "lat" not in detail.text
    url = detail.json()["media"][0]["url"]
    assert client.get(url, headers=headers(said)).headers["content-type"] == "image/jpeg"


def test_only_jobs_the_maalem_can_answer_are_shown(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    assert nearby(client, make_maalem("Karim", trade="electrician")) == []
    assert nearby(client, make_maalem("Ali", at=FAR)) == []
    assert nearby(client, make_maalem("Omar", switched_on=False)) == []
    assert len(nearby(client, said)) == 1
    sql("UPDATE jobs SET expires_at = now() WHERE id = :j", j=job["id"])
    assert nearby(client, said) == []


def test_a_job_that_is_not_for_the_maalem_does_not_exist(client, people):
    fatima, _said = people
    job = send_job(client, fatima, media_ids=[upload_photo(client, fatima)])
    karim = make_maalem("Karim", trade="electrician")
    error(call(client, "GET", f"/maalem/jobs/{job['id']}", karim), "not_found", 404)
    error(apply(client, karim, job["id"]), "not_found", 404)
    media = job["media"][0]["id"]
    error(call(client, "GET", f"/maalem/jobs/{job['id']}/media/{media}", karim), "not_found", 404)


def test_media_of_another_job_is_refused(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    omar = make_user("Omar")
    other = send_job(client, omar, media_ids=[upload_photo(client, omar)])
    path = f"/maalem/jobs/{job['id']}/media/{other['media'][0]['id']}"
    error(call(client, "GET", path, said), "not_found", 404)


def test_a_customer_or_a_pending_maalem_has_no_maalem_side(client, people):
    fatima, _ = people
    error(call(client, "GET", "/maalem/jobs", fatima), "not_maalem", 403)
    error(call(client, "GET", "/maalem/me", make_maalem("New", status="pending")), "maalem_pending", 403)
    assert client.get("/api/v1/maalem/jobs").status_code == 401
    assert client.get("/api/v1/notifications").status_code == 401


def test_switching_off_hides_the_jobs_and_stops_offers(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    me = call(client, "PATCH", "/maalem/availability", said, {"is_available": False}).json()
    assert me["is_available"] is False and nearby(client, said) == []
    error(apply(client, said, job["id"]), "not_available")
    me = call(client, "PATCH", "/maalem/availability", said, {"is_available": True}).json()
    assert me["is_available"] is True and len(nearby(client, said)) == 1
    until = one(
        "SELECT to_char(available_until AT TIME ZONE 'Africa/Casablanca', 'HH24:MI') AS h,"
        " available_until <= now() + interval '24 hours' AS soon FROM maalems WHERE user_id = :m", m=said)
    assert (until["h"], until["soon"]) == ("21:00", True)


# ---------------------------------------------------------------- sending an offer


def test_an_offer_waits_for_the_customer(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    offer = apply(client, said, job["id"], FIXED).json()
    assert (offer["state"], offer["amount"], offer["parts_included"]) == ("pending", 150, True)
    assert one("SELECT status, maalem_id FROM jobs WHERE id = :j", j=job["id"]) == {"status": "open", "maalem_id": None}
    [seen] = call(client, "GET", f"/jobs/{job['id']}/offers", fatima).json()
    assert (seen["id"], seen["maalem"]["name"]) == (offer["id"], "Said")
    assert nearby(client, said)[0]["my_offer"]["id"] == offer["id"]


def test_a_second_offer_on_the_same_job_is_refused(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    applied(client, said, job["id"])
    error(apply(client, said, job["id"], FIXED), "already_applied")


def test_two_presses_at_the_same_moment_make_one_offer(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    codes = []
    presses = [threading.Thread(target=lambda: codes.append(apply(client, said, job["id"]).status_code)) for _ in range(6)]
    [p.start() for p in presses]
    [p.join() for p in presses]
    assert sorted(codes) == [201] + [409] * 5
    assert one("SELECT count(*) AS n FROM offers")["n"] == 1


def test_the_database_itself_refuses_a_duplicate_and_an_unknown_status(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    applied(client, said, job["id"])
    insert = ("INSERT INTO offers (job_id, maalem_id, kind, amount, eta_minutes, status)"
              " VALUES (:j, :m, 'visit', 50, 10, :s)")
    for status in ("sent", "maybe"):
        with pytest.raises(IntegrityError):
            sql(insert, j=job["id"], m=said, s=status)


@pytest.mark.parametrize("status", ["assigned", "cancelled", "expired", "closed"])
def test_no_offer_on_a_job_that_is_not_open(client, people, status):
    fatima, said = people
    job = send_job(client, fatima)
    set_status(job["id"], status)
    error(apply(client, said, job["id"]), "job_closed")


def test_no_offer_after_the_time_is_over_even_before_the_minute_task(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    sql("UPDATE jobs SET expires_at = now() WHERE id = :j", j=job["id"])
    error(apply(client, said, job["id"]), "job_closed")


@pytest.mark.parametrize("change", [
    {"amount": 5}, {"amount": 5000}, {"amount": -1}, {"eta_minutes": 12}, {"kind": "gift"}, {"amount": "abc"},
])
def test_bad_offers_are_refused(client, people, change):
    fatima, said = people
    job = send_job(client, fatima)
    assert apply(client, said, job["id"], {**VISIT, **change}).status_code == 422
    assert mine(client, said)["offers"] == []


def test_a_maalem_with_an_active_job_cannot_answer_another(client, people):
    fatima, said = people
    accept(client, fatima, applied(client, said, send_job(client, fatima)["id"]), 50)
    other = send_job(client, make_user("Omar"))
    assert nearby(client, said) == []
    error(apply(client, said, other["id"]), "maalem_busy")


def test_change_then_withdraw_then_send_again(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    offer = applied(client, said, job["id"])
    changed = call(client, "PATCH", f"/maalem/offers/{offer}", said, {**VISIT, "amount": 70})
    assert changed.json()["amount"] == 70
    error(accept(client, fatima, offer, 50), "price_changed")  # the customer still saw 50
    assert call(client, "POST", f"/maalem/offers/{offer}/withdraw", said).json()["state"] == "withdrawn"
    error(call(client, "PATCH", f"/maalem/offers/{offer}", said, VISIT), "offer_answered")
    again = applied(client, said, job["id"])
    assert [o["id"] for o in mine(client, said)["offers"]] == [again]  # one row per job


def test_nobody_touches_the_offer_of_another_maalem(client, people):
    fatima, said = people
    offer = applied(client, said, send_job(client, fatima)["id"])
    hassan = make_maalem("Hassan")
    for method, path, body in (("GET", "", None), ("PATCH", "", VISIT), ("POST", "/withdraw", None)):
        error(call(client, method, f"/maalem/offers/{offer}{path}", hassan, body), "not_found", 404)
    assert offer_status(offer) == "sent"


# ---------------------------------------------------------------- the customer answers


def test_accepting_gives_the_job_and_the_address_to_the_maalem(client, people):
    fatima, said = people
    hassan = make_maalem("Hassan")
    job = send_job(client, fatima)
    offer, other = applied(client, said, job["id"]), applied(client, hassan, job["id"])
    assert accept(client, fatima, offer, 50).status_code == 200

    assert mine(client, said)["offers"][0]["state"] == "accepted"
    contact = call(client, "GET", f"/maalem/jobs/{job['id']}", said).json()["contact"]
    assert (contact["name"], contact["address_note"]) == ("Fatima", "Rue 12, 2e étage") and contact["phone"]
    lost = mine(client, hassan, "?state=rejected")["offers"][0]
    assert (lost["id"], lost["state"], lost["refused"]) == (other, "rejected", False)
    assert call(client, "GET", f"/maalem/jobs/{job['id']}", hassan).json()["contact"] is None


def test_refusing_is_final_for_this_offer_and_keeps_the_job_open(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    offer = applied(client, said, job["id"])
    assert refuse(client, fatima, offer).status_code == 204
    assert refuse(client, fatima, offer).status_code == 204  # the same press twice
    [mine_] = mine(client, said, "?state=rejected")["offers"]
    assert (mine_["state"], mine_["refused"]) == ("rejected", True)
    error(accept(client, fatima, offer, 50), "offer_gone")
    error(apply(client, said, job["id"]), "already_applied")
    assert nearby(client, said) == []
    assert call(client, "GET", f"/jobs/{job['id']}", fatima).json()["status"] == "open"


def test_only_the_customer_of_the_job_answers(client, people):
    fatima, said = people
    offer = applied(client, said, send_job(client, fatima)["id"])
    for stranger in (said, make_user("Omar"), make_maalem("Hassan")):
        error(refuse(client, stranger, offer), "not_found", 404)
        error(accept(client, stranger, offer, 50), "not_found", 404)
    assert offer_status(offer) == "sent"


def test_an_answered_offer_cannot_change_its_answer(client, people):
    fatima, said = people
    job = send_job(client, fatima)
    offer = applied(client, said, job["id"])
    accept(client, fatima, offer, 50)
    error(refuse(client, fatima, offer), "job_gone")
    error(call(client, "POST", f"/maalem/offers/{offer}/withdraw", said), "offer_answered")
    assert offer_status(offer) == "accepted"


def test_when_the_chosen_maalem_cancels_the_others_can_answer_again(client, people, db):
    from app.user_part.jobs import maalem_cancels

    fatima, said = people
    hassan = make_maalem("Hassan")
    job = send_job(client, fatima)
    offer = applied(client, said, job["id"])
    applied(client, hassan, job["id"])
    accept(client, fatima, offer, 50)
    maalem_cancels(db, job["id"], said)
    assert nearby(client, said) == []
    error(apply(client, said, job["id"]), "already_applied")
    assert mine(client, said, "?state=done")["offers"][0]["state"] == "cancelled"
    applied(client, hassan, job["id"])
    assert news(client, said) == ["offer_accepted", "job_new"]  # their own cancellation is no news
    assert news(client, fatima) == ["offer_new", "maalem_cancelled", "offer_new", "offer_new"]


# ---------------------------------------------------------------- "Mes offres"


def test_filters_counts_and_pages(client, people):
    _, said = people
    ids = {}
    for name in ("pending", "rejected", "accepted", "finished", "withdrawn"):
        customer = make_user(name)
        job = send_job(client, customer)
        ids[name] = applied(client, said, job["id"])
        if name == "rejected":
            refuse(client, customer, ids[name])
        elif name == "finished":
            sql("UPDATE offers SET status = 'accepted' WHERE id = :o", o=ids[name])
            sql("UPDATE jobs SET status = 'closed' WHERE id = :j", j=job["id"])
        elif name == "withdrawn":
            sql("UPDATE offers SET status = 'withdrawn' WHERE id = :o", o=ids[name])
    # Accepting would withdraw the pending one: a maalem does one job at a time.
    sql("UPDATE offers SET status = 'accepted' WHERE id = :o", o=ids["accepted"])
    for state in ("pending", "rejected", "accepted"):
        offer = ids[state]
        assert [o["id"] for o in mine(client, said, f"?state={state}")["offers"]] == [offer]
    assert {o["id"] for o in mine(client, said, "?state=done")["offers"]} == {
        ids["finished"],
        ids["withdrawn"],
    }
    everything = mine(client, said)
    assert [o["id"] for o in everything["offers"]] == [ids["accepted"], ids["pending"]]
    assert everything["next"] is None
    assert everything["counts"] == {
        "pending": 1,
        "accepted": 2,
        "rejected": 1,
        "withdrawn": 1,
        "cancelled": 0,
    }
    first = mine(client, said, "?limit=1")
    second = mine(client, said, f"?limit=1&before={first['next']}")
    assert [o["id"] for o in first["offers"] + second["offers"]] == [ids["accepted"], ids["pending"]]
    assert call(client, "GET", "/maalem/offers?state=maybe", said).status_code == 422


# ---------------------------------------------------------------- notifications


def test_a_new_job_notifies_only_the_maalems_near_it(client, people):
    fatima, said = people
    others = [make_maalem("Karim", trade="electrician"), make_maalem("Ali", at=FAR), make_maalem("Off", switched_on=False)]
    job = send_job(client, fatima)
    [note] = call(client, "GET", "/notifications", said).json()["notifications"]
    assert (note["kind"], note["job"]["id"], note["is_read"]) == ("job_new", job["id"], False)
    assert note["job"]["problem"]["name"] == "Fuite d’eau"
    assert [news(client, user) for user in (*others, fatima)] == [[], [], [], []]


def test_every_answer_notifies_the_maalem_once(client, people):
    fatima, said = people
    hassan, brahim = make_maalem("Hassan"), make_maalem("Brahim")
    job = send_job(client, fatima)
    offers = {m: applied(client, m, job["id"]) for m in (said, hassan, brahim)}
    refuse(client, fatima, offers[brahim])
    accept(client, fatima, offers[said], 50)
    assert news(client, said) == ["offer_accepted", "job_new"]
    assert news(client, hassan) == ["offer_not_chosen", "job_new"]
    assert news(client, fatima) == ["offer_new", "offer_new", "offer_new"]
    assert news(client, brahim) == ["offer_refused", "job_new"]
    call(client, "POST", f"/jobs/{job['id']}/cancel", fatima, {"reason": "Je n’ai plus besoin"})
    assert news(client, said) == ["job_cancelled", "offer_accepted", "job_new"]
    assert news(client, hassan) == ["offer_not_chosen", "job_new"]


def test_an_expired_job_answers_the_offers_that_waited(client, people, db):
    from app.user_part.jobs import expire_due_jobs

    fatima, said = people
    job = send_job(client, fatima)
    applied(client, said, job["id"])
    sql("UPDATE jobs SET expires_at = now() WHERE id = :j", j=job["id"])
    expire_due_jobs(db)
    assert news(client, said) == ["offer_not_chosen", "job_new"]
    assert news(client, fatima) == ["job_expired", "offer_new"]


def test_reading_notifications(client, people):
    fatima, said = people
    send_job(client, fatima)
    send_job(client, make_user("Omar"))
    unread = lambda: call(client, "GET", "/notifications/unread-count", said).json()["unread"]  # noqa: E731
    new, old = [n["id"] for n in call(client, "GET", "/notifications", said).json()["notifications"]]
    assert unread() == 2
    error(call(client, "POST", f"/notifications/{old}/read", fatima), "not_found", 404)
    assert call(client, "POST", f"/notifications/{old}/read", said).status_code == 204
    assert unread() == 1
    call(client, "POST", "/notifications/read-all", said, {"up_to": old})
    assert unread() == 1  # the newer one was not on the screen
    call(client, "POST", "/notifications/read-all", said, {"up_to": new})
    assert unread() == 0


def test_a_job_that_fails_notifies_nobody(client, people):
    fatima, said = people
    send_job(client, fatima)
    assert client.post("/api/v1/jobs", json={}, headers=headers(fatima)).status_code == 422
    assert news(client, said) == ["job_new"]


def test_the_migration_goes_down_and_up_again(client, people):
    from alembic import command
    from alembic.config import Config

    from ..user_part.fixtures import BACKEND, TEST_URL

    fatima, said = people
    offer = applied(client, said, send_job(client, fatima)["id"])
    refuse(client, fatima, offer)
    config = Config(str(BACKEND / "alembic.ini"))
    config.attributes.update(url=TEST_URL, configure_logger=False)
    command.downgrade(config, "auth_0001")
    assert offer_status(offer) == "not_chosen"
    command.upgrade(config, "head")


# ---------------------------------------------------------------- becoming a maalem

NEW = {"trades": ["plumber", "electrician"], "lat": 30.4116, "lng": -9.5640}


def become(client, user_id, **changes):
    return client.post("/api/v1/maalem/register", json=NEW | changes, headers=headers(user_id))


def test_a_customer_becomes_a_maalem_and_sees_the_jobs(client, monkeypatch):
    monkeypatch.setenv("APP_ENV", "dev")
    omar = make_user("Omar", "+212600000901")
    assert become(client, omar).status_code == 204
    client.patch("/api/v1/maalem/availability", json={"is_available": True}, headers=headers(omar))
    job = send_job(client, make_user("Fatima"), trade_id="electrician", problem_type_id="lamp")["id"]
    assert [j["id"] for j in client.get("/api/v1/maalem/jobs", headers=headers(omar)).json()] == [job]
    again = become(client, omar, trades=["carpenter"])
    assert (again.status_code, again.json()) == (409, {"error": "already_maalem"})


def test_on_the_real_website_a_new_maalem_is_approved_at_once(client, monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    omar = make_user("Omar", "+212600000902")
    assert become(client, omar).status_code == 204
    for path in ("me", "jobs", "offers"):
        assert client.get(f"/api/v1/maalem/{path}", headers=headers(omar)).status_code == 200


def test_a_maalem_still_pending_waits(client):
    omar = make_user("Omar", "+212600000903")
    assert become(client, omar).status_code == 204
    sql("UPDATE maalems SET status = 'pending' WHERE user_id = :id", id=omar)
    answer = client.get("/api/v1/maalem/me", headers=headers(omar))
    assert (answer.status_code, answer.json()) == (403, {"error": "maalem_pending"})


def test_who_cannot_become_a_maalem(client):
    omar = make_user("Omar", "+212600000903")
    assert client.post("/api/v1/maalem/register", json=NEW).status_code == 401
    assert become(client, omar, trades=[]).status_code == 422
    assert become(client, omar, trades=["plumber", "astronaut"]).json() == {"error": "bad_trade"}
    assert become(client, omar, trades=["mechanic"]).json() == {"error": "bad_trade"}  # not open yet
    assert become(client, omar, lat=48.85, lng=2.35).json() == {"error": "outside_area"}
    assert become(client, make_user("Sans numéro")).json() == {"error": "profile_incomplete"}
    assert client.get("/api/v1/maalem/me", headers=headers(omar)).json() == {"error": "not_maalem"}


# ---------------------------------------------------------------- "Gains"


def close_job(customer: int, maalem: int, amount: int, days_ago: float = 0, result: str = "repaired") -> int:
    job = one(
        "INSERT INTO jobs (customer_id, maalem_id, trade_id, problem_type_id, area_name, point, status,"
        " agreed_price, amount_paid, result, expires_at, finished_at)"
        " SELECT :c, :m, 'plumber', 'leak', 'Agadir', base_point, 'closed', :a, :a, :r, now(), now()"
        " FROM maalems WHERE user_id = :m RETURNING id",
        c=customer, m=maalem, a=amount, r=result,
    )["id"]
    sql(
        "INSERT INTO job_events (job_id, kind, data, created_at)"
        " VALUES (:j, 'closed', '{}', now() - make_interval(hours => :h))",
        j=job, h=int(days_ago * 24),
    )
    return job


def test_the_earnings_of_a_maalem(client, people):
    fatima, said = people
    old = close_job(fatima, said, 900, days_ago=8)
    visit = close_job(fatima, said, 50, days_ago=5, result="visit_only")
    new = close_job(fatima, said, 250)
    close_job(fatima, make_maalem("Hassan"), 777)  # somebody else's
    sql("INSERT INTO ratings (job_id, from_user, to_user, stars) VALUES (:j, :f, :t, 4)", j=new, f=fatima, t=said)
    for kind, actor, days in (("cancelled", said, 1), ("cancelled", fatima, 1), ("cancelled", said, 40)):
        sql(
            "INSERT INTO job_events (job_id, actor_id, kind, data, created_at)"
            " VALUES (:j, :a, :k, '{}', now() - make_interval(days => :d))",
            j=old, a=actor, k=kind, d=days,
        )

    page = call(client, "GET", "/maalem/earnings", said).json()
    assert (page["week"], page["rating"], page["ratings_count"], page["cancellations"]) == (300, 4.0, 1, 1)
    assert [(j["id"], j["amount"], j["stars"], j["visit_only"]) for j in page["jobs"]] == [
        (new, 250, 4, False),
        (visit, 50, None, True),
        (old, 900, None, False),
    ]
    assert page["jobs"][0]["customer"] == "Fatima"  # the first name only
    assert page["next"] is None

    # in pages: the order is the closing day, not the id
    first = call(client, "GET", "/maalem/earnings?limit=2", said).json()
    second = call(client, "GET", f"/maalem/earnings?limit=2&before={first['next']}", said).json()
    assert [j["id"] for j in first["jobs"] + second["jobs"]] == [new, visit, old] and second["next"] is None
    error(call(client, "GET", "/maalem/earnings", fatima), "not_maalem", 403)


def test_a_new_maalem_has_no_earnings_yet(client):
    page = call(client, "GET", "/maalem/earnings", make_maalem("New")).json()
    assert page == {"week": 0, "rating": None, "ratings_count": 0, "cancellations": 0, "jobs": [], "next": None}
