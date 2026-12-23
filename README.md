# Website infrastructure starter

## 1. Frontend

The Angular application is already present in `frontend/`. The Nginx image builds it and serves Angular's application-builder output:

```bash
cd frontend
npm ci
npm run build
```

The generated browser assets are copied from `frontend/dist/frontend/browser` into the Nginx image.

## 2. Configure and start

```bash
cp .env.example .env
# Set a unique database password and the Google OAuth values described below.
make up
make migrate
```

Open https://localhost:8443. The local certificate is self-signed. API health and docs are at `/api/health` and `/api/docs`.

## Google sign-in configuration

Create a Google OAuth client for a Web application. Register this exact authorized redirect URI for local development:

```text
https://localhost:8443/api/auth/google/callback
```

Set these values in the untracked `.env` file before starting the services:

```env
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_REDIRECT_URI=https://localhost:8443/api/auth/google/callback
AUTH_SESSION_SECRET=replace_with_at_least_32_random_bytes
AUTH_SESSION_DAYS=7
```

Generate a unique `AUTH_SESSION_SECRET` with a password manager or a cryptographically secure random generator. Keep Google credentials and the session secret in environment configuration only; Compose passes them to FastAPI and does not include them in the Angular build or browser assets.

The browser signs in at `/login` with Google, or with an email and a password (`/register` makes the account; `POST /api/auth/register` and `/api/auth/login`, scrypt hashes, 10 tries per 15 minutes). The email is not verified and there is no password reset yet: both need a mail service. An email belongs to one account, Google or password. After the first sign-in, `/welcome` asks once for the name, phone and language (saved with `PUT /api/auth/profile`, not verified yet), then `/account` shows the profile, the jobs and the settings (name, phone, language). FastAPI stores Google-linked users and revocable server sessions in PostgreSQL. The `lm3alam_session` cookie is HttpOnly, Secure, and SameSite=Lax. `/api/auth/me` reports the current user, `/api/auth/csrf` provides the token required for logout, and `POST /api/auth/logout` revokes the session.

## Useful commands

```bash
docker compose ps
docker compose logs -f
docker compose down
```

`docker compose down -v` deletes the local PostgreSQL data volume. Use it only when you intentionally want to erase the database.

See `PROJECT_CONTEXT.md` for the architecture and stack decisions.


## Makefile shortcuts

Use `make help` to list all available commands.

```bash
make setup                         # Create .env if missing
make up                            # Build and start all containers
make down                          # Stop containers, keep database data
make ps                            # Show container status
make logs                          # Follow all service logs
make logs-backend                  # Follow FastAPI logs
make test-api                      # Test FastAPI + database health
make shell-backend                 # Open backend shell
make shell-db                      # Open psql
make migrate                       # Apply Alembic migrations
make migration message="create users table"  # Generate a migration
make clean                         # DESTRUCTIVE: delete containers and database volume
```

**Requirements:** GNU Make and Docker Compose v2 must be installed on the host. The `test-api` target also requires `curl`.

The development backend applies the migrations each time it starts; `make migrate` runs them by hand.


## HTTPS and deployment modes

### Development mode (default)

```bash
make setup
make up
```

The first `make up` generates a self-signed certificate for `localhost` using OpenSSL if one does not already exist. Open:

- https://localhost:8443
- https://localhost:8443/api/health
- https://localhost:8443/api/docs

`make test-api` checks the health endpoint with `curl --insecure` because the local certificate is self-signed.

Your browser will warn that the certificate is self-signed. This is expected for local development; do not use this certificate in production.

### Production mode

Production uses `compose.prod.yaml` as an override. It runs the backend code from the image (no source bind mount, no Uvicorn auto-reload), applies the Alembic migrations at each start, keeps uploaded photos and voice messages in the `media_data` volume, uses `nginx/production.conf`, and expects a trusted TLS certificate pair:

```text
certs/
├── fullchain.pem
└── privkey.pem
```

Create `.env.production` (do not commit it), containing production values, for example:

```env
POSTGRES_DB=website_db
POSTGRES_USER=website_user
POSTGRES_PASSWORD=use_a_long_unique_secret
DATABASE_URL=postgresql+psycopg://website_user:URL_ENCODED_PASSWORD@db:5432/website_db
HTTP_PORT=80
HTTPS_PORT=443
TLS_CERT_DIR=./certs
GOOGLE_CLIENT_ID=your_production_google_client_id
GOOGLE_CLIENT_SECRET=your_production_google_client_secret
GOOGLE_REDIRECT_URI=https://<production-domain>/api/auth/google/callback
AUTH_SESSION_SECRET=unique_production_secret_of_at_least_32_bytes
AUTH_SESSION_DAYS=7
```

Replace `<production-domain>` with the deployed HTTPS hostname, and register the matching `https://<production-domain>/api/auth/google/callback` URI on the production Google OAuth client. Local and production should use their own OAuth client credentials and session secrets. Place a certificate issued for your real domain in `certs/fullchain.pem` and its private key in `certs/privkey.pem`. Do not use the development self-signed certificate. Ensure DNS points to the host and ports 80/443 are reachable.

Start and stop production mode with:

```bash
make up-prod
make logs-prod
make down-prod
```

The same base Compose file is reused; the override changes only deployment-specific behavior. For production, also use a proper secret manager, backups (the `postgres_data` and `media_data` volumes), pinned image versions, and a deployment-specific security review.
