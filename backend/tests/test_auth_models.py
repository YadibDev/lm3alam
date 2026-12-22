import os

os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")

from app.database import Base
from app.models.session import Session
from app.models.user import User


def test_user_identity_and_email_are_unique():
    users = Base.metadata.tables["users"]

    assert users.c.google_subject.unique is True
    assert users.c.email.unique is True


def test_session_has_user_foreign_key_and_revocation_timestamp():
    sessions = Base.metadata.tables["sessions"]

    assert any(
        foreign_key.target_fullname == "users.id"
        for foreign_key in sessions.c.user_id.foreign_keys
    )
    assert sessions.c.revoked_at.nullable is True


def test_session_cleanup_indexes_are_declared():
    sessions = Base.metadata.tables["sessions"]
    index_names = {index.name for index in sessions.indexes}

    assert "ix_sessions_user_id" in index_names
    assert "ix_sessions_expires_at_active" in index_names
    assert "ix_sessions_revoked_at" in index_names
