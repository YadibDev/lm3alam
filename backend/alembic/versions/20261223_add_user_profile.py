"""add the profile users fill in after Google sign-in

Revision ID: 20261223_profile
Revises: 20261222_auth
Create Date: 2026-12-23
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "20261223_profile"
down_revision: Union[str, None] = "20261222_auth"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Nullable: users who signed in before this migration have no profile yet.
    op.add_column("users", sa.Column("full_name", sa.String(length=120), nullable=True))
    op.add_column("users", sa.Column("phone", sa.String(length=16), nullable=True))
    op.add_column(
        "users",
        sa.Column("language", sa.String(length=2), server_default="fr", nullable=False),
    )
    op.create_check_constraint("ck_users_language", "users", "language IN ('fr', 'ar')")


def downgrade() -> None:
    op.drop_constraint("ck_users_language", "users", type_="check")
    op.drop_column("users", "language")
    op.drop_column("users", "phone")
    op.drop_column("users", "full_name")
