"""Live updates: `GET /api/v1/live` tells an open page at once that something changed.

    a request commits -> PostgreSQL NOTIFY -> every server process -> the open pages of these people

A message only says "job 12 changed" ({"job": 12, "news": true}: there is a new notification too).
The page then asks the usual requests, so nothing private travels here.
"""

import asyncio
import json
import logging
import signal
import threading
from contextlib import asynccontextmanager, suppress

import psycopg
from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from sqlalchemy import text

from app.database import SessionLocal, engine
from app.user_part.auth import current_user

log = logging.getLogger("maalem.live")
router = APIRouter(prefix="/api/v1", tags=["live"])

CHANNEL = "maalem_live"
EVERYTHING = {"job": 0, "news": True}  # messages may have been lost: ask again
BEAT_SECONDS = 5  # a page that hears nothing for a while knows it is offline (notifications/live.ts)
LIFE_SECONDS = 300  # then the page connects again, and the login is checked again

# The open pages of each person. Only touched by the event loop.
_pages: dict[int, set[asyncio.Queue]] = {}


def announce(connection, job_id: int, users: set[int], news: set[int]) -> None:
    """Sent by PostgreSQL when the transaction commits, never when it fails."""
    message = json.dumps({"job": job_id, "users": sorted(users), "news": sorted(news)})
    connection.execute(text("SELECT pg_notify(:channel, :message)"), {"channel": CHANNEL, "message": message})


@router.get("/live")
async def get_live(request: Request):
    """Server-sent events of the person signed in."""
    user_id = await run_in_threadpool(_who, request)
    return StreamingResponse(
        _messages(user_id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


def _who(request: Request) -> int:
    # Its own short session: a database connection must not wait as long as the page is open.
    with SessionLocal() as db:
        return current_user(request, db).id


async def _messages(user_id: int):
    queue: asyncio.Queue = asyncio.Queue()
    _pages.setdefault(user_id, set()).add(queue)
    clock = asyncio.get_running_loop().time
    end = clock() + LIFE_SECONDS
    try:
        yield "retry: 2000\n\n"
        while (left := end - clock()) > 0:
            try:
                message = await asyncio.wait_for(queue.get(), min(BEAT_SECONDS, left))
            except TimeoutError:
                yield "event: beat\ndata:\n\n"
                continue
            if message is None:
                return
            yield f"data: {json.dumps(message)}\n\n"
    finally:
        _pages[user_id].discard(queue)
        if not _pages[user_id]:
            del _pages[user_id]


def _tell_all(message: dict | None) -> None:
    for queues in _pages.values():
        for queue in queues:
            queue.put_nowait(message)


async def _listen() -> None:
    address = engine.url.set(drivername="postgresql").render_as_string(hide_password=False)
    while True:
        try:
            async with await psycopg.AsyncConnection.connect(address, autocommit=True) as connection:
                await connection.execute(f"LISTEN {CHANNEL}")
                _tell_all(EVERYTHING)
                async for notice in connection.notifies():
                    message = json.loads(notice.payload)
                    for user_id in message["users"]:
                        for queue in _pages.get(user_id, ()):
                            queue.put_nowait({"job": message["job"], "news": user_id in message["news"]})
        except (psycopg.Error, OSError):
            log.warning("live updates lost the database, trying again")
        await asyncio.sleep(2)


def _close_pages_on_stop() -> None:
    """uvicorn waits for open requests before it stops: these would keep it waiting for minutes."""
    if threading.current_thread() is not threading.main_thread():
        return  # the tests
    loop = asyncio.get_running_loop()

    def chain(before):
        def stop(number, frame):
            loop.call_soon_threadsafe(_tell_all, None)
            if callable(before):
                before(number, frame)

        return stop

    for number in (signal.SIGTERM, signal.SIGINT):
        signal.signal(number, chain(signal.getsignal(number)))


@asynccontextmanager
async def lifespan():
    if engine.dialect.name != "postgresql":  # the login tests
        yield
        return
    _close_pages_on_stop()
    task = asyncio.create_task(_listen())
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task
