"""Login with Google (person 1): completes users, adds sessions.

It builds on the users table of standin_0001, so a database that already has
jobs keeps them.

Revision ID: auth_0001
"""

import sqlalchemy as sa
from alembic import op

revision = "auth_0001"
down_revision = "user_part_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    now = sa.func.now()
    timestamp = sa.DateTime(timezone=True)
    op.add_column("users", sa.Column("google_subject", sa.String(255), unique=True))
    op.add_column("users", sa.Column("email", sa.String(320), unique=True))
    op.add_column("users", sa.Column("created_at", timestamp, server_default=now, nullable=False))
    op.add_column("users", sa.Column("updated_at", timestamp, server_default=now, nullable=False))
    op.create_check_constraint("ck_users_language", "users", "language IN ('fr', 'ar')")
    # Phones are not verified yet: a unique one could be blocked by somebody else.
    op.drop_constraint("users_phone_key", "users", type_="unique")

    op.create_table(
        "sessions",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("csrf_token", sa.String(64), nullable=False),
        sa.Column("created_at", timestamp, server_default=now, nullable=False),
        sa.Column("expires_at", timestamp, nullable=False),
        sa.Column("revoked_at", timestamp),
    )
    op.create_index("ix_sessions_user_id", "sessions", ["user_id"])
    op.create_index(
        "ix_sessions_expires_at_active", "sessions", ["expires_at"], postgresql_where=sa.text("revoked_at IS NULL")
    )
    op.create_index(
        "ix_sessions_revoked_at", "sessions", ["revoked_at"], postgresql_where=sa.text("revoked_at IS NOT NULL")
    )


def downgrade() -> None:
    op.drop_table("sessions")
    op.create_unique_constraint("users_phone_key", "users", ["phone"])
    op.drop_constraint("ck_users_language", "users", type_="check")
    for column in ("updated_at", "created_at", "email", "google_subject"):
        op.drop_column("users", column)
