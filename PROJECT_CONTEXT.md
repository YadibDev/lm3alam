# Project Context: Website Application

> Status: Google OIDC sign-in and PostgreSQL-backed server sessions are implemented on the agreed infrastructure stack.

## 1. Project overview

We are building a website application with a modern Angular frontend, a Python FastAPI backend, and a PostgreSQL relational database. Users sign in with Google OIDC; FastAPI persists linked users and revocable server sessions.

Keep the Docker Compose setup small and understandable. Do not add extra services without a real requirement.

## 2. Agreed technology stack

| Area | Technology | Responsibility |
|---|---|---|
| Frontend | Modern Angular | Browser user interface |
| Frontend language | TypeScript | Angular application code |
| Backend | FastAPI (Python) | REST API and application logic |
| Database | PostgreSQL 17 | Persistent relational data |
| ORM | SQLAlchemy 2.x | Maps Python classes to database tables and runs queries |
| PostgreSQL driver | Psycopg 3 | Connects SQLAlchemy to PostgreSQL |
| Migrations | Alembic | Tracks and applies database schema changes |
| Web server / reverse proxy | Nginx | Serves Angular static files and proxies API requests |
| Containers | Docker | Packages services and dependencies |
| Orchestration | Docker Compose | Runs and connects containers |

### Database access flow

`FastAPI → SQLAlchemy 2.x → Psycopg 3 → PostgreSQL`

Use SQLAlchemy's modern typed declarative mapping style. Use Alembic revisions for schema changes rather than relying on `create_all()` as the long-term migration strategy.

## 3. Infrastructure architecture

The initial Compose setup has three services:

1. `nginx`: the only public entry point. Serves the compiled Angular application and forwards `/api/` requests to FastAPI.
2. `backend`: FastAPI application listening on port `8000` inside the private Docker network.
3. `db`: PostgreSQL listening on port `5432` inside the private Docker network.

### Request flow

```text
Browser
  |
  | HTTPS :8443 (local development)
  v
Nginx
  |-- /       -> Angular static files
  |
  |-- /api/   -> backend:8000
                    |
                    v
                SQLAlchemy
                    |
                    v
                 Psycopg
                    |
                    v
               db:5432
```

Only Nginx is published to the host by default. PostgreSQL and FastAPI are not directly exposed. All services communicate over the Compose network `app_network`.

## 4. Repository structure

```text
project/
├── frontend/                 # Generated Angular project
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py
│   │   ├── auth/
│   │   ├── models/
│   │   └── database.py
│   ├── alembic/
│   ├── tests/
│   ├── requirements.txt
│   └── Dockerfile
├── nginx/
│   ├── Dockerfile
│   └── default.conf
├── .env                      # Local secrets; do not commit
├── .env.example
├── .gitignore
├── compose.yaml
└── PROJECT_CONTEXT.md
```

## 5. Environment variables

Copy `.env.example` to `.env` and replace the sample password.

- `POSTGRES_DB`: database name.
- `POSTGRES_USER`: database username.
- `POSTGRES_PASSWORD`: local database password.
- `DATABASE_URL`: SQLAlchemy connection URL.
- `HTTP_PORT`: host port mapped to Nginx (default `8080`).
- `HTTPS_PORT`: local TLS host port (default `8443`).
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: Google OAuth client credentials, supplied only to FastAPI.
- `GOOGLE_REDIRECT_URI`: registered OAuth callback URL. Local development uses `https://localhost:8443/api/auth/google/callback`; production uses `https://<production-domain>/api/auth/google/callback`.
- `AUTH_SESSION_SECRET`: at least 32 random bytes for signing the transient OAuth state cookie.
- `AUTH_SESSION_DAYS`: server session lifetime in days (default `7`).

Connection URL format:

`postgresql+psycopg://USER:PASSWORD@db:5432/DATABASE`

The hostname `db` is the Compose service name and is resolvable from other containers on `app_network`. If the password contains URL-reserved characters, URL-encode it in `DATABASE_URL`.

Never commit `.env` or real secrets.

## 6. Docker and persistence

- PostgreSQL data is stored in the named volume `postgres_data`.
- `db` has a `pg_isready` health check.
- `backend` waits until the database is healthy before starting.
- Backend source is bind-mounted for local development and Uvicorn runs with `--reload`.
- Nginx serves the compiled Angular files and proxies `/api/` to `backend:8000`.
- Google credentials and auth secrets are passed only to the backend container; they are not build arguments or browser configuration.
- Run Alembic migrations with `make migrate` after the development stack starts.
- PostgreSQL and FastAPI have no host-published ports in the default configuration.

## 7. Backend conventions

- SQLAlchemy 2.x for ORM models and database queries.
- Psycopg 3 as PostgreSQL driver.
- Alembic for database migrations.
- FastAPI dependencies for request-scoped database sessions.
- Pydantic models for API request and response validation.
- Keep credentials in environment variables.
- Google OIDC authorization-code flow with verified email claims.
- Store only a digest of the opaque `lm3alam_session` cookie; never expose provider tokens to Angular.
- Protect logout with the session CSRF token from `GET /api/auth/csrf`.

