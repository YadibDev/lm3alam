"""User part (person 3): the bytes of the photos and voice messages are kept in the database.

The disk keeps a copy, but a free server (Render) starts with an empty disk after every
restart and deploy: the photos would be lost. One row per file, by its storage key, because
the job rows that "send again" copies share the same file.

Revision ID: user_part_0004
"""

import sqlalchemy as sa
from alembic import op

revision = "user_part_0004"
down_revision = "user_part_0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "job_media_files",
        sa.Column("storage_key", sa.Text(), primary_key=True),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("job_media_files")
