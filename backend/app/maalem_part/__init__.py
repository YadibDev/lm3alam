"""The maalem side: jobs near the maalem, their offers ("candidatures") and notifications."""

from fastapi import FastAPI

from . import notifications  # noqa: F401  (listens to job_events from now on)
from .routes import router

__all__ = ["install"]


def install(app: FastAPI) -> None:
    app.include_router(router)
