"""Offers and accepting one: rules 2, 9, 10 and 18."""

import threading
from datetime import datetime, timedelta

from .helpers import (
    accept,
    events,
    headers,
    job_row,
    make_maalem,
    make_offer,
    make_user,
    now,
    offer_status,
    send_job,
    sql,
)


def test_offers_list_shows_sent_offers_without_phone(client):
    customer = make_user()
    youssef = make_maalem("Youssef", phone="+212600000201")
    said = make_maalem("Said", phone="+212661234567")
    hassan = make_maalem("Hassan", phone="+212600000203")
    job = send_job(client, customer)
    o1 = make_offer(job["id"], youssef, "fixed", 180, True, 10)
    o2 = make_offer(job["id"], said, "visit", 50, False, 15)
    o3 = make_offer(job["id"], hassan, "fixed", 150, False, 25)
    sql("UPDATE offers SET status = 'withdrawn' WHERE id = :id", id=o3)

    response = client.get(f"/api/v1/jobs/{job['id']}/offers", headers=headers(customer))
    assert response.status_code == 200
    offers = response.json()
    assert [o["id"] for o in offers] == [o1, o2]
    visit = offers[1]
    assert (visit["kind"], visit["amount"], visit["parts_included"], visit["eta_minutes"]) == ("visit", 50, False, 15)
    assert visit["maalem"]["name"] == "Said"
    assert visit["maalem"]["ratings_count"] == 0  # the website shows "Nouveau"
    assert visit["maalem"]["area_name"] == "Hay Mohammadi"
    assert "phone" not in str(offers)  # rule 2
    assert "+212" not in str(offers)

    seen = client.get(f"/api/v1/jobs/{job['id']}", headers=headers(customer)).json()
    assert seen["offers_count"] == 2
    assert seen["maalem"] is None


def test_maalem_rating_and_jobs_done(client):
    customer = make_user()
    said = make_maalem("Said")
    for stars in (5, 5, 4):
        past = send_job(client, make_user("Omar"))
        sql(
            "UPDATE jobs SET status = 'closed', maalem_id = :m, agreed_price = 100 WHERE id = :j",
            m=said,
            j=past["id"],
        )
        sql(
            "INSERT INTO ratings (job_id, from_user, to_user, stars, comment) VALUES (:j, :f, :t, :s, 'Bien')",
            j=past["id"],
            f=past_customer(past["id"]),
            t=said,
            s=stars,
        )
    job = send_job(client, customer)
    make_offer(job["id"], said, "visit", 50)
    card = client.get(f"/api/v1/jobs/{job['id']}/offers", headers=headers(customer)).json()[0]["maalem"]
    assert (card["rating"], card["ratings_count"], card["jobs_done"]) == (4.7, 3, 3)
    assert len(card["reviews"]) == 2


def past_customer(job_id: int) -> int:
    return job_row(job_id)["customer_id"]


def test_accept_a_fixed_offer(client):
    customer = make_user()
    said = make_maalem("Said", phone="+212661234567")
    youssef = make_maalem("Youssef")
    job = send_job(client, customer)
    chosen = make_offer(job["id"], said, "fixed", 180, True, 10)
    other = make_offer(job["id"], youssef, "fixed", 200, True, 5)
    # Said also offered on another user's job: that offer is withdrawn.
    elsewhere_job = send_job(client, make_user("Omar"))
    elsewhere = make_offer(elsewhere_job["id"], said, "fixed", 300)

    response = accept(client, customer, chosen, 180)
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "assigned"
    assert (body["agreed_price"], body["visit_price"]) == (180, None)
    assert body["parts_included"] is True
    assert body["maalem"]["name"] == "Said"
    assert body["maalem"]["phone"] == "+212661234567"  # visible after accepting (rule 2)
    arrives = datetime.fromisoformat(body["arrives_at"])
    assert timedelta(minutes=9) < arrives - now() <= timedelta(minutes=10)
    assert offer_status(chosen) == "accepted"
    assert offer_status(other) == "not_chosen"
    assert offer_status(elsewhere) == "withdrawn"
    assert "accepted" in events(job["id"])


def test_accept_a_visit_offer(client):
    customer = make_user()
    said = make_maalem("Said")
    job = send_job(client, customer)
    offer = make_offer(job["id"], said, "visit", 50, False, 15)
    body = accept(client, customer, offer, 50).json()
    assert (body["status"], body["visit_price"], body["agreed_price"]) == ("assigned", 50, None)


