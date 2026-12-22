"""Errors that the website turns into French sentences.

A rule that says no answers `409 {"error": "<code>"}`. The website keeps one
sentence per code in `frontend/src/app/texts/fr.ts`.
"""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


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
