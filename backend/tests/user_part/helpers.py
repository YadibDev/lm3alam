"""Small builders for the tests: people, maalems, jobs, offers, final prices."""

import io
import itertools
from datetime import datetime, timedelta, timezone

from PIL import Image
from sqlalchemy import text
from starlette.responses import Response

from app.auth.sessions import create_session
from app.database import SessionLocal
from app.models.user import User
from app.user_part.geo import LatLng

HOME = LatLng(30.4116, -9.5640)  # Hay Mohammadi, Agadir
_phones = itertools.count(1)


def next_phone() -> str:
    return f"+2126{next(_phones):08d}"


def now() -> datetime:
    return datetime.now(timezone.utc)


def sql(query: str, **params):
    with SessionLocal() as db:
        result = db.execute(text(query), params)
        rows = result.mappings().all() if result.returns_rows else None
        db.commit()
        return rows


def one(query: str, **params):
    rows = sql(query, **params)
    return rows[0] if rows else None


def make_user(name: str = "Fatima Zahra", phone: str | None = None) -> int:
    return one(
        "INSERT INTO users (full_name, phone) VALUES (:n, :p) RETURNING id", n=name, p=phone
    )["id"]


def make_maalem(
    name: str = "Said",
    trade: str = "plumber",
    at: LatLng = HOME,
    status: str = "approved",
    switched_on: bool = True,
    phone: str | None = None,
) -> int:
    maalem_id = make_user(name, phone or next_phone())
    until = now() + (timedelta(hours=8) if switched_on else -timedelta(hours=1))
    sql(
        "INSERT INTO maalems (user_id, status, base_point, last_point, last_point_at, available_until)"
        " VALUES (:id, :s, :p, :p, now(), :u)",
        id=maalem_id,
        s=status,
        p=at,
        u=until,
    )
    sql("INSERT INTO maalem_trades (maalem_id, trade_id) VALUES (:id, :t)", id=maalem_id, t=trade)
    return maalem_id


def headers(user_id: int) -> dict:
    """Signs the user in: the session cookie and its CSRF token (nothing for an unknown user)."""
    response = Response()
    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is None:
            return {}
        csrf_token = create_session(db, user, response).csrf_token
        db.commit()
    cookie = response.headers["set-cookie"].split(";")[0]
    return {"Cookie": cookie, "X-CSRF-Token": csrf_token}


def job_body(**changes) -> dict:
    body = {
        "trade_id": "plumber",
        "problem_type_id": "leak",
        "description": "",
        "media_ids": [],
        "lat": HOME.lat,
        "lng": HOME.lng,
        "address_note": "Rue 12, 2e étage",
        "customer_price": 150,
    }
    body.update(changes)
    return body


def send_job(client, user_id: int, **changes) -> dict:
    response = client.post("/api/v1/jobs", json=job_body(**changes), headers=headers(user_id))
    assert response.status_code == 201, response.text
    return response.json()


def make_offer(job_id: int, maalem_id: int, kind: str = "fixed", amount: int = 180, parts: bool = True, eta: int = 10) -> int:
    return one(
        "INSERT INTO offers (job_id, maalem_id, kind, amount, parts_included, eta_minutes, note, status)"
        " VALUES (:j, :m, :k, :a, :p, :e, '', 'sent') RETURNING id",
        j=job_id,
        m=maalem_id,
        k=kind,
        a=amount,
        p=parts,
        e=eta,
    )["id"]


def make_price_change(job_id: int, amount: int = 250, parts: bool = True, reason: str = "Le tuyau est cassé.") -> int:
    return one(
        "INSERT INTO price_changes (job_id, amount, parts_included, reason, status)"
        " VALUES (:j, :a, :p, :r, 'pending') RETURNING id",
        j=job_id,
        a=amount,
        p=parts,
        r=reason,
    )["id"]


def set_status(job_id: int, status: str, **columns) -> None:
    sets = ", ".join(["status = :status"] + [f"{k} = :{k}" for k in columns])
    sql(f"UPDATE jobs SET {sets} WHERE id = :id", status=status, id=job_id, **columns)


def job_row(job_id: int):
    return one("SELECT * FROM jobs WHERE id = :id", id=job_id)


def offer_status(offer_id: int) -> str:
    return one("SELECT status FROM offers WHERE id = :id", id=offer_id)["status"]


def events(job_id: int) -> list[str]:
    return [r["kind"] for r in sql("SELECT kind FROM job_events WHERE job_id = :j ORDER BY id", j=job_id)]


def accept(client, user_id: int, offer_id: int, amount: int):
    return client.post(f"/api/v1/offers/{offer_id}/accept", json={"amount": amount}, headers=headers(user_id))


def assigned_job(client, offer_kind: str = "fixed", amount: int = 180) -> tuple[int, int, int, int]:
    """A customer, a maalem, and a job where the maalem's offer is accepted."""
    customer = make_user("Fatima Zahra")
    maalem = make_maalem("Said")
    job = send_job(client, customer)
    offer = make_offer(job["id"], maalem, kind=offer_kind, amount=amount, parts=offer_kind == "fixed")
    response = accept(client, customer, offer, amount)
    assert response.status_code == 200, response.text
    return customer, maalem, job["id"], offer


def tiny_jpeg() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (8, 8), (30, 70, 184)).save(buffer, "JPEG")
    return buffer.getvalue()


def upload_photo(client, user_id: int) -> int:
    response = client.post(
        "/api/v1/uploads",
        data={"kind": "photo"},
        files={"file": ("p.jpg", tiny_jpeg(), "image/jpeg")},
        headers=headers(user_id),
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def get_job(client, user_id: int, job_id: int) -> dict:
    response = client.get(f"/api/v1/jobs/{job_id}", headers=headers(user_id))
    assert response.status_code == 200, response.text
    return response.json()