def test_rule_9_never_accept_a_price_not_seen(client):
    customer = make_user()
    said = make_maalem("Said")
    job = send_job(client, customer)
    offer = make_offer(job["id"], said, "fixed", 180)
    sql("UPDATE offers SET amount = 220 WHERE id = :id", id=offer)  # the maalem changed it
    response = accept(client, customer, offer, 180)
    assert (response.status_code, response.json()) == (409, {"error": "price_changed"})
    assert offer_status(offer) == "sent"
    assert job_row(job["id"])["status"] == "open"
    assert accept(client, customer, offer, 220).status_code == 200


def test_withdrawn_offer_is_gone(client):
    customer = make_user()
    said = make_maalem("Said")
    job = send_job(client, customer)
    offer = make_offer(job["id"], said)
    sql("UPDATE offers SET status = 'withdrawn' WHERE id = :id", id=offer)
    response = accept(client, customer, offer, 180)
    assert (response.status_code, response.json()) == (409, {"error": "offer_gone"})


def test_offer_of_an_expired_job_cannot_be_accepted(client):
    customer = make_user()
    said = make_maalem("Said")
    job = send_job(client, customer)
    offer = make_offer(job["id"], said)
    sql("UPDATE jobs SET expires_at = now() - interval '1 second' WHERE id = :id", id=job["id"])
    response = accept(client, customer, offer, 180)
    assert (response.status_code, response.json()) == (409, {"error": "job_gone"})
    assert job_row(job["id"])["status"] == "expired"


def test_offer_on_somebody_elses_job_is_404(client):
    owner = make_user("Fatima")
    stranger = make_user("Omar")
    said = make_maalem("Said")
    job = send_job(client, owner)
    offer = make_offer(job["id"], said)
    assert accept(client, stranger, offer, 180).status_code == 404
    assert accept(client, owner, 999999, 180).status_code == 404


def test_rule_18_accepting_twice_changes_nothing(client):
    customer = make_user()
    said = make_maalem("Said")
    job = send_job(client, customer)
    offer = make_offer(job["id"], said)
    first = accept(client, customer, offer, 180)
    second = accept(client, customer, offer, 180)
    assert first.status_code == second.status_code == 200
    assert first.json()["arrives_at"] == second.json()["arrives_at"]
    assert events(job["id"]).count("accepted") == 1


def test_rule_10_two_users_accept_the_same_maalem_at_the_same_moment(client):
    said = make_maalem("Said")
    fatima, omar = make_user("Fatima"), make_user("Omar")
    job_f = send_job(client, fatima)
    job_o = send_job(client, omar)
    offer_f = make_offer(job_f["id"], said, "fixed", 180)
    offer_o = make_offer(job_o["id"], said, "fixed", 170)

    start = threading.Barrier(2)
    results: dict[str, int] = {}

    def press(name: str, user: int, offer: int, amount: int) -> None:
        start.wait()
        results[name] = accept(client, user, offer, amount).status_code

    threads = [
        threading.Thread(target=press, args=("fatima", fatima, offer_f, 180)),
        threading.Thread(target=press, args=("omar", omar, offer_o, 170)),
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert sorted(results.values()) == [200, 409]
    winner_job = job_f if results["fatima"] == 200 else job_o
    loser_job = job_o if winner_job is job_f else job_f
    assert job_row(winner_job["id"])["status"] == "assigned"
    assert job_row(loser_job["id"])["status"] == "open"
    statuses = sorted([offer_status(offer_f), offer_status(offer_o)])
    assert statuses == ["accepted", "withdrawn"]


def test_rule_10_many_presses_on_one_maalem_have_one_winner(client):
    said = make_maalem("Said")
    users = [make_user(f"User{i}") for i in range(6)]
    offers = []
    for user in users:
        job = send_job(client, user)
        offers.append((user, make_offer(job["id"], said, "fixed", 150)))
    start = threading.Barrier(len(offers))
    codes: list[int] = []
    lock = threading.Lock()

    def press(user: int, offer: int) -> None:
        start.wait()
        code = accept(client, user, offer, 150).status_code
        with lock:
            codes.append(code)

    threads = [threading.Thread(target=press, args=pair) for pair in offers]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert sorted(codes) == [200] + [409] * 5
    assert sql("SELECT count(*) AS n FROM jobs WHERE status = 'assigned'")[0]["n"] == 1


def test_a_maalem_with_an_active_job_cannot_be_given_another(client):
    said = make_maalem("Said")
    fatima, omar = make_user("Fatima"), make_user("Omar")
    job_f = send_job(client, fatima)
    job_o = send_job(client, omar)
    offer_f = make_offer(job_f["id"], said)
    assert accept(client, fatima, offer_f, 180).status_code == 200
    # Person 2's code should not let him offer while busy; if it does, the database still says no.
    offer_o = make_offer(job_o["id"], said)
    response = accept(client, omar, offer_o, 180)
    assert (response.status_code, response.json()) == (409, {"error": "offer_gone"})
    assert job_row(job_o["id"])["status"] == "open"
