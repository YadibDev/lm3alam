"""Cancelling and a late maalem: rules 14, 15 and 18, and a maalem who cancels."""

from datetime import datetime, timedelta

import pytest

from app.database import SessionLocal
from app.user_part.errors import RuleError
from app.user_part.jobs import maalem_cancels

from .helpers import (
    accept,
    assigned_job,
    events,
    get_job,
    headers,
    job_row,
    make_maalem,
    make_offer,
    make_user,
    now,
    offer_status,
    one,
    send_job,
    set_status,
    sql,
    upload_photo,
)


def cancel(client, user_id: int, job_id: int, reason: str = "", send_again: bool = False):
    return client.post(
        f"/api/v1/jobs/{job_id}/cancel",
        json={"reason": reason, "send_again": send_again},
        headers=headers(user_id),
    )


def make_late(job_id: int, minutes: int) -> None:
    sql("UPDATE jobs SET arrives_at = now() - make_interval(mins => :m) WHERE id = :id", m=minutes, id=job_id)


def plumbers_available(client) -> int:
    trades = client.get("/api/v1/trades").json()["trades"]
    return next(t for t in trades if t["id"] == "plumber")["available_count"]


def test_rule_14_after_accepting_a_reason_is_needed(client):
    customer, _, job_id, offer = assigned_job(client, "fixed", 180)
    seen = get_job(client, customer, job_id)
    assert (seen["can_cancel"], seen["cancel_needs_reason"]) == (True, True)
    assert plumbers_available(client) == 0

    for reason in ("", "   "):
        response = cancel(client, customer, job_id, reason)
        assert (response.status_code, response.json()) == (422, {"error": "reason_needed"})

    response = cancel(client, customer, job_id, "J’ai trouvé quelqu’un d’autre")
    assert (response.status_code, response.json()["status"]) == (200, "cancelled")
    assert response.json()["cancelled_by_maalem"] is False
    assert offer_status(offer) == "cancelled"
    data = one("SELECT data FROM job_events WHERE job_id = :j AND kind = 'cancelled'", j=job_id)["data"]
    assert data["reason"] == "J’ai trouvé quelqu’un d’autre"
    assert cancel(client, customer, job_id, "encore").status_code == 200  # the same press twice
    assert events(job_id).count("cancelled") == 1
    assert plumbers_available(client) == 1  # the maalem is free again


def test_rule_14_fixed_price_maalem_arrived_can_still_be_cancelled(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    set_status(job_id, "arrived")
    assert get_job(client, customer, job_id)["can_cancel"] is True
    assert cancel(client, customer, job_id, "Il est trop cher").status_code == 200


def test_rule_14_visit_maalem_arrived_cannot_be_cancelled(client):
    customer, _, job_id, _ = assigned_job(client, "visit", 50)
    set_status(job_id, "arrived")
    assert get_job(client, customer, job_id)["can_cancel"] is False
    response = cancel(client, customer, job_id, "Trop long")
    assert (response.status_code, response.json()) == (409, {"error": "too_late"})


def test_rule_14_no_cancel_after_the_work_started(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    set_status(job_id, "working")
    response = cancel(client, customer, job_id, "Je change d’avis")
    assert (response.status_code, response.json()) == (409, {"error": "too_late"})
    set_status(job_id, "finished", finished_at=now())
    assert cancel(client, customer, job_id, "Je change d’avis").status_code == 409
    assert job_row(job_id)["status"] == "finished"


def test_rule_15_not_late_yet(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    make_late(job_id, 19)
    seen = get_job(client, customer, job_id)
    assert (seen["is_late"], seen["late_minutes"]) == (False, 19)
    response = cancel(client, customer, job_id, send_again=True)
    assert (response.status_code, response.json()) == (409, {"error": "not_late"})
    assert job_row(job_id)["status"] == "assigned"


def test_rule_15_late_maalem_job_goes_out_again(client):
    customer = make_user("Fatima Zahra")
    said = make_maalem("Said", phone="+212661234567")
    youssef = make_maalem("Youssef", phone="+212600000201")
    photo = upload_photo(client, customer)
    job = send_job(client, customer, media_ids=[photo], customer_price=150)
    offer = make_offer(job["id"], said, "fixed", 180)
    assert accept(client, customer, offer, 180).status_code == 200
    make_late(job["id"], 21)
    seen = get_job(client, customer, job["id"])
    assert (seen["is_late"], seen["late_minutes"]) == (True, 21)

    response = cancel(client, customer, job["id"], send_again=True)
    assert response.status_code == 200
    body = response.json()
    assert (body["status"], body["customer_price"], body["maalem"], body["agreed_price"]) == ("open", 150, None, None)
    assert [m["id"] for m in body["media"]] == [photo]
    assert body["notice"] == {"kind": "sent_again", "maalem_name": "Said"}
    expires = datetime.fromisoformat(body["expires_at"])
    assert timedelta(minutes=29) < expires - now() <= timedelta(minutes=30)
    assert offer_status(offer) == "cancelled"

    # Said cannot answer this job again; Youssef gets it.
    data = one("SELECT data FROM job_events WHERE job_id = :j AND kind = 'sent_again'", j=job["id"])["data"]
    assert data["maalem_ids"] == [youssef]
    assert body["maalems_told"] == 1

    # the same press twice changes nothing
    assert cancel(client, customer, job["id"], send_again=True).status_code == 200
    assert events(job["id"]).count("sent_again") == 1


def test_rule_15_send_again_only_for_an_assigned_job(client):
    customer = make_user()
    job = send_job(client, customer)
    response = cancel(client, customer, job["id"], send_again=True)
    assert (response.status_code, response.json()) == (409, {"error": "too_late"})


def test_rule_15_send_again_when_another_job_is_open(client):
    customer, _, job_id, _ = assigned_job(client, "fixed", 180)
    send_job(client, customer)  # an assigned job is not open, so this is allowed
    make_late(job_id, 25)
    response = cancel(client, customer, job_id, send_again=True)
    assert (response.status_code, response.json()) == (409, {"error": "job_already_open"})
    assert job_row(job_id)["status"] == "assigned"


def test_maalem_cancels_and_the_job_opens_again(client):
    customer, said, job_id, offer = assigned_job(client, "fixed", 180)
    with SessionLocal() as db:
        maalem_cancels(db, job_id, said)
    seen = get_job(client, customer, job_id)
    assert (seen["status"], seen["maalem"]) == ("open", None)
    assert seen["notice"] == {"kind": "maalem_cancelled", "maalem_name": "Said"}
    assert offer_status(offer) == "cancelled"
    assert seen["maalems_told"] == 0  # he was the only plumber, and he cannot answer again


def test_maalem_cancels_while_the_user_has_another_open_job(client):
    customer, said, job_id, offer = assigned_job(client, "fixed", 180)
    send_job(client, customer)
    with SessionLocal() as db:
        maalem_cancels(db, job_id, said)
    assert job_row(job_id)["status"] == "cancelled"
    assert offer_status(offer) == "cancelled"
    assert get_job(client, customer, job_id)["cancelled_by_maalem"] is True


def test_only_the_chosen_maalem_can_cancel(client):
    _, _, job_id, _ = assigned_job(client, "fixed", 180)
    other = make_maalem("Hassan", phone="+212600000203")
    with SessionLocal() as db, pytest.raises(RuleError):
        maalem_cancels(db, job_id, other)
    assert job_row(job_id)["status"] == "assigned"
