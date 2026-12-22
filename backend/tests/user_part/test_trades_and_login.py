"""GET /trades and the dev login stand-in."""

import pytest

from app.user_part import auth
from app.user_part.geo import LatLng, area_name_ar
from app.user_part.settings import settings

from .helpers import HOME, headers, make_maalem, make_offer, make_user, send_job, set_status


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
    assert "areas" not in payload  # the towns are in GET /places


def test_places_gives_the_towns_and_the_outline_of_morocco(client):
    response = client.get("/api/v1/places")
    assert response.status_code == 200
    assert "max-age" in response.headers["cache-control"]
    places = response.json()
    names = {c["name"]: c["name_ar"] for c in places["cities"]}
    assert (names["Agadir"], names["Casablanca"], names["Dakhla"], names["Oujda"]) == (
        "أكادير",
        "الدار البيضاء",
        "الداخلة",
        "وجدة",
    )
    assert len(names) == len(places["cities"])  # no town twice
    assert len(places["outline"]) > 20
    assert all(len(point) == 2 for point in places["outline"])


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


def test_arabic_names_are_in_standard_arabic(client):
    payload = client.get("/api/v1/trades").json()
    assert trade(payload, "plumber")["name_ar"] == "سبّاك"
    names = {p["id"]: p["name_ar"] for t in payload["trades"] for p in t["problems"]}
    assert names["leak"] == "تسرّب الماء"
    assert names["breaker"] == "القاطع الكهربائي يفصل"
    assert {names[f"{t}_other"] for t in ("plumber", "electrician", "carpenter", "mechanic")} == {"مشكلة أخرى"}
    darija = ("كيطيح", "كيسخن", "ما كتخدمش", "مشكل آخر")
    assert not [n for n in names.values() if any(word in n for word in darija)]


def test_jobs_and_offers_carry_the_arabic_names(client):
    customer = make_user()
    job = send_job(client, customer)
    assert job["trade"] == {"id": "plumber", "name": "Plombier", "name_ar": "سبّاك"}
    assert job["problem"] == {"id": "leak", "name": "Fuite d’eau", "name_ar": "تسرّب الماء"}
    assert (job["area_name"], job["area_name_ar"]) == ("Agadir", "أكادير")

    listed = client.get("/api/v1/jobs", headers=headers(customer)).json()
    item = listed[0] if isinstance(listed, list) else listed["jobs"][0]
    assert item["problem"]["name_ar"] == "تسرّب الماء"
    assert item["area_name_ar"] == "أكادير"

    said = make_maalem("Said")
    make_offer(job["id"], said)
    card = client.get(f"/api/v1/jobs/{job['id']}/offers", headers=headers(customer)).json()[0]["maalem"]
    assert (card["area_name"], card["area_name_ar"]) == ("Agadir", "أكادير")


def test_the_server_names_the_place_from_its_point(client):
    customer = make_user()
    job = send_job(client, customer, area_name="Tikiouine")  # the name the website sends is not used
    assert (job["area_name"], job["area_name_ar"]) == ("Agadir", "أكادير")
    assert area_name_ar("Hay Mohammadi") == "Hay Mohammadi"  # an older name keeps its letters
