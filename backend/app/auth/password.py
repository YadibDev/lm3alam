"""Accounts with an email and a password.

The address is not verified (there is no mail service), so an account made here never joins a Google
account, or the other way round: whoever typed the address first might not own it.
"""

import hashlib
import re
import secrets
import time
from collections import deque

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DatabaseSession

from app.models.user import User

_EMAIL = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")


class Credentials(BaseModel):
    email: str = Field(max_length=320)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        email = value.strip().lower()
        if not _EMAIL.fullmatch(email):
            raise ValueError("Not an email address")
        return email


class NewCredentials(Credentials):
    password: str = Field(min_length=8, max_length=128)


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode("utf-8", "surrogatepass"), salt=salt, n=2**14, r=8, p=5)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"scrypt${salt.hex()}${_scrypt(password, salt).hex()}"


def password_matches(password: str, stored: str) -> bool:
    _, salt, digest = stored.split("$")
    return secrets.compare_digest(_scrypt(password, bytes.fromhex(salt)), bytes.fromhex(digest))


_NOBODY = hash_password(secrets.token_hex(16))


def register(db: DatabaseSession, credentials: NewCredentials) -> User:
    user = User(email=credentials.email, password_hash=hash_password(credentials.password))
    db.add(user)
    try:
        db.flush()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(409, "This email already has an account") from error
    return user


def sign_in(db: DatabaseSession, credentials: Credentials) -> User:
    user = db.scalar(select(User).where(User.email == credentials.email))
    # An unknown address takes as long as a wrong password, so the time does not say who has an account.
    stored = user.password_hash if user and user.password_hash else _NOBODY
    if not password_matches(credentials.password, stored) or user is None:
        raise HTTPException(401, "Wrong email or password")
    return user


# ---------------------------------------------------------------- guessing passwords

# shortcut: counted in the memory of one server process, move it to the database with a second one.
WINDOW_SECONDS = 15 * 60
MAX_PER_ACCOUNT = 10
MAX_PER_ADDRESS = 100  # many phones share one address on a mobile network
_tries: dict[tuple[str, ...], deque[float]] = {}


def _address(request: Request) -> str:
    """nginx writes X-Real-IP itself, so a visitor cannot choose it."""
    return request.headers.get("X-Real-IP") or (request.client.host if request.client else "")


def limit_tries(request: Request, email: str) -> None:
    """429 after too many tries. One person guessing does not lock the owner out: they have another address."""
    now = time.monotonic()
    address = _address(request)
    if len(_tries) > 10_000:
        for key in [key for key, times in _tries.items() if times[-1] < now - WINDOW_SECONDS]:
            del _tries[key]
    for key, most in (((address,), MAX_PER_ADDRESS), ((address, email), MAX_PER_ACCOUNT)):
        times = _tries.setdefault(key, deque(maxlen=most))
        if len(times) == most and times[0] > now - WINDOW_SECONDS:
            raise HTTPException(429, "Too many tries")
        times.append(now)


def forget_tries(request: Request, email: str) -> None:
    _tries.pop((_address(request), email), None)
