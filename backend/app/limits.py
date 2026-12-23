"""How often one address or one person may do something.

shortcut: counted in the memory of one server process, move it to the database with a second one.
"""

import time
from collections import deque

from fastapi import Request

_times: dict[tuple, deque[float]] = {}


def address(request: Request) -> str:
    """nginx writes X-Real-IP itself, so a visitor cannot choose it."""
    return request.headers.get("X-Real-IP") or (request.client.host if request.client else "")


def too_often(what: str, who: str | int, most: int, seconds: float) -> bool:
    """Counts this time, and says if `who` already did `what` `most` times in the last `seconds`."""
    now = time.monotonic()
    if len(_times) > 10_000:
        for key, times in list(_times.items()):
            if not times or times[-1] < now - 3600:
                _times.pop(key, None)
    times = _times.setdefault((what, who, seconds), deque())
    while times and times[0] <= now - seconds:
        times.popleft()
    if len(times) >= most:
        return True
    times.append(now)
    return False


def forget_all() -> None:
    """For the tests."""
    _times.clear()
