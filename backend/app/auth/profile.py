import re
from typing import Any, Literal

from pydantic import BaseModel, field_validator

from app.models.user import User

_MOROCCAN_NUMBER = re.compile(r"(?:\+212|00212|212)?0?([5-7][0-9]{8})")


class ProfileUpdate(BaseModel):
    full_name: str
    phone: str
    language: Literal["fr", "ar"] = "fr"

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        name = " ".join(value.split())
        if not 2 <= len(name) <= 120:
            raise ValueError("Full name must have 2 to 120 characters")
        return name

    @field_validator("phone")
    @classmethod
    def normalize_phone(cls, value: str) -> str:
        """Store one format, +212612345678. The number itself is not verified."""
        match = _MOROCCAN_NUMBER.fullmatch(re.sub(r"[\s.\-()]", "", value))
        if match is None:
            raise ValueError("Phone must be a Moroccan number")
        return f"+212{match.group(1)}"


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user.name,
        "picture": user.picture,
        "full_name": user.full_name,
        "phone": user.phone,
        "language": user.language,
        "profile_complete": user.profile_complete,
    }
