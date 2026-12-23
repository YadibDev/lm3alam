"""Errors that the website turns into French sentences.

A rule that says no answers `409 {"error": "<code>"}`. The website keeps one
sentence per code in `frontend/src/app/texts/fr.ts`.
"""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError

MAX_ID = 2**31 - 1  # the ids are INTEGER in the database


class RuleError(Exception):
    def __init__(self, code: str, status: int = 409):
        super().__init__(code)
        self.code = code
        self.status = status


def not_found() -> RuleError:
    # Somebody else's job also answers 404, so nobody can probe ids (rule 1).
    return RuleError("not_found", 404)


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RuleError)
    async def _rule_error(_request: Request, exc: RuleError) -> JSONResponse:
        return JSONResponse({"error": exc.code}, status_code=exc.status)

    @app.exception_handler(DataError)  # a number too large, a NUL character
    @app.exception_handler(UnicodeEncodeError)  # half of an emoji
    async def _impossible_value(request: Request, _exc: Exception) -> JSONResponse:
        """A value the database cannot hold: nothing was saved, and it is not a crash of ours."""
        ids = [value for value in request.path_params.values() if str(value).isdecimal()]
        if any(int(value) > MAX_ID for value in ids):
            return JSONResponse({"error": "not_found"}, status_code=404)
        return JSONResponse({"error": "bad_value"}, status_code=422)
