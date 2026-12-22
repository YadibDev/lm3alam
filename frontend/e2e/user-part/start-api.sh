#!/usr/bin/env bash
# The server for the browser tests: its own database (E2E_DATABASE_URL in backend/.env),
# emptied and filled with the stand-in data at each run, on port 8100.
set -euo pipefail
cd "$(dirname "$0")/../../../backend"
set -a
# shellcheck disable=SC1091
source .env
set +a
case "${E2E_DATABASE_URL:-}" in
  *e2e*) ;;
  *) echo "Set E2E_DATABASE_URL in backend/.env (its name must contain e2e: it is emptied)." >&2; exit 1 ;;
esac
export DATABASE_URL="$E2E_DATABASE_URL" APP_ENV=dev MEDIA_DIR=var/media-e2e
.venv/bin/alembic upgrade head
.venv/bin/python scripts/seed_dev.py --reset
exec .venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8100
