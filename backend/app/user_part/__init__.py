"""User part (person 3): everything the normal user does.

`install(app)` adds the routes; `lifespan` runs the minute task.
"""

from fastapi import FastAPI

from .auth import check_login_standin
from .background import lifespan
from .errors import install_error_handlers
from .routes import router

__all__ = ["install", "lifespan"]


def install(app: FastAPI) -> None:
    check_login_standin()  # refuse to start with the dev login outside APP_ENV=dev
    install_error_handlers(app)
    app.include_router(router)
