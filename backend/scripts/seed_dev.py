"""STAND-IN test data: customers, maalems, past jobs and ratings.

Only for APP_ENV=dev. The names and portraits come from design/people.

    python scripts/seed_dev.py            # add the data if it is missing
    python scripts/seed_dev.py --reset    # empty the job and user tables first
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

from app.database import SessionLocal  # noqa: E402
from app.user_part.geo import LatLng  # noqa: E402

CUSTOMERS = [
    # full name, phone, photo key
    ("Fatima Zahra", "+212600000101", "people/fatima.svg"),
    ("Omar Benali", "+212600000102", None),
    ("Nadia Amrani", "+212600000103", None),
    ("Karima Idrissi", "+212600000104", None),
]

# name, phone, photo, trade, (lat, lng), ratings {stars: count}, extra closed jobs without rating
MAALEMS = [
    ("Youssef", "+212661000201", "people/youssef.svg", "plumber", (30.4101, -9.5560), {5: 57, 4: 6}, 0),
    ("Said", "+212661234567", "people/said.svg", "plumber", (30.4189, -9.5701), {5: 34, 4: 6, 3: 1}, 16),
    ("Hassan", "+212661000203", "people/hassan.svg", "plumber", (30.4005, -9.5622), {5: 11, 4: 7}, 2),
    ("Brahim", "+212661000204", None, "plumber", (30.4150, -9.5800), {5: 3, 4: 1}, 0),
    ("Mustapha", "+212661000205", None, "plumber", (30.4230, -9.5650), {4: 2}, 0),
    ("Rachid", "+212661000206", None, "plumber", (30.4020, -9.5480), {}, 0),
    ("Khalid", "+212661000207", None, "plumber", (30.4300, -9.5900), {5: 5}, 0),
    ("Abdellah", "+212661000208", None, "plumber", (30.3950, -9.5700), {}, 0),
    ("Hamid", "+212661000209", None, "plumber", (30.4120, -9.5400), {5: 2, 4: 2}, 0),
    ("Lahcen", "+212661000210", None, "plumber", (30.4260, -9.5550), {}, 0),
    ("Mohamed", "+212661000211", None, "plumber", (30.4060, -9.5850), {4: 4}, 0),
    ("Aziz", "+212661000212", None, "plumber", (30.4180, -9.5500), {}, 0),
    ("Karim", "+212661000301", None, "electrician", (30.4110, -9.5620), {5: 20, 4: 3}, 0),
    ("Jamal", "+212661000302", None, "electrician", (30.4170, -9.5750), {5: 6}, 0),
    ("Hicham", "+212661000303", None, "electrician", (30.4040, -9.5530), {}, 0),
    ("Tarik", "+212661000304", None, "electrician", (30.4210, -9.5600), {4: 5}, 0),
    ("Nabil", "+212661000305", None, "electrician", (30.3990, -9.5650), {}, 0),
    ("Samir", "+212661000306", None, "electrician", (30.4250, -9.5800), {5: 3}, 0),
    ("Adil", "+212661000307", None, "electrician", (30.4080, -9.5450), {}, 0),
    ("Yassine", "+212661000308", None, "electrician", (30.4140, -9.5900), {5: 1}, 0),
    ("Ayoub", "+212661000309", None, "electrician", (30.4190, -9.5520), {}, 0),
    ("Driss", "+212661000401", None, "carpenter", (30.4130, -9.5680), {5: 9, 4: 2}, 0),
    ("Mehdi", "+212661000402", None, "carpenter", (30.4070, -9.5580), {}, 0),
    ("Zakaria", "+212661000403", None, "carpenter", (30.4220, -9.5720), {4: 3}, 0),
    ("Anas", "+212661000404", None, "carpenter", (30.4000, -9.5500), {}, 0),
    ("Ilyas", "+212661000405", None, "carpenter", (30.4280, -9.5620), {5: 2}, 0),
    ("Hamza", "+212661000406", None, "carpenter", (30.4160, -9.5850), {}, 0),
]

# Two comments shown on Said's profile, with the dates of the design.
SAID_COMMENTS = [
    (5, "Il a expliqué le prix avant de commencer.", "Nadia Amrani", datetime(2026, 12, 12, 10, 0, tzinfo=timezone.utc)),
    (3, "Bon travail, mais arrivé en retard.", "Omar Benali", datetime(2026, 11, 24, 16, 0, tzinfo=timezone.utc)),
]

TABLES = "job_events, ratings, job_media, job_media_files, price_changes, offers, jobs, maalem_trades, maalems, users"


def reset(db) -> None:
    db.execute(text(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE"))
    db.commit()


def seed(db) -> None:
    if db.execute(text("SELECT count(*) FROM users")).scalar_one() > 0:
        print("users already exist: nothing to do (use --reset)")
        return
    now = datetime.now(timezone.utc)
    ids: dict[str, int] = {}
    for name, phone, photo in CUSTOMERS:
        ids[name] = db.execute(
            text("INSERT INTO users (full_name, phone, photo_key) VALUES (:n, :p, :k) RETURNING id"),
            {"n": name, "p": phone, "k": photo},
        ).scalar_one()

    raters = [ids["Omar Benali"], ids["Nadia Amrani"], ids["Karima Idrissi"]]
    for name, phone, photo, trade, (lat, lng), plan, extra in MAALEMS:
        maalem_id = db.execute(
            text("INSERT INTO users (full_name, phone, photo_key) VALUES (:n, :p, :k) RETURNING id"),
            {"n": name, "p": phone, "k": photo},
        ).scalar_one()
        ids[name] = maalem_id
        point = LatLng(lat, lng)
        db.execute(
            text(
                "INSERT INTO maalems (user_id, status, base_point, last_point, last_point_at, available_until)"
                " VALUES (:id, 'approved', :p, :p, :now, :until)"
            ),
            {"id": maalem_id, "p": point, "now": now, "until": now + timedelta(days=365)},
        )
        db.execute(text("INSERT INTO maalem_trades (maalem_id, trade_id) VALUES (:id, :t)"), {"id": maalem_id, "t": trade})

        stars_list = [s for s, n in sorted(plan.items(), reverse=True) for _ in range(n)]
        comments = SAID_COMMENTS if name == "Said" else []
        problem = {"plumber": "leak", "electrician": "no_power", "carpenter": "door"}[trade]
        for i in range(len(stars_list) + extra):
            when = now - timedelta(days=10 + i * 2)
            customer = raters[i % len(raters)]
            job_id = db.execute(
                text(
                    """
                    INSERT INTO jobs (customer_id, maalem_id, trade_id, problem_type_id, area_name, point,
                                      status, customer_price, agreed_price, amount_paid, result,
                                      created_at, expires_at, accepted_at, arrives_at, finished_at)
                    VALUES (:c, :m, :t, :pt, 'Agadir', :p, 'closed', 150, 150, 150, 'repaired',
                            :when, :when, :when, :when, :when)
                    RETURNING id
                    """
                ),
                {"c": customer, "m": maalem_id, "t": trade, "pt": problem, "p": point, "when": when},
            ).scalar_one()
            if i < len(stars_list):
                stars, comment, rated_at = stars_list[i], "", when
                for c_stars, c_text, c_author, c_when in comments:
                    if c_stars == stars:
                        stars, comment, rated_at, customer = c_stars, c_text, c_when, ids[c_author]
                        db.execute(text("UPDATE jobs SET customer_id = :c WHERE id = :j"), {"c": customer, "j": job_id})
                        comments = [c for c in comments if c[1] != c_text]
                        break
                db.execute(
                    text(
                        "INSERT INTO ratings (job_id, from_user, to_user, stars, comment, created_at)"
                        " VALUES (:j, :f, :t, :s, :c, :w)"
                    ),
                    {"j": job_id, "f": customer, "t": maalem_id, "s": stars, "c": comment, "w": rated_at},
                )
            db.execute(
                text("INSERT INTO job_events (job_id, actor_id, kind, data, created_at) VALUES (:j, NULL, 'closed', '{}', :w)"),
                {"j": job_id, "w": when},
            )
    db.commit()
    print(f"seeded {len(CUSTOMERS)} customers and {len(MAALEMS)} maalems; Fatima is user {ids['Fatima Zahra']}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reset", action="store_true", help="empty the job and user tables first")
    args = parser.parse_args()
    if os.environ.get("APP_ENV", "").lower() != "dev":
        sys.exit("seed_dev.py runs only with APP_ENV=dev")
    with SessionLocal() as db:
        if args.reset:
            reset(db)
        seed(db)


if __name__ == "__main__":
    main()
