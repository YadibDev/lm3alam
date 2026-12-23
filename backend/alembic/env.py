"""Alembic environment. Reads the database URL from DATABASE_URL.

Tests can pass another URL with `config.attributes["url"]`.
"""

import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import create_engine, pool

config = context.config

if config.config_file_name is not None and config.attributes.get("configure_logger", True):
    fileConfig(config.config_file_name)

# Import the models so `alembic revision --autogenerate` can see them.
from app.database import Base  # noqa: E402
import app.models  # noqa: E402,F401
import app.user_part.models  # noqa: E402,F401
import app.maalem_part.models  # noqa: E402,F401

target_metadata = Base.metadata


def include_object(obj, name, type_, reflected, compare_to):
    """Autogenerate must never drop what no model describes: the stand-in
    tables, and the partial indexes and checks written in SQL."""
    if reflected and compare_to is None:
        return False
    return True


def _url() -> str:
    return config.attributes.get("url") or os.environ["DATABASE_URL"]


def run_migrations_offline() -> None:
    context.configure(
        url=_url(), target_metadata=target_metadata, literal_binds=True, include_object=include_object
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(_url(), poolclass=pool.NullPool)
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, include_object=include_object)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
