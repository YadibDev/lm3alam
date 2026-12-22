#!/usr/bin/env bash
# The maalem side (STAND-IN for person 2) on the browser-test database.
set -euo pipefail
cd "$(dirname "$0")/../../../backend"
set -a
# shellcheck disable=SC1091
source .env
set +a
export DATABASE_URL="$E2E_DATABASE_URL" APP_ENV=dev
exec .venv/bin/python scripts/fake_maalem.py "$@"
