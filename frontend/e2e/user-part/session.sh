#!/usr/bin/env bash
# A session of a test person on the browser-test database, as JSON (backend/scripts/test_session.py).
set -euo pipefail
cd "$(dirname "$0")/../../../backend"
set -a
# shellcheck disable=SC1091
source .env
set +a
export DATABASE_URL="$E2E_DATABASE_URL" APP_ENV=dev
exec .venv/bin/python scripts/test_session.py "$@"
