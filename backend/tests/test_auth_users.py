from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker

from app.auth.google import GoogleIdentityError
from app.auth.users import EmailConflictError, find_or_create_google_user
from app.database import Base
from app.models.user import User


@pytest.fixture
def db_factory(tmp_path):
    engine = create_engine(
        f"sqlite+pysqlite:///{tmp_path / 'auth-users.db'}",
        connect_args={"check_same_thread": False, "timeout": 30},
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    yield factory
    engine.dispose()


def _claims(**overrides):
    values = {
        "sub": "google-subject-1",
        "email": "Person@Example.com",
        "email_verified": True,
        "name": "Google Person",
        "picture": "https://example.com/avatar.png",
    }
    return {**values, **overrides}


@pytest.mark.parametrize(
    "claims",
    [
        _claims(sub=""),
        _claims(sub=" "),
        _claims(email=""),
        _claims(email_verified=False),
    ],
)
def test_invalid_google_identity_claims_are_rejected(db_factory, claims):
    with db_factory() as db:
        with pytest.raises(GoogleIdentityError):
            find_or_create_google_user(db, claims)
        assert db.scalar(select(func.count()).select_from(User)) == 0


def test_repeated_google_subject_updates_email_and_photo_but_keeps_the_name(db_factory):
    with db_factory() as db:
        original = find_or_create_google_user(db, _claims())
        db.commit()

        updated = find_or_create_google_user(
            db,
            _claims(
                email=" NewAddress@Example.com ",
                name="Updated Name",
                picture=None,
            ),
        )
        db.commit()

        assert updated.id == original.id
        assert updated.email == "newaddress@example.com"
        assert updated.full_name == "Google Person"
        assert updated.photo_key is None


def test_changed_email_conflict_rejects_without_mutating_either_user(db_factory):
    with db_factory() as db:
        original = find_or_create_google_user(
            db,
            _claims(email="old@example.com"),
        )
        owner = find_or_create_google_user(
            db,
            _claims(
                sub="google-subject-2",
                email="owned@example.com",
                name="Email Owner",
            ),
        )
        db.commit()

        with pytest.raises(EmailConflictError):
            find_or_create_google_user(
                db,
                _claims(email=" OWNED@example.com ", name="Changed Name"),
            )

        db.expire_all()
        stored_original = db.get(User, original.id)
        stored_owner = db.get(User, owner.id)
        assert stored_original.email == "old@example.com"
        assert stored_original.full_name == "Google Person"
        assert stored_owner.email == "owned@example.com"
        assert stored_owner.full_name == "Email Owner"


def test_concurrent_callbacks_for_same_subject_create_one_user(db_factory):
    barrier = Barrier(2)

    def create_user():
        with db_factory() as db:
            barrier.wait()
            user = find_or_create_google_user(db, _claims())
            user_id = user.id
            db.commit()
            return user_id

    with ThreadPoolExecutor(max_workers=2) as executor:
        user_ids = list(executor.map(lambda _: create_user(), range(2)))

    with db_factory() as db:
        count = db.scalar(select(func.count()).select_from(User))

    assert user_ids[0] == user_ids[1]
    assert count == 1
