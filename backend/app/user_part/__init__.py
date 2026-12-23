"""User part (person 3): everything the normal user does.

`install(app)` adds the routes; `lifespan` runs the minute task.
"""

from fastapi import FastAPI

from .background import lifespan
from .errors import install_error_handlers
from .routes import router

__all__ = ["install", "lifespan"]


def install(app: FastAPI) -> None:
    install_error_handlers(app)
    app.include_router(router)
