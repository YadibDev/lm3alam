"""User part (person 3): a job may be finished without an agreed price.

The user now says the work is over (POST /jobs/:id/finished). After a visit, the maalem
side cannot send the final price yet, so a visit job has no agreed price: the user
writes the amount paid instead. Only `working` still needs an agreed price.

Revision ID: user_part_0003
"""

from alembic import op

revision = "user_part_0003"
down_revision = "auth_0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # jobs_check was: status NOT IN ('working', 'finished') OR agreed_price IS NOT NULL
    op.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_check")
    op.execute(
        "ALTER TABLE jobs ADD CONSTRAINT jobs_working_needs_price"
        " CHECK (status <> 'working' OR agreed_price IS NOT NULL)"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE jobs DROP CONSTRAINT jobs_working_needs_price")
    op.execute(
        "ALTER TABLE jobs ADD CONSTRAINT jobs_check"
        " CHECK (status NOT IN ('working', 'finished') OR agreed_price IS NOT NULL)"
    )
