"""The public profile of a maalem: GET /api/v1/maalems/{id} (person 1)."""

import pytest

from .helpers import headers, job_row, make_maalem, make_user, send_job, sql


def rate(client, maalem: int, stars: int, comment: str) -> None:
    job = send_job(client, make_user("Omar Benali"))["id"]
    sql("UPDATE jobs SET status = 'closed', maalem_id = :m, agreed_price = 100 WHERE id = :j", m=maalem, j=job)
    sql(
        "INSERT INTO ratings (job_id, from_user, to_user, stars, comment) VALUES (:j, :f, :t, :s, :c)",
        j=job,
        f=job_row(job)["customer_id"],
        t=maalem,
        s=stars,
        c=comment,
    )


def test_profile_shows_public_facts_and_never_the_phone(client):
    said = make_maalem("Said Alami", phone="+212661234567")
    sql("INSERT INTO maalem_trades (maalem_id, trade_id) VALUES (:m, 'electrician')", m=said)
    for stars, comment in ((5, "Très bien"), (4, ""), (5, "Rapide"), (4, "Propre")):
        rate(client, said, stars, comment)

    response = client.get(f"/api/v1/maalems/{said}", headers=headers(make_user()))
    assert response.status_code == 200
    profile = response.json()
    assert (profile["id"], profile["name"], profile["area_name"]) == (said, "Said", "Agadir")
    assert (profile["rating"], profile["ratings_count"], profile["jobs_done"]) == (4.5, 4, 4)
    assert sorted(profile["trade_ids"]) == ["electrician", "plumber"]
    # newest first, only the ones with words, and only the first name of the author
    assert [r["comment"] for r in profile["reviews"]] == ["Propre", "Rapide", "Très bien"]
    assert {r["author_name"] for r in profile["reviews"]} == {"Omar"}
    for private in ("phone", "+212", "Alami", "Benali", "email"):
        assert private not in response.text


def test_a_new_maalem_has_no_rating(client):
    profile = client.get(f"/api/v1/maalems/{make_maalem()}", headers=headers(make_user())).json()
    assert (profile["rating"], profile["ratings_count"], profile["jobs_done"]) == (None, 0, 0)
    assert profile["reviews"] == []


def test_profile_needs_a_login(client):
    response = client.get(f"/api/v1/maalems/{make_maalem()}")
    assert (response.status_code, response.json()) == (401, {"error": "not_signed_in"})


@pytest.mark.parametrize("status", ["pending", "refused", "suspended"])
def test_a_maalem_who_is_not_approved_is_not_shown(client, status):
    maalem = make_maalem(status=status)
    assert client.get(f"/api/v1/maalems/{maalem}", headers=headers(make_user())).status_code == 404


def test_customers_and_unknown_ids_are_not_found(client):
    customer = make_user()
    for id_ in (customer, 999_999, 0, -1, 2**70):
        response = client.get(f"/api/v1/maalems/{id_}", headers=headers(customer))
        assert (response.status_code, response.json()) == (404, {"error": "not_found"}), id_
