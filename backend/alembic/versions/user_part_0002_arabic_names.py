"""User part (person 3): Arabic names of problems in Modern Standard Arabic.

The first content had some names in Darija ("القاطع كيطيح") and "مشكل آخر".
The Arabic pages use Modern Standard Arabic everywhere.

Revision ID: user_part_0002
"""

from alembic import op
import sqlalchemy as sa

revision = "user_part_0002"
# After the stand-in of person 2 (docs/stand-ins.md): point it at their last revision later.
down_revision = "standin_0002"
branch_labels = None
depends_on = None

# id, new name_ar, old name_ar
NAMES = [
    ("plumber_other", "مشكلة أخرى", "مشكل آخر"),
    ("electrician_other", "مشكلة أخرى", "مشكل آخر"),
    ("carpenter_other", "مشكلة أخرى", "مشكل آخر"),
    ("mechanic_other", "مشكلة أخرى", "مشكل آخر"),
    ("breaker", "القاطع الكهربائي يفصل", "القاطع كيطيح"),
    ("no_start", "السيارة لا تشتغل", "السيارة ما كتخدمش"),
    ("overheating", "المحرك يسخن", "المحرك كيسخن"),
]

_SET = sa.text("UPDATE problem_types SET name_ar = :name WHERE id = :id")


def upgrade() -> None:
    for problem_id, new, _old in NAMES:
        op.get_bind().execute(_SET, {"id": problem_id, "name": new})


def downgrade() -> None:
    for problem_id, _new, old in NAMES:
        op.get_bind().execute(_SET, {"id": problem_id, "name": old})
