# maalem

A website to find a repair person (a "maalem") in Morocco: the user says the problem and the price,
nearby maalems send offers, the user chooses one. Four people build it in parts.

**For the user part, read `docs/user-part.md`** (the spec), then `docs/user-part-progress.md`
(what is done) and `docs/stand-ins.md` (what is fake until the other parts are ready).

## Who owns what

| Person | Part |
|---|---|
| 1 | Login (`backend/app/auth/`, `frontend/src/app/{auth,auth-frame,pages}/`), the `users` and `sessions` tables, the account page, the maalem profile page (`/maalems/:id`) |
| 2 | The maalem side: `maalems`, `maalem_trades`, `offers`, `price_changes`, live updates |
| 3 | The user side (this part): home, send a job, offers, the job page, `trades`, `problem_types`, `jobs`, `job_media`, `ratings`, `job_events` |
| 4 | Bouch3ayb, the helper that fills the same job draft as the form |

Folders of the user part: `frontend/src/app/user/`, `frontend/src/app/base/`, `frontend/src/app/texts/`,
`frontend/e2e/user-part/`, `backend/app/user_part/`, `backend/tests/user_part/`, `backend/scripts/`,
`design/`, `docs/user-part*.md`, `docs/stand-ins.md`. The infrastructure (`compose*.yaml`, `nginx/`, `Makefile`)
is shared: ask the team before changing it.

Never change another person's files or tables without asking them. Work of the user part is on the branch `user-part`.

## Stack

Angular 22 (standalone components, signals, zoneless) in `frontend/` · FastAPI + SQLAlchemy 2 + Psycopg 3 +
Alembic in `backend/` · PostgreSQL 17 · Nginx in front (`/api/` goes to FastAPI) · Docker Compose.
Node 22.22.3+ (or 24.15+) and Python 3.12+.

## Commands

Everything with Docker (HTTPS on https://localhost:8443): `make up`, `make migrate`, `make logs`, `make down` (`make help` lists all).

Without Docker, for the user part (needs `backend/.env`, copied from `backend/.env.example`):

```bash
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/alembic upgrade head && .venv/bin/python scripts/seed_dev.py   # tables + test people
.venv/bin/uvicorn app.main:app --port 8000                                # the server
.venv/bin/python -m pytest tests/user_part -q                             # server tests (empty TEST_DATABASE_URL)
.venv/bin/python scripts/fake_maalem.py --help                            # play the maalem side
```

```bash
cd frontend && npm ci
npx ng serve                                   # http://localhost:4200, /api goes to port 8000
npx ng build                                   # must end without warnings
node --test "src/app/{base,texts,user}/**/*.spec.ts"   # small unit tests (ng test runs the others)
npx playwright install chromium                # once
npx playwright test -c e2e/user-part           # browser tests (own server on 8100, website on 4300)
```

## Rules

- No passwords or keys in the code or in git: `.env` files (never committed), with a `.env.example` next to them.
- Texts the user sees are in `frontend/src/app/texts/fr.ts` and `texts/ar.ts` (same keys; pages read them through `texts/texts.ts`, which follows the chosen language); use logical CSS (`margin-inline`, `start`/`end`): in Arabic the pages turn right-to-left.
- The look comes from `design/` (pictures and plain HTML with the exact sizes): rebuild it with components, never paste the HTML.
- Every change of a table is an Alembic migration.
