from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.session import Session


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("language IN ('fr', 'ar')", name="ck_users_language"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    # Empty for the test people of scripts/seed_dev.py, who never sign in with Google.
    google_subject: Mapped[str | None] = mapped_column(String(255), unique=True)
    email: Mapped[str | None] = mapped_column(String(320), unique=True)
    # Empty for Google accounts. See app/auth/password.py.
    password_hash: Mapped[str | None] = mapped_column(Text)
    # Google's name at the first sign-in, then what the user writes in the profile.
    full_name: Mapped[str] = mapped_column(Text, default="", server_default="")
    # Not verified, so not unique: anyone could type someone else's number.
    phone: Mapped[str | None] = mapped_column(Text)
    # See photo_url() in app/auth/profile.py.
    photo_key: Mapped[str | None] = mapped_column(Text)
    language: Mapped[str] = mapped_column(Text, default="fr", server_default="fr")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    sessions: Mapped[list[Session]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )

    @property
    def first_name(self) -> str:
        return self.full_name.split(" ")[0]

    @property
    def profile_complete(self) -> bool:
        return bool(self.full_name and self.phone)
