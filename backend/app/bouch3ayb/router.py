from typing import Annotated, Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, StringConstraints

from app import limits
from app.bouch3ayb.chat import Lang, answer
from app.user_part.errors import RuleError

router = APIRouter(prefix="/api/chat", tags=["bouch3ayb"])


# For one address (many phones share one on a mobile network). Each answer can cost a call to Google.
PER_MINUTE = 20
PER_HOUR = 200


class Question(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=400)]
    topic: Annotated[str, StringConstraints(max_length=40)] | None = None  # "topic" of the last answer
    site: Literal["fr", "ar"] = "fr"  # language of the pages


class Answer(BaseModel):
    text: str
    lang: Lang
    topic: str | None
    source: str | None
    suggestions: list[str]
    refused: bool


@router.post("", response_model=Answer)
def chat(body: Question, request: Request):
    """429 `too_many` after too many questions from one address."""
    address = limits.address(request)
    if limits.too_often("chat", address, PER_MINUTE, 60) or limits.too_often("chat", address, PER_HOUR, 3600):
        raise RuleError("too_many", 429)
    return answer(body.question, body.topic, body.site)
