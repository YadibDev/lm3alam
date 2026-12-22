"""GET /trades and the dev login stand-in."""

import pytest

from app.user_part import auth
from app.user_part.geo import LatLng
from app.user_part.settings import settings

from .helpers import HOME, headers, make_maalem, make_user, send_job, set_status


def trade(payload: dict, trade_id: str) -> dict:
    return next(t for t in payload["trades"] if t["id"] == trade_id)


def test_trades_need_no_login_and_have_the_first_content(client):
    response = client.get("/api/v1/trades")
    assert response.status_code == 200
    payload = response.json()
    assert [t["id"] for t in payload["trades"]] == ["plumber", "electrician", "carpenter", "mechanic"]
    assert trade(payload, "mechanic")["is_open"] is False
    plumber = trade(payload, "plumber")
    assert [p["name"] for p in plumber["problems"]] == [
        "Fuite d’eau",
        "Évacuation bouchée",
        "Robinet ou toilettes",
        "Chauffe-eau électrique",
        "Autre problème",
    ]
    leak = plumber["problems"][0]
    assert (leak["usual_price_low"], leak["usual_price_high"]) == (100, 200)
    assert plumber["problems"][1]["usual_price_low"] is None  # no usual price yet
    assert [p["needs_description"] for p in plumber["problems"]] == [False, False, False, False, True]
    assert {a["name"] for a in payload["areas"]} >= {"Hay Mohammadi", "Dakhla", "Salam"}


def test_available_count_only_counts_maalems_who_can_work_now(client):
    make_maalem("Said")
    make_maalem("Youssef")
    make_maalem("Karim", trade="electrician")
    make_maalem("Off", switched_on=False)
    make_maalem("Pending", status="pending")
    busy = make_maalem("Busy")
    customer = make_user()
    job = send_job(client, customer)
    set_status(job["id"], "assigned", maalem_id=busy, agreed_price=150)

    payload = client.get("/api/v1/trades").json()
    assert trade(payload, "plumber")["available_count"] == 2
    assert trade(payload, "electrician")["available_count"] == 1
    assert trade(payload, "mechanic")["available_count"] == 0


def test_available_count_near_a_place_uses_the_dispatch_radius(client):
    make_maalem("Near", at=HOME)
    make_maalem("Far", at=LatLng(30.52, -9.564))  # about 12 km north
    near = client.get("/api/v1/trades", params={"lat": HOME.lat, "lng": HOME.lng}).json()
    everywhere = client.get("/api/v1/trades").json()
    assert trade(near, "plumber")["available_count"] == 1
    assert trade(everywhere, "plumber")["available_count"] == 2


def test_requests_without_login_get_401(client):
    assert client.get("/api/v1/jobs").status_code == 401
    assert client.get("/api/v1/jobs", headers={"X-Dev-User": "abc"}).status_code == 401
    response = client.get("/api/v1/jobs", headers=headers(9999))
    assert response.status_code == 401
    assert response.json() == {"error": "not_signed_in"}


def test_dev_users_lists_customers_only(client):
    fatima = make_user("Fatima Zahra")
    make_maalem("Said")
    users = client.get("/api/v1/dev/users").json()
    assert [u["id"] for u in users] == [fatima]
    me = client.get("/api/v1/dev/me", headers=headers(fatima)).json()
    assert me["first_name"] == "Fatima"


def test_server_refuses_to_start_with_dev_login_outside_dev(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    with pytest.raises(RuntimeError):
        auth.check_login_standin()
    monkeypatch.setattr(settings, "app_env", "")
    with pytest.raises(RuntimeError):
        auth.check_login_standin()


def test_dev_header_is_refused_outside_dev_even_if_started(client, monkeypatch):
    fatima = make_user()
    monkeypatch.setattr(settings, "app_env", "production")
    assert client.get("/api/v1/jobs", headers=headers(fatima)).status_code == 401
