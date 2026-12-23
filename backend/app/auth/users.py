from collections.abc import Mapping
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DatabaseSession

from app.auth.google import GoogleIdentityError
from app.models.user import User


class EmailConflictError(GoogleIdentityError):
    pass


def _insert_for_dialect(db: DatabaseSession):
    dialect = db.get_bind().dialect.name
    if dialect == "postgresql":
        return postgresql_insert(User)
    if dialect == "sqlite":
        return sqlite_insert(User)
    raise RuntimeError(f"Unsupported auth database dialect: {dialect}")


def find_or_create_google_user(
    db: DatabaseSession,
    claims: Mapping[str, Any],
) -> User:
    subject = claims.get("sub")
    email_claim = claims.get("email")
    if not isinstance(subject, str) or not subject.strip():
        raise GoogleIdentityError("Google identity is missing sub")
    if not isinstance(email_claim, str) or not email_claim.strip():
        raise GoogleIdentityError("Google identity is missing email")
    if claims.get("email_verified") is not True:
        raise GoogleIdentityError("Google email is not verified")

    email = email_claim.strip().lower()
    display_name = claims.get("name")
    if not isinstance(display_name, str) or not display_name.strip():
        display_name = email.split("@", 1)[0]
    else:
        display_name = display_name.strip()

    picture = claims.get("picture")
    if picture is not None and not isinstance(picture, str):
        raise GoogleIdentityError("Google picture claim must be a URL or null")

    insert = _insert_for_dialect(db)
    statement = insert.values(
        google_subject=subject,
        email=email,
        full_name=display_name,
        photo_key=picture,
        updated_at=func.now(),
    )
    statement = statement.on_conflict_do_update(
        index_elements=[User.google_subject],
        set_={
            "email": statement.excluded.email,
            "photo_key": statement.excluded.photo_key,  # the name is the user's own now
            "updated_at": func.now(),
        },
    )

    try:
        with db.begin_nested():
            return db.scalars(
                statement.returning(User).execution_options(populate_existing=True)
            ).one()
    except IntegrityError as error:
        email_owner = db.scalar(
            select(User.id).where(
                User.email == email,
                User.google_subject.is_distinct_from(subject),  # empty for an account with a password
            )
        )
        if email_owner is not None:
            raise EmailConflictError(
                "Google email is already associated with another account"
            ) from error
        raise
