"""SQLAlchemy models of the tables owned by the user part (person 3).

The tables of the others (users, maalems, maalem_trades, offers,
price_changes) are read and written with plain SQL in `others.py`, so this
module never clashes with their own models later.
"""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, LargeBinary, SmallInteger, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

from .geo import LatLng, Point

JOB_STATUSES = ("open", "assigned", "arrived", "working", "finished", "closed", "cancelled", "expired")
ACTIVE_STATUSES = ("open", "assigned", "arrived", "working", "finished")
PAST_STATUSES = ("closed", "cancelled", "expired")
MAALEM_BUSY_STATUSES = ("assigned", "arrived", "working")


class Trade(Base):
    __tablename__ = "trades"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    name_fr: Mapped[str] = mapped_column(Text)
    name_ar: Mapped[str] = mapped_column(Text)
    is_open: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)


class ProblemType(Base):
    __tablename__ = "problem_types"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    trade_id: Mapped[str] = mapped_column(ForeignKey("trades.id"))
    name_fr: Mapped[str] = mapped_column(Text)
    name_ar: Mapped[str] = mapped_column(Text)
    usual_price_low: Mapped[int | None] = mapped_column(Integer)
    usual_price_high: Mapped[int | None] = mapped_column(Integer)
    position: Mapped[int] = mapped_column(Integer, default=0)

    @property
    def needs_description(self) -> bool:
        # "Autre problème" ids end with "_other" (plumber_other, ...).
        return self.id.endswith("_other")


class Job(Base):
    __tablename__ = "jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    customer_id: Mapped[int] = mapped_column(Integer)
    maalem_id: Mapped[int | None] = mapped_column(Integer)
    trade_id: Mapped[str] = mapped_column(ForeignKey("trades.id"))
    problem_type_id: Mapped[str] = mapped_column(ForeignKey("problem_types.id"))
    description: Mapped[str] = mapped_column(Text, default="")
    area_name: Mapped[str] = mapped_column(Text)
    point: Mapped[LatLng] = mapped_column(Point)
    address_note: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(Text, default="open")
    customer_price: Mapped[int | None] = mapped_column(Integer)
    price_changes_used: Mapped[int] = mapped_column(Integer, default=0)
    maalems_told: Mapped[int] = mapped_column(Integer, default=0)
    visit_price: Mapped[int | None] = mapped_column(Integer)
    agreed_price: Mapped[int | None] = mapped_column(Integer)
    amount_paid: Mapped[int | None] = mapped_column(Integer)
    result: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    arrives_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    @property
    def is_visit(self) -> bool:
        """A visit offer was accepted and no final price is agreed yet."""
        return self.visit_price is not None and self.agreed_price is None


class JobMedia(Base):
    __tablename__ = "job_media"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer)
    job_id: Mapped[int | None] = mapped_column(ForeignKey("jobs.id"))
    kind: Mapped[str] = mapped_column(Text)  # photo or voice
    storage_key: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class JobMediaFile(Base):
    """The bytes of a photo or voice message: the disk of a free server is emptied at each start."""

    __tablename__ = "job_media_files"

    storage_key: Mapped[str] = mapped_column(Text, primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Rating(Base):
    __tablename__ = "ratings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"))
    from_user: Mapped[int] = mapped_column(Integer)
    to_user: Mapped[int] = mapped_column(Integer)
    stars: Mapped[int] = mapped_column(SmallInteger)
    comment: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class JobEvent(Base):
    """History of every job. Shared by the whole team: one row per action."""

    __tablename__ = "job_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id"))
    actor_id: Mapped[int | None] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(Text)
    data: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
