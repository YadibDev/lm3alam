"""Login with email and password: the hash of the password (empty for Google accounts).

Revision ID: auth_0002
"""

import sqlalchemy as sa
from alembic import op

revision = "auth_0002"
down_revision = "maalem_part_0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("password_hash", sa.Text))


def downgrade() -> None:
    op.drop_column("users", "password_hash")
