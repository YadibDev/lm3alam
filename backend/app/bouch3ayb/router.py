from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, StringConstraints

from app.bouch3ayb.chat import Lang, answer

router = APIRouter(prefix="/api/chat", tags=["bouch3ayb"])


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
def chat(body: Question):
    return answer(body.question, body.topic, body.site)
