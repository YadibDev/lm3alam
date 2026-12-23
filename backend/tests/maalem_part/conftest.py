"""The same test database, app and client as the user part's tests."""

from pathlib import Path

import pytest

from ..user_part.conftest import TEST_URL

if TEST_URL:
    from ..user_part.fixtures import *  # noqa: F403
else:

    def pytest_collection_modifyitems(config, items):
        skip = pytest.mark.skip(reason="the maalem side's tests need TEST_DATABASE_URL (a PostgreSQL test database)")
        for item in items:
            if Path(item.path).parent == Path(__file__).parent:
                item.add_marker(skip)
