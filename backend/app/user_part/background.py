"""A small task on the server: every minute it expires open jobs (rule 5) and
closes finished jobs the user never confirmed (rule 16), and deletes uploads no job uses."""

import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from app.database import SessionLocal

from .jobs import auto_close_finished, expire_due_jobs
from .media import delete_unused
from .settings import settings

log = logging.getLogger("maalem.user_part")


def housekeeping() -> None:
    with SessionLocal() as db:
        expire_due_jobs(db)
        auto_close_finished(db)
        delete_unused(db)


async def _loop() -> None:
    while True:
        try:
            await asyncio.to_thread(housekeeping)
        except Exception:  # keep the loop alive, try again next minute
            log.exception("user part housekeeping failed")
        await asyncio.sleep(settings.loop_seconds)


@asynccontextmanager
async def lifespan(_app):
    task = asyncio.create_task(_loop()) if settings.background_loop else None
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
