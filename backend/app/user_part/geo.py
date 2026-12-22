"""Places and distances, without PostGIS.

The repo uses plain PostgreSQL 17, so a place is stored in a native `point`
column (x = longitude, y = latitude). In Python a place is a `LatLng`.
Distances use the haversine formula, here and in the SQL function
`km_between(point, point)` created by the user part migration.
"""

import math
from typing import NamedTuple

import psycopg
from psycopg.adapt import Dumper, Loader
from sqlalchemy import event
from sqlalchemy.dialects.postgresql import base as postgresql_base
from sqlalchemy.engine import Engine
from sqlalchemy.types import UserDefinedType

EARTH_RADIUS_KM = 6371.0


class LatLng(NamedTuple):
    lat: float
    lng: float


class _PointDumper(Dumper):
    oid = psycopg.postgres.types["point"].oid

    def dump(self, obj: LatLng) -> bytes:
        return f"({float(obj.lng)!r},{float(obj.lat)!r})".encode()


class _PointLoader(Loader):
    def load(self, data) -> LatLng:
        x, y = bytes(data).decode().strip("()").split(",")
        return LatLng(lat=float(y), lng=float(x))


# Every new connection reads and writes `point` as LatLng. SQLAlchemy keeps its
# own copy of the psycopg adapters, so register on each connection too.
psycopg.adapters.register_dumper(LatLng, _PointDumper)
psycopg.adapters.register_loader("point", _PointLoader)


@event.listens_for(Engine, "checkout")
def _points_on_checkout(dbapi_connection, record, _proxy) -> None:
    """SQLAlchemy keeps its own copy of the psycopg adapters, made when the
    engine is created. Teach each connection about points, once, even one
    opened before this module was imported."""
    if record.info.get("maalem_points"):
        return
    adapters = getattr(dbapi_connection, "adapters", None)
    if adapters is not None:  # psycopg 3
        adapters.register_dumper(LatLng, _PointDumper)
        adapters.register_loader("point", _PointLoader)
    record.info["maalem_points"] = True


class Point(UserDefinedType):
    """SQLAlchemy column type for a PostgreSQL `point` (values are LatLng)."""

    cache_ok = True

    def get_col_spec(self, **kw) -> str:
        return "POINT"


def km_between(a: LatLng, b: LatLng) -> float:
    lat1, lat2 = math.radians(a.lat), math.radians(b.lat)
    d_lat = lat2 - lat1
    d_lng = math.radians(b.lng - a.lng)
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lng / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(math.sqrt(h))


# The hays the user can choose when the phone does not give its position.
# Coordinates are approximate centres; the team must check them and send the full list.
AREAS: list[dict] = [
    {"name": "Hay Mohammadi", "name_ar": "الحي المحمدي", "lat": 30.4116, "lng": -9.5640},
    {"name": "Dakhla", "name_ar": "الداخلة", "lat": 30.4069, "lng": -9.5535},
    {"name": "Salam", "name_ar": "السلام", "lat": 30.4205, "lng": -9.5768},
]


def area_name_ar(name: str) -> str:
    """The Arabic name of a hay of the list, else the name as it was written."""
    return next((a["name_ar"] for a in AREAS if a["name"] == name), name)


def nearest_area_name(point: LatLng | None) -> str:
    if point is None:
        return ""
    best = min(AREAS, key=lambda a: km_between(point, LatLng(a["lat"], a["lng"])))
    return best["name"]


# `alembic revision --autogenerate` reads the database: tell it what `point` is.
postgresql_base.ischema_names.setdefault("point", Point)
