"""STAND-IN for person 2: plays the maalem side, straight in the database.

    python scripts/fake_maalem.py offers 12          Youssef 180 DH fixed with parts in 10 min,
                                                     Said 50 DH visit in 15 min,
                                                     Hassan 150 DH fixed without parts in 25 min
    python scripts/fake_maalem.py arrive 12          the chosen maalem is there
    python scripts/fake_maalem.py price 12 250       he sends a final price (with parts)
    python scripts/fake_maalem.py start 12           the work starts
    python scripts/fake_maalem.py finish 12          the work is finished

For the problem cases:
    python scripts/fake_maalem.py take 12 said       Said takes another job: his offer is withdrawn
    python scripts/fake_maalem.py reprice 12 said 70 Said changes his offer to 70 DH
    python scripts/fake_maalem.py late 12 [21]       the chosen maalem should have come 21 minutes ago
    python scripts/fake_maalem.py cancel 12          the chosen maalem cancels: the job opens again
    python scripts/fake_maalem.py age 12 6           the job was sent 6 minutes earlier
    python scripts/fake_maalem.py expire 12          the job reaches its end time now
    python scripts/fake_maalem.py show 12            print the job
"""

import argparse
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

try:  # backend/.env when run outside Docker; Docker gives the values itself
    from dotenv import load_dotenv

    load_dotenv(BACKEND / ".env", override=False)
except ImportError:
    pass

from sqlalchemy import text  # noqa: E402

import app.maalem_part.notifications  # noqa: E402,F401  (so these actions notify too)
from app.database import SessionLocal  # noqa: E402
from app.user_part.events import add_event  # noqa: E402
from app.user_part.jobs import maalem_cancels  # noqa: E402

REASON = "Le tuyau sous l’évier est cassé. Je dois le remplacer."

# name, kind, amount, parts included, minutes to arrive
THREE_OFFERS = [
    ("Youssef", "fixed", 180, True, 10),
    ("Said", "visit", 50, False, 15),
    ("Hassan", "fixed", 150, False, 25),
]


def fail(message: str) -> None:
    sys.exit(f"fake_maalem: {message}")


def get_job(db, job_id: int):
    job = db.execute(text("SELECT * FROM jobs WHERE id = :id"), {"id": job_id}).mappings().first()
    if job is None:
        fail(f"no job {job_id}")
    return job


def maalem_id_by_name(db, name: str) -> int:
    row = db.execute(
        text(
            "SELECT u.id FROM users u JOIN maalems m ON m.user_id = u.id"
            " WHERE lower(split_part(u.full_name, ' ', 1)) = lower(:n) ORDER BY u.id LIMIT 1"
        ),
        {"n": name},
    ).first()
    if row is None:
        fail(f"no maalem called {name} (run scripts/seed_dev.py)")
    return row.id


def set_status(db, job, new_status: str, allowed: tuple[str, ...], event: str, **extra) -> None:
    if job["status"] not in allowed:
        fail(f"job {job['id']} is {job['status']}, expected {' or '.join(allowed)}")
    sets = ", ".join(["status = :s"] + [f"{k} = :{k}" for k in extra])
    db.execute(text(f"UPDATE jobs SET {sets} WHERE id = :id"), {"s": new_status, "id": job["id"], **extra})
    add_event(db, job["id"], job["maalem_id"], event)
    db.commit()
    print(f"job {job['id']}: {job['status']} -> {new_status}")


def cmd_offers(db, job_id: int) -> None:
    job = get_job(db, job_id)
    if job["status"] != "open":
        fail(f"job {job_id} is {job['status']}, offers need an open job")
    for name, kind, amount, parts, eta in THREE_OFFERS:
        maalem_id = maalem_id_by_name(db, name)
        busy = db.execute(
            text("SELECT 1 FROM jobs WHERE maalem_id = :m AND status IN ('assigned', 'arrived', 'working')"),
            {"m": maalem_id},
        ).first()
        blocked = db.execute(
            text("SELECT status FROM offers WHERE job_id = :j AND maalem_id = :m AND status IN ('sent', 'cancelled')"),
            {"j": job_id, "m": maalem_id},
        ).first()
        if busy or blocked:
            print(f"  {name}: skipped ({'busy on another job' if busy else 'offer ' + blocked.status})")
            continue
        offer_id = db.execute(
            text(
                "INSERT INTO offers (job_id, maalem_id, kind, amount, parts_included, eta_minutes, note, status)"
                " VALUES (:j, :m, :k, :a, :p, :e, '', 'sent') RETURNING id"
            ),
            {"j": job_id, "m": maalem_id, "k": kind, "a": amount, "p": parts, "e": eta},
        ).scalar_one()
        add_event(db, job_id, maalem_id, "offer_sent", offer_id=offer_id, kind=kind, amount=amount)
        print(f"  {name}: offer {offer_id}, {amount} DH {kind}, {eta} min")
    db.commit()


def cmd_price(db, job_id: int, amount: int, parts: bool, reason: str) -> None:
    job = get_job(db, job_id)
    if job["status"] not in ("arrived", "working"):
        fail(f"job {job_id} is {job['status']}, a final price needs arrived or working")
    db.execute(text("UPDATE price_changes SET status = 'refused' WHERE job_id = :j AND status = 'pending'"), {"j": job_id})
    pc_id = db.execute(
        text(
            "INSERT INTO price_changes (job_id, amount, parts_included, reason, status)"
            " VALUES (:j, :a, :p, :r, 'pending') RETURNING id"
        ),
        {"j": job_id, "a": amount, "p": parts, "r": reason},
    ).scalar_one()
    add_event(db, job_id, job["maalem_id"], "price_sent", price_change_id=pc_id, amount=amount, parts_included=parts)
    db.commit()
    print(f"job {job_id}: price change {pc_id}, {amount} DH, {'with' if parts else 'without'} parts")