`GET /api/health` checks the database connection. Auth endpoints are `/api/auth/google/login`, `/api/auth/google/callback`, `/api/auth/me`, `/api/auth/csrf`, `PUT /api/auth/profile`, and `POST /api/auth/logout`. FastAPI documentation is served at `/api/docs`.

## 8. First-time setup

Configure Google OAuth in the Google Cloud console and register the local callback URI `https://localhost:8443/api/auth/google/callback`. Then configure and start the containers:

```bash
cp .env.example .env
# Set the database password, Google client values, callback URI, and session secret.
make up
make migrate
docker compose ps
docker compose logs -f
```

Open:

- Website: `http://localhost:8080`
- API health check: `http://localhost:8080/api/health`
- API documentation: `http://localhost:8080/api/docs`

Stop containers without deleting database data:

```bash
docker compose down
```

**Destructive:** remove containers and the database volume:

```bash
docker compose down -v
```

## 9. Scope exclusions

Do not add these initially unless a requirement justifies them:

- Redis or Celery
- Kubernetes
- Microservices
- Separate API gateway
- Managed authentication provider (Google OIDC is integrated directly)
- Monitoring stack
- CI/CD pipeline
- Cloud-specific infrastructure

## 10. Instructions for another AI

- Treat this file as the current source of truth for agreed stack decisions.
- The frontend is **modern Angular**, not AngularJS.
- Do not change agreed technologies without explaining why and asking first.
- Keep the architecture small and suitable for a single web application.
- Do not expose PostgreSQL or FastAPI publicly by default.
- Never hardcode or commit secrets.
- Explain commands that can delete persistent data.
- The authentication behavior is documented in `docs/superpowers/specs/2026-12-22-google-auth-design.md`; no roles or application permissions are included.
- Update this document when a stack or infrastructure decision is finalized.

## 11. Official documentation

- Angular: https://angular.dev/
- FastAPI: https://fastapi.tiangolo.com/
- SQLAlchemy 2.x: https://docs.sqlalchemy.org/en/20/
- Psycopg 3: https://www.psycopg.org/psycopg3/docs/
- Alembic: https://alembic.sqlalchemy.org/
- PostgreSQL: https://www.postgresql.org/docs/
- Docker Compose: https://docs.docker.com/compose/
- Nginx: https://nginx.org/en/docs/


## 12. Makefile shortcuts

A root `Makefile` provides common commands. Run `make help` to list them.

| Command | Purpose |
|---|---|
| `make setup` | Create `.env` from `.env.example` if missing |
| `make up` | Build and start all services |
| `make down` | Stop containers but preserve the database volume |
| `make ps` | Show container status |
| `make logs` | Follow all service logs |
| `make logs-backend` | Follow FastAPI logs |
| `make test-api` | Call the API health endpoint |
| `make shell-backend` | Open a backend shell |
| `make shell-db` | Open a PostgreSQL `psql` shell |
| `make migrate` | Apply Alembic migrations (after Alembic initialization) |
| `make migration message="..."` | Generate a migration (after Alembic initialization) |
| `make clean` | Destructively delete containers and the PostgreSQL volume |

Requirements: GNU Make, Docker Compose v2, and `curl` for `make test-api`. The migration shortcuts require Alembic to be initialized and configured first.



## 13. HTTPS and deployment modes

### Development

- `compose.yaml` is the default development configuration.
- Nginx redirects HTTP to HTTPS.
- `make up` first creates a self-signed localhost certificate with OpenSSL if needed.
- Development certificate files are stored under `nginx/certs/` and ignored by Git.
- Browse `https://localhost:8443`.
- A browser trust warning is expected because the certificate is self-signed. This certificate is for local testing only.

### Production

Use `compose.prod.yaml` as a Compose override. It:
- Disables the backend source bind mount and Uvicorn auto-reload.
- Replaces the development Nginx config with `nginx/production.conf`.
- Publishes ports 80 and 443 by default.
- Mounts a trusted certificate directory read-only.

Production certificate files must be:

```text
certs/fullchain.pem
certs/privkey.pem
```

Create `.env.production` with production-specific database credentials, `HTTP_PORT=80`, `HTTPS_PORT=443`, and `TLS_CERT_DIR=./certs`. Set `GOOGLE_REDIRECT_URI` to `https://<production-domain>/api/auth/google/callback` and register that exact URI on the production Google OAuth client. Use production-only Google client credentials and a unique `AUTH_SESSION_SECRET` of at least 32 random bytes. Do not commit this file or private keys.

Commands:

```bash
make up-prod
docker compose --env-file .env.production -f compose.yaml -f compose.prod.yaml exec backend alembic upgrade head
make logs-prod
make down-prod
```

The production domain's DNS must point to the deployment host and inbound ports 80/443 must be reachable. Obtain and renew certificates through a trusted CA (for example, Let's Encrypt); certificate issuance/renewal is not automated by this starter.

