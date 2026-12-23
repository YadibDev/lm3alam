"""From the maalem's arrival to the rating: rules 11, 12, 13, 16, 17 and 18."""

from datetime import timedelta

from app.database import SessionLocal
from app.user_part.background import housekeeping
from app.user_part.jobs import auto_close_finished

from .helpers import (
    assigned_job,
    events,
    get_job,
    headers,
    job_row,
    make_price_change,
    make_user,
    now,
    one,
    send_job,
    set_status,
    sql,
)


def answer(client, user_id: int, price_change_id: int, amount: int, accept: bool = True):
    verb = "accept" if accept else "refuse"
    return client.post(
        f"/api/v1/price-changes/{price_change_id}/{verb}", json={"amount": amount}, headers=headers(user_id)
    )


def confirm(client, user_id: int, job_id: int, amount: int):
    return client.post(f"/api/v1/jobs/{job_id}/confirm", json={"amount_paid": amount}, headers=headers(user_id))


def rate(client, user_id: int, job_id: int, stars: int, comment: str = ""):
    return client.post(
        f"/api/v1/jobs/{job_id}/rating", json={"stars": stars, "comment": comment}, headers=headers(user_id)
    )


def closed_job(client, amount: int = 180) -> tuple[int, int, int]:
    customer, maalem, job_id, _ = assigned_job(client, "fixed", amount)
    set_status(job_id, "finished", finished_at=now())
    assert confirm(client, customer, job_id, amount).status_code == 200
    return customer, maalem, job_id


def test_fixed_price_path_to_the_rating(client):
    customer, maalem, job_id, _ = assigned_job(client, "fixed", 180)
    for status in ("arrived", "working"):
        set_status(job_id, status)
        seen = get_job(client, customer, job_id)
        assert (seen["status"], seen["agreed_price"]) == (status, 180)
        assert seen["maalem"]["lat"] is None  # the position is shown only on the way
    set_status(job_id, "finished", finished_at=now())
    assert get_job(client, customer, job_id)["can_rate"] is False

    response = confirm(client, customer, job_id, 180)
    assert response.status_code == 200
    body = response.json()
    assert (body["status"], body["amount_paid"], body["result"]) == ("closed", 180, "repaired")
    assert body["closed_at"] is not None
    assert body["can_rate"] is True
    assert "paid_more" not in events(job_id)

    rated = rate(client, customer, job_id, 5, "  Très bien, merci.  ")
    assert (rated.status_code, rated.json()) == (200, {"stars": 5, "comment": "Très bien, merci."})
    seen = get_job(client, customer, job_id)
    assert seen["my_rating"] == {"stars": 5, "comment": "Très bien, merci."}
    assert seen["can_rate"] is False
    row = one("SELECT from_user, to_user FROM ratings WHERE job_id = :j", j=job_id)
    assert (row["from_user"], row["to_user"]) == (customer, maalem)


def test_rule_11_accepting_the_final_price_replaces_the_visit_price(client):
    customer, _, job_id, _ = assigned_job(client, "visit", 50)
    set_status(job_id, "arrived")
    change = make_price_change(job_id, 250)
    seen = get_job(client, customer, job_id)
    assert seen["parts_included"] is None  # only the visit is agreed
    assert seen["pending_price"] == {
        "id": change,
        "amount": 250,
        "parts_included": True,
        "reason": "Le tuyau est cassé.",
    }

    response = answer(client, customer, change, 250)
    assert response.status_code == 200
    body = response.json()
    assert (body["agreed_price"], body["visit_price"], body["pending_price"]) == (250, 50, None)
    assert body["parts_included"] is True  # from the accepted final price
    # the same press twice changes nothing (rule 18)
    assert answer(client, customer, change, 250).status_code == 200
    assert events(job_id).count("price_accepted") == 1

    set_status(job_id, "working")
    set_status(job_id, "finished", finished_at=now())
    assert confirm(client, customer, job_id, 250).json()["amount_paid"] == 250


