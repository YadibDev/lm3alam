"""Test setup of the user part. Runs against a real PostgreSQL database.

Set TEST_DATABASE_URL (for example in backend/.env) to a database whose name
contains "test". It is emptied and migrated at the start of the run (fixtures.py).
Without it these tests are skipped, so `make test` still runs the other tests.
"""

import os
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(BACKEND))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(BACKEND / ".env", override=False)

TEST_URL = os.environ.get("TEST_DATABASE_URL", "")
if TEST_URL:
    from .fixtures import *  # noqa: E402, F403 (the database, the app and its client)
else:

    def pytest_collection_modifyitems(config, items):
        """No test database (for example `make test` in a container): skip these tests, run the others."""
        skip = pytest.mark.skip(reason="the user part's tests need TEST_DATABASE_URL (a PostgreSQL test database)")
        for item in items:
            if Path(item.path).parent == Path(__file__).parent:
                item.add_marker(skip)
