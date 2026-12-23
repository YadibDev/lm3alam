"""The chosen maalem does the job: arrives, sends the final price, starts, finishes, or cancels."""

import threading

import pytest

from ..user_part.helpers import (
    assigned_job,
    events,
    get_job,
    headers,
    job_row,
    make_maalem,
    make_offer,
    offer_status,
    one,
    set_status,
    sql,
)

PRICE = {"amount": 250, "parts_included": True, "reason": "Le tuyau est cassé."}


def call(client, method, path, user, body=None):
    return client.request(method, f"/api/v1{path}", json=body, headers=headers(user))


def does(client, maalem, job, what, body=None):
    """One step of the maalem, that must work. The answer is the job."""
    response = call(client, "POST", f"/maalem/jobs/{job}/{what}", maalem, body)
    assert response.status_code == 200, response.text
    return response.json()


def error(response, code, status=409):
    assert (response.status_code, response.json()) == (status, {"error": code})


def refused(client, maalem, job, what, code, body=None, status=409):
    error(call(client, "POST", f"/maalem/jobs/{job}/{what}", maalem, body), code, status)


def news(client, user):
    return [n["kind"] for n in call(client, "GET", "/notifications", user).json()["notifications"]]


def answer(client, customer, job, yes, amount=250):
    price = get_job(client, customer, job)["pending_price"]["id"]
    response = call(
        client, "POST", f"/price-changes/{price}/{'accept' if yes else 'refuse'}", customer, {"amount": amount}
    )
    assert response.status_code == 200, response.text


def test_a_fixed_price_from_the_door_to_the_money(client):
    fatima, said, job, _ = assigned_job(client)
    work = does(client, said, job, "arrived")["work"]
    assert (work["agreed_price"], work["parts_included"], work["pending_price"]) == (180, True, None)
    assert get_job(client, fatima, job)["status"] == "arrived"
    assert does(client, said, job, "start")["status"] == "working"
    assert does(client, said, job, "finish")["status"] == "finished"
    assert job_row(job)["finished_at"] is not None

    assert call(client, "POST", f"/jobs/{job}/confirm", fatima, {"amount_paid": 180}).status_code == 200
    seen = call(client, "GET", f"/maalem/jobs/{job}", said).json()
    assert (seen["status"], seen["amount_paid"], seen["contact"]) == ("closed", 180, None)
    assert call(client, "GET", "/maalem/earnings", said).json()["week"] == 180
    assert events(job)[-4:] == ["arrived", "started", "finished", "closed"]
    assert news(client, fatima)[:2] == ["job_finished", "maalem_arrived"]


def test_a_visit_needs_an_accepted_final_price_before_the_work(client):
    fatima, said, job, _ = assigned_job(client, "visit", 50)
    does(client, said, job, "arrived")
    refused(client, said, job, "start", "price_needed")
    pending = does(client, said, job, "price", PRICE)["work"]["pending_price"]
    assert {k: pending[k] for k in PRICE} == PRICE
    refused(client, said, job, "start", "price_waiting")

    answer(client, fatima, job, yes=True)
    assert news(client, said)[0] == "price_accepted"
    does(client, said, job, "start")
    does(client, said, job, "finish")
    assert job_row(job)["agreed_price"] == 250


def test_either_person_may_press(client):
    """The customer says "arrived", the maalem goes on, the customer says "finished"."""
    fatima, said, job, _ = assigned_job(client, "visit", 50)
    assert call(client, "POST", f"/jobs/{job}/arrived", fatima).status_code == 200
    assert does(client, said, job, "arrived")["status"] == "arrived"  # already said: nothing changes
    does(client, said, job, "price", PRICE)
    error(call(client, "POST", f"/jobs/{job}/finished", fatima), "price_waiting")
    answer(client, fatima, job, yes=True)
    does(client, said, job, "start")
    assert call(client, "POST", f"/jobs/{job}/finished", fatima).status_code == 200
    assert does(client, said, job, "finish")["status"] == "finished"
    kinds = events(job)
    assert ("arrived" in kinds, "finished" in kinds) == (False, False)  # each step written once
    assert news(client, said)[:3] == ["customer_says_finished", "price_accepted", "customer_says_arrived"]