def test_rule_12_refusing_the_final_price_of_a_visit_closes_the_job(client):
    customer, _, job_id, _ = assigned_job(client, "visit", 50)
    set_status(job_id, "arrived")
    change = make_price_change(job_id, 250)
    response = answer(client, customer, change, 250, accept=False)
    assert response.status_code == 200
    body = response.json()
    assert (body["status"], body["result"], body["amount_paid"]) == ("closed", "visit_only", 50)
    assert body["can_rate"] is True  # the user can still rate
    assert answer(client, customer, change, 250, accept=False).status_code == 200
    assert events(job_id).count("closed") == 1
    assert rate(client, customer, job_id, 3, "Trop cher").status_code == 200


def test_rule_13_refusing_a_later_change_keeps_the_old_price(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    set_status(job_id, "working")
    change = make_price_change(job_id, 230, reason="Il faut une pièce en plus.")
    response = answer(client, customer, change, 230, accept=False)
    assert response.status_code == 200
    body = response.json()
    assert (body["status"], body["agreed_price"], body["pending_price"]) == ("working", 180, None)
    data = one("SELECT data FROM job_events WHERE job_id = :j AND kind = 'price_refused'", j=job_id)["data"]
    assert data["kept"] == 180


def test_rule_9_final_price_changed_while_the_user_looked(client):
    customer, _, job_id, _ = assigned_job(client, "visit", 50)
    set_status(job_id, "arrived")
    change = make_price_change(job_id, 250)
    sql("UPDATE price_changes SET amount = 300 WHERE id = :id", id=change)
    for accept in (True, False):
        response = answer(client, customer, change, 250, accept=accept)
        assert (response.status_code, response.json()) == (409, {"error": "price_changed"})
    assert job_row(job_id)["agreed_price"] is None
    assert answer(client, customer, change, 300).json()["agreed_price"] == 300


def test_an_answered_price_is_gone(client):
    customer, _, job_id, _ = assigned_job(client, "visit", 50)
    set_status(job_id, "arrived")
    change = make_price_change(job_id, 250)
    assert answer(client, customer, change, 250).status_code == 200
    response = answer(client, customer, change, 250, accept=False)
    assert (response.status_code, response.json()) == (409, {"error": "price_gone"})


def test_final_price_of_somebody_else_is_404(client):
    _, _, job_id, _ = assigned_job(client, "visit", 50)
    set_status(job_id, "arrived")
    change = make_price_change(job_id, 250)
    stranger = make_user("Omar")
    assert answer(client, stranger, change, 250).status_code == 404
    assert answer(client, stranger, 999999, 250).status_code == 404


def test_rule_16_confirm_only_when_finished(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    for status in ("assigned", "arrived", "working"):
        set_status(job_id, status)
        response = confirm(client, customer, job_id, 180)
        assert (response.status_code, response.json()) == (409, {"error": "job_gone"})
    set_status(job_id, "finished", finished_at=now())
    assert confirm(client, customer, job_id, -1).status_code == 422
    assert confirm(client, customer, job_id, 180).status_code == 200
    assert confirm(client, customer, job_id, 180).status_code == 200  # the same press twice
    assert events(job_id).count("closed") == 1
    response = confirm(client, customer, job_id, 200)  # another amount after closing
    assert (response.status_code, response.json()) == (409, {"error": "job_gone"})


def test_rule_16_paying_more_than_agreed_is_saved(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    set_status(job_id, "finished", finished_at=now())
    assert confirm(client, customer, job_id, 220).json()["amount_paid"] == 220
    data = one("SELECT data FROM job_events WHERE job_id = :j AND kind = 'paid_more'", j=job_id)["data"]
    assert data == {"agreed_price": 180, "amount_paid": 220}


def test_rule_16_job_closes_by_itself_after_24_hours(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    set_status(job_id, "finished", finished_at=now() - timedelta(hours=23))
    with SessionLocal() as db:
        assert auto_close_finished(db) == []
    assert job_row(job_id)["status"] == "finished"

    set_status(job_id, "finished", finished_at=now() - timedelta(hours=24, minutes=1))
    with SessionLocal() as db:
        assert auto_close_finished(db) == [job_id]
        assert auto_close_finished(db) == []  # twice changes nothing
    row = job_row(job_id)
    assert (row["status"], row["amount_paid"], row["result"]) == ("closed", 180, "repaired")
    assert rate(client, customer, job_id, 4).status_code == 200


def test_the_task_every_minute_expires_and_closes(client):
    waiting = make_user("Omar")
    open_job = send_job(client, waiting)
    sql("UPDATE jobs SET expires_at = now() - interval '1 minute' WHERE id = :id", id=open_job["id"])
    _, _, finished_job, _ = assigned_job(client, "fixed", 180)
    set_status(finished_job, "finished", finished_at=now() - timedelta(hours=25))

    housekeeping()
    assert job_row(open_job["id"])["status"] == "expired"
    assert job_row(finished_job)["status"] == "closed"


def test_rule_17_one_rating_from_1_to_5_stars(client):
    customer, _, job_id = closed_job(client)
    assert rate(client, customer, job_id, 0).status_code == 422
    assert rate(client, customer, job_id, 6).status_code == 422
    assert rate(client, customer, job_id, 4, "x" * 501).status_code == 422
    assert rate(client, customer, job_id, 4, "Bien").status_code == 200
    assert rate(client, customer, job_id, 4, "Bien").status_code == 200  # the same press twice
    response = rate(client, customer, job_id, 2, "Mauvais")
    assert (response.status_code, response.json()) == (409, {"error": "already_rated"})
    assert one("SELECT count(*) AS n FROM ratings")["n"] == 1
    assert events(job_id).count("rated") == 1


def test_rule_17_rating_closes_3_days_after_the_end(client):
    customer, _, job_id = closed_job(client)
    sql(
        "UPDATE job_events SET created_at = now() - interval '3 days 1 minute' WHERE job_id = :j AND kind = 'closed'",
        j=job_id,
    )
    assert get_job(client, customer, job_id)["can_rate"] is False
    response = rate(client, customer, job_id, 5)
    assert (response.status_code, response.json()) == (409, {"error": "rating_closed"})


def test_rule_17_no_rating_before_the_end_or_without_maalem(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    response = rate(client, customer, job_id, 5)
    assert (response.status_code, response.json()) == (409, {"error": "cannot_rate"})

    other = make_user("Omar")
    job = send_job(client, other)
    assert client.post(f"/api/v1/jobs/{job['id']}/cancel", json={}, headers=headers(other)).status_code == 200
    response = rate(client, other, job["id"], 5)
    assert (response.status_code, response.json()) == (409, {"error": "cannot_rate"})


def test_rating_of_somebody_elses_job_is_404(client):
    _, _, job_id = closed_job(client)
    assert rate(client, make_user("Omar"), job_id, 1).status_code == 404


# The maalem side cannot say yet that the maalem arrived or finished: the user says it.


def mark(client, user_id: int, job_id: int, step: str):
    return client.post(f"/api/v1/jobs/{job_id}/{step}", headers=headers(user_id))


def test_the_user_says_arrived_then_finished_then_rates(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    response = mark(client, customer, job_id, "finished")  # he is not there yet
    assert (response.status_code, response.json()) == (409, {"error": "job_gone"})

    response = mark(client, customer, job_id, "arrived")
    assert (response.status_code, response.json()["status"]) == (200, "arrived")
    assert mark(client, customer, job_id, "arrived").json()["status"] == "arrived"  # the same press twice

    response = mark(client, customer, job_id, "finished")
    assert (response.status_code, response.json()["status"]) == (200, "finished")
    assert job_row(job_id)["finished_at"] is not None
    assert mark(client, customer, job_id, "finished").json()["status"] == "finished"
    assert mark(client, customer, job_id, "arrived").json()["status"] == "finished"  # an old page
    assert events(job_id)[-2:] == ["arrived_by_customer", "finished_by_customer"]

    assert confirm(client, customer, job_id, 180).status_code == 200
    assert rate(client, customer, job_id, 5, "Rapide et propre").status_code == 200
    assert get_job(client, customer, job_id)["status"] == "closed"


def test_finished_while_working_too(client):
    customer, _, job_id, _ = assigned_job(client)
    set_status(job_id, "working")  # the maalem side said it
    assert mark(client, customer, job_id, "finished").json()["status"] == "finished"


def test_a_visit_without_final_price_can_be_finished_and_rated(client):
    """The maalem side cannot send the final price yet: the user writes what they paid."""
    customer, _, job_id, _ = assigned_job(client, "visit", 50)
    mark(client, customer, job_id, "arrived")
    response = mark(client, customer, job_id, "finished")
    assert (response.status_code, response.json()["status"]) == (200, "finished")
    assert (response.json()["agreed_price"], response.json()["visit_price"]) == (None, 50)

    assert confirm(client, customer, job_id, 250).status_code == 200
    assert "paid_more" not in events(job_id)  # nothing was agreed, so nothing was paid "more"
    assert rate(client, customer, job_id, 5).status_code == 200
    closed = job_row(job_id)
    assert (closed["status"], closed["amount_paid"], closed["result"]) == ("closed", 250, "repaired")


def test_working_still_needs_an_agreed_price(client):
    _, _, job_id, _ = assigned_job(client, "visit", 50)
    try:
        set_status(job_id, "working")
    except Exception as error:  # the database refuses it
        assert "jobs_working_needs_price" in str(error)
    else:
        raise AssertionError("a job without an agreed price became working")


def test_finished_waits_for_the_answer_to_a_final_price(client):
    customer, _, job_id, _ = assigned_job(client, "visit", 50)
    mark(client, customer, job_id, "arrived")
    make_price_change(job_id, 250)
    response = mark(client, customer, job_id, "finished")
    assert (response.status_code, response.json()) == (409, {"error": "price_waiting"})
    assert job_row(job_id)["status"] == "arrived"


def test_arrived_only_for_the_customer_of_a_chosen_maalem(client):
    customer, maalem, job_id, _ = assigned_job(client)
    assert mark(client, make_user("Omar"), job_id, "arrived").status_code == 404
    assert mark(client, maalem, job_id, "arrived").status_code == 404
    assert job_row(job_id)["status"] == "assigned"

    other = make_user("Nadia")
    job = send_job(client, other)  # no maalem chosen yet
    response = mark(client, other, job["id"], "arrived")
    assert (response.status_code, response.json()) == (409, {"error": "job_gone"})


def test_the_chosen_maalem_sees_each_step_and_is_told(client):
    customer, maalem, job_id, _ = assigned_job(client, "fixed", 180)

    def seen() -> dict:
        response = client.get(f"/api/v1/maalem/jobs/{job_id}", headers=headers(maalem))
        assert response.status_code == 200, response.text
        return response.json()

    def told() -> list[str]:
        rows = sql("SELECT kind FROM notifications WHERE user_id = :m AND job_id = :j ORDER BY id", m=maalem, j=job_id)
        return [r["kind"] for r in rows]

    assert (seen()["status"], seen()["amount_paid"]) == ("assigned", None)
    mark(client, customer, job_id, "arrived")
    assert seen()["status"] == "arrived"
    mark(client, customer, job_id, "finished")
    assert seen()["status"] == "finished"
    confirm(client, customer, job_id, 200)
    assert (seen()["status"], seen()["amount_paid"]) == ("closed", 200)
    assert told()[-3:] == ["customer_says_arrived", "customer_says_finished", "job_closed"]
