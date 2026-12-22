# Website infrastructure starter

## 1. Generate the Angular frontend

Run from this directory:

```bash
npx @angular/cli new frontend --routing --style=css --skip-git --skip-tests --ssr=false
```

The Nginx image expects Angular's default application-builder output at `frontend/dist/frontend/browser`.

## 2. Configure and start

```bash
cp .env.example .env
# Edit .env and set a non-placeholder password.
docker compose up --build -d
```

Open http://localhost:8080, API health at http://localhost:8080/api/health, and API docs at http://localhost:8080/api/docs.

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

The `migration` and `migrate` targets become usable after Alembic has been initialized and configured for the project's SQLAlchemy metadata.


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

Production uses `compose.prod.yaml` as an override. It disables the backend source bind mount and Uvicorn auto-reload, uses `nginx/production.conf`, and expects a trusted TLS certificate pair:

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
```

Place a certificate issued for your real domain in `certs/fullchain.pem` and its private key in `certs/privkey.pem`. Do not use the development self-signed certificate. Ensure DNS points to the host and ports 80/443 are reachable.

Start and stop production mode with:

```bash
make up-prod
make logs-prod
make down-prod
```

The same base Compose file is reused; the override changes only deployment-specific behavior. For production, also use a proper secret manager, backups, pinned image versions, and a deployment-specific security review.