def test_refusing_the_final_price_of_a_visit_ends_the_job(client):
    fatima, said, job, _ = assigned_job(client, "visit", 50)
    does(client, said, job, "arrived")
    does(client, said, job, "price", PRICE)
    answer(client, fatima, job, yes=False)
    seen = call(client, "GET", f"/maalem/jobs/{job}", said).json()
    assert (seen["status"], seen["work"]["result"], seen["amount_paid"]) == ("closed", "visit_only", 50)
    assert news(client, said)[0] == "price_refused"  # one notification, not a second for the end
    assert "job_closed" not in news(client, said)
    refused(client, said, job, "start", "job_gone")


def test_a_later_price_replaces_the_one_that_waits_and_can_be_taken_back(client):
    fatima, said, job, _ = assigned_job(client)
    does(client, said, job, "arrived")
    does(client, said, job, "start")
    does(client, said, job, "price", PRICE)
    does(client, said, job, "price", PRICE)  # the same press twice
    assert events(job).count("price_sent") == 1
    does(client, said, job, "price", {**PRICE, "amount": 300})
    waiting = sql("SELECT amount FROM price_changes WHERE job_id = :j AND status = 'pending'", j=job)
    assert [row["amount"] for row in waiting] == [300]
    refused(client, said, job, "finish", "price_waiting")

    for _ in range(2):
        response = call(client, "DELETE", f"/maalem/jobs/{job}/price", said)
        assert response.status_code == 200 and response.json()["work"]["pending_price"] is None
    assert get_job(client, fatima, job)["pending_price"] is None
    does(client, said, job, "finish")
    assert job_row(job)["agreed_price"] == 180


@pytest.mark.parametrize(
    "body, code",
    [({**PRICE, "amount": 10}, "bad_price"), ({**PRICE, "amount": 5000}, "bad_price")],
)
def test_a_price_has_limits(client, body, code):
    _, said, job, _ = assigned_job(client)
    does(client, said, job, "arrived")
    refused(client, said, job, "price", code, body, 422)


def test_each_step_only_in_its_turn(client):
    _, said, job, _ = assigned_job(client)
    for what, body in (("start", None), ("finish", None), ("price", PRICE)):
        refused(client, said, job, what, "job_gone", body)
    does(client, said, job, "arrived")
    refused(client, said, job, "finish", "job_gone")
    does(client, said, job, "start")
    refused(client, said, job, "arrived", "job_gone")
    refused(client, said, job, "cancel", "job_gone")


def test_the_same_press_twice_counts_once(client):
    _, said, job, _ = assigned_job(client)
    for what in ("arrived", "start", "finish"):
        does(client, said, job, what)
        does(client, said, job, what)
    assert events(job)[-3:] == ["arrived", "started", "finished"]


def test_two_presses_at_the_same_moment_count_once(client):
    _, said, job, _ = assigned_job(client)
    login = headers(said)
    answers = []

    def press():
        answers.append(client.post(f"/api/v1/maalem/jobs/{job}/arrived", headers=login).status_code)

    presses = [threading.Thread(target=press) for _ in range(4)]
    [press.start() for press in presses]
    [press.join() for press in presses]
    assert answers == [200] * 4 and events(job).count("arrived") == 1


def test_the_maalem_cancels_and_the_job_opens_again(client):
    fatima, said, job, offer = assigned_job(client)
    assert does(client, said, job, "cancel")["contact"] is None
    does(client, said, job, "cancel")  # the same press twice
    assert (job_row(job)["status"], offer_status(offer)) == ("open", "cancelled")
    assert events(job).count("maalem_cancelled") == 1
    assert "maalem_cancelled" in news(client, fatima)
    assert not call(client, "GET", "/maalem/me", said).json()["is_busy"]


def test_nobody_else_touches_the_job(client):
    fatima, _, job, _ = assigned_job(client)
    hassan = make_maalem("Hassan")
    refused(client, hassan, job, "arrived", "not_found", status=404)
    refused(client, fatima, job, "arrived", "not_maalem", status=403)
    make_offer(job, hassan)
    refused(client, hassan, job, "arrived", "job_gone")  # they answered, but were not chosen
    assert call(client, "GET", f"/maalem/jobs/{job}", hassan).json()["work"] is None
    assert job_row(job)["status"] == "assigned"
    assert one("SELECT count(*) AS n FROM job_events WHERE kind = 'arrived'")["n"] == 0


def test_a_job_the_customer_cancelled_does_not_move(client):
    fatima, said, job, _ = assigned_job(client)
    call(client, "POST", f"/jobs/{job}/cancel", fatima, {"reason": "late"})
    refused(client, said, job, "arrived", "job_gone")
    set_status(job, "expired")
    refused(client, said, job, "finish", "job_gone")