def cmd_start(db, job_id: int) -> None:
    job = get_job(db, job_id)
    pending = db.execute(text("SELECT 1 FROM price_changes WHERE job_id = :j AND status = 'pending'"), {"j": job_id}).first()
    if pending:
        fail("a price is waiting for the user: no work before the user accepts it")
    if job["agreed_price"] is None:
        fail("no agreed price yet (a visit needs an accepted final price)")
    set_status(db, job, "working", ("arrived",), "started")


def cmd_withdraw(db, job_id: int, name: str) -> None:
    maalem_id = maalem_id_by_name(db, name)
    row = db.execute(
        text("UPDATE offers SET status = 'withdrawn' WHERE job_id = :j AND maalem_id = :m AND status = 'sent' RETURNING id"),
        {"j": job_id, "m": maalem_id},
    ).first()
    if row is None:
        fail(f"{name} has no sent offer on job {job_id}")
    add_event(db, job_id, maalem_id, "offer_withdrawn", offer_id=row.id)
    db.commit()
    print(f"job {job_id}: offer {row.id} of {name} withdrawn")


def cmd_reprice(db, job_id: int, name: str, amount: int) -> None:
    maalem_id = maalem_id_by_name(db, name)
    row = db.execute(
        text("UPDATE offers SET amount = :a WHERE job_id = :j AND maalem_id = :m AND status = 'sent' RETURNING id"),
        {"a": amount, "j": job_id, "m": maalem_id},
    ).first()
    if row is None:
        fail(f"{name} has no sent offer on job {job_id}")
    add_event(db, job_id, maalem_id, "offer_changed", offer_id=row.id, amount=amount)
    db.commit()
    print(f"job {job_id}: offer {row.id} of {name} is now {amount} DH")


def cmd_cancel(db, job_id: int) -> None:
    job = get_job(db, job_id)
    if job["maalem_id"] is None:
        fail(f"job {job_id} has no chosen maalem")
    after = maalem_cancels(db, job_id, job["maalem_id"])
    print(f"job {job_id}: the maalem cancelled, job is now {after.status}")


def cmd_shift(db, job_id: int, column: str, minutes: int) -> None:
    db.execute(
        text(f"UPDATE jobs SET {column} = {column} - make_interval(mins => :m) WHERE id = :id"),
        {"m": minutes, "id": job_id},
    )
    db.commit()


def cmd_show(db, job_id: int) -> None:
    job = get_job(db, job_id)
    for key in ("id", "status", "customer_price", "visit_price", "agreed_price", "amount_paid", "result",
                "maalems_told", "expires_at", "arrives_at", "finished_at"):
        print(f"  {key}: {job[key]}")
    for o in db.execute(text("SELECT id, maalem_id, kind, amount, status FROM offers WHERE job_id = :j ORDER BY id"), {"j": job_id}):
        print(f"  offer {o.id}: maalem {o.maalem_id} {o.kind} {o.amount} DH {o.status}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("command")
    parser.add_argument("job", type=int)
    parser.add_argument("more", nargs="*")
    parser.add_argument("--no-parts", action="store_true", help="price without the parts")
    parser.add_argument("--reason", default=REASON)
    args = parser.parse_args()
    if os.environ.get("APP_ENV", "").lower() != "dev":
        fail("runs only with APP_ENV=dev")

    with SessionLocal() as db:
        c, job_id, more = args.command, args.job, args.more
        now = datetime.now(timezone.utc)
        if c == "offers":
            cmd_offers(db, job_id)
        elif c == "arrive":
            set_status(db, get_job(db, job_id), "arrived", ("assigned",), "arrived")
        elif c == "price":
            cmd_price(db, job_id, int(more[0]), not args.no_parts, args.reason)
        elif c == "start":
            cmd_start(db, job_id)
        elif c == "finish":
            set_status(db, get_job(db, job_id), "finished", ("working",), "finished", finished_at=now)
        elif c in ("withdraw", "take"):
            cmd_withdraw(db, job_id, more[0])
        elif c == "reprice":
            cmd_reprice(db, job_id, more[0], int(more[1]))
        elif c == "cancel":
            cmd_cancel(db, job_id)
        elif c == "late":
            minutes = int(more[0]) if more else 21
            db.execute(text("UPDATE jobs SET arrives_at = :t WHERE id = :id"), {"t": now - timedelta(minutes=minutes), "id": job_id})
            db.commit()
            print(f"job {job_id}: the maalem should have come {minutes} minutes ago")
        elif c == "age":
            minutes = int(more[0])
            cmd_shift(db, job_id, "created_at", minutes)
            cmd_shift(db, job_id, "expires_at", minutes)
            print(f"job {job_id}: sent {minutes} minutes earlier")
        elif c == "expire":
            db.execute(text("UPDATE jobs SET expires_at = :t WHERE id = :id"), {"t": now, "id": job_id})
            db.commit()
            print(f"job {job_id}: ends now")
        elif c == "show":
            cmd_show(db, job_id)
        else:
            fail(f"unknown command {c}")


if __name__ == "__main__":
    main()
