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
    if record.info.get("maalem_points") is LatLng:  # this LatLng (tests may import the app twice)
        return
    adapters = getattr(dbapi_connection, "adapters", None)
    if adapters is not None:  # psycopg 3
        adapters.register_dumper(LatLng, _PointDumper)
        adapters.register_loader("point", _PointLoader)
    record.info["maalem_points"] = LatLng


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


# Where maalem works: Morocco, the Sahara included. A rough outline (lat, lng),
# drawn a little wide (10 to 40 km) so that no Moroccan town near a border or on
# the coast is left out. It leaves out the Canary Islands, Spain across the
# strait and the big towns over the borders (Tlemcen, Béchar, Tindouf,
# Zouérat, Nouadhibou); Ceuta, Melilla and a few border villages are inside.
MOROCCO_OUTLINE: list[tuple[float, float]] = [
    (35.95, -6.05), (35.95, -5.25), (35.55, -4.40), (35.55, -2.85), (35.20, -2.15),
    (34.95, -1.95), (34.75, -1.65), (34.30, -1.45), (33.50, -1.25), (32.70, -0.90),
    (32.15, -0.85), (31.95, -1.20), (31.75, -2.60), (31.20, -3.35), (30.70, -3.60),
    (30.15, -4.50), (29.35, -5.70), (29.30, -7.00), (28.90, -8.00), (28.40, -8.55),
    (27.70, -8.55), (25.95, -8.55), (25.95, -11.95), (23.45, -11.95), (23.00, -12.85),
    (22.45, -13.20), (21.30, -13.10), (21.30, -17.25), (22.30, -17.00), (23.55, -16.30),
    (24.60, -15.45), (26.10, -14.75), (27.30, -13.60), (27.95, -13.10), (28.45, -11.55),
    (29.40, -10.40), (30.10, -9.85), (30.60, -10.05), (31.50, -9.95), (32.50, -9.45),
    (33.30, -8.70), (33.75, -7.55), (34.10, -6.95), (34.95, -6.45), (35.50, -6.25),
]


def in_morocco(point: LatLng) -> bool:
    """Is the point inside MOROCCO_OUTLINE? (ray casting; places/inMorocco does the same in the website)"""
    inside = False
    ring = MOROCCO_OUTLINE
    j = len(ring) - 1
    for i in range(len(ring)):
        lat_i, lng_i = ring[i]
        lat_j, lng_j = ring[j]
        if (lat_i > point.lat) != (lat_j > point.lat):
            crossing = lng_i + (point.lat - lat_i) * (lng_j - lng_i) / (lat_j - lat_i)
            if point.lng < crossing:
                inside = not inside
        j = i
    return inside


# A job and a maalem are named by the nearest town of this list: a maalem sees
# this name and a rounded distance before he is chosen, never the exact point.
# Approximate centres; add towns here when maalems work elsewhere.
CITIES: list[dict] = [
    {"name": name, "name_ar": name_ar, "lat": lat, "lng": lng}
    for name, name_ar, lat, lng in [
        # Souss-Massa and the south
        ("Agadir", "أكادير", 30.4278, -9.5981),
        ("Inezgane", "إنزكان", 30.3553, -9.5381),
        ("Aït Melloul", "أيت ملول", 30.3342, -9.4972),
        ("Dcheira El Jihadia", "الدشيرة الجهادية", 30.3754, -9.5268),
        ("Taghazout", "تغازوت", 30.5446, -9.7088),
        ("Oulad Teima", "أولاد تايمة", 30.3940, -9.2097),
        ("Taroudant", "تارودانت", 30.4703, -8.8770),
        ("Biougra", "بيوكرى", 30.2150, -9.3700),
        ("Tiznit", "تزنيت", 29.6974, -9.7316),
        ("Tata", "طاطا", 29.7428, -7.9725),
        ("Sidi Ifni", "سيدي إفني", 29.3797, -10.1729),
        ("Guelmim", "كلميم", 28.9870, -10.0574),
        ("Assa", "أسا", 28.6086, -9.4269),
        ("Tan-Tan", "طانطان", 28.4378, -11.1031),
        ("Tarfaya", "طرفاية", 27.9395, -12.9264),
        ("Laâyoune", "العيون", 27.1536, -13.2033),
        ("Smara", "السمارة", 26.7384, -11.6719),
        ("Boujdour", "بوجدور", 26.1253, -14.4846),
        ("Dakhla", "الداخلة", 23.6848, -15.9580),
        # Marrakech-Safi
        ("Marrakech", "مراكش", 31.6295, -7.9811),
        ("Essaouira", "الصويرة", 31.5085, -9.7595),
        ("Chichaoua", "شيشاوة", 31.5434, -8.7647),
        ("Benguerir", "ابن جرير", 32.2359, -7.9538),
        ("El Kelâa des Sraghna", "قلعة السراغنة", 32.0481, -7.4083),
        ("Safi", "آسفي", 32.2994, -9.2372),
        ("Youssoufia", "اليوسفية", 32.2463, -8.5294),
        # Casablanca-Settat
        ("Casablanca", "الدار البيضاء", 33.5731, -7.5898),
        ("Mohammédia", "المحمدية", 33.6866, -7.3830),
        ("Berrechid", "برشيد", 33.2655, -7.5875),
        ("Settat", "سطات", 33.0010, -7.6166),
        ("Benslimane", "بنسليمان", 33.6125, -7.1210),
        ("El Jadida", "الجديدة", 33.2316, -8.5007),
        ("Azemmour", "أزمور", 33.2878, -8.3420),
        ("Sidi Bennour", "سيدي بنور", 32.6500, -8.4300),
        # Rabat-Salé-Kénitra
        ("Rabat", "الرباط", 34.0209, -6.8416),
        ("Salé", "سلا", 34.0531, -6.7985),
        ("Témara", "تمارة", 33.9287, -6.9063),
        ("Skhirat", "الصخيرات", 33.8526, -7.0322),
        ("Bouznika", "بوزنيقة", 33.7894, -7.1597),
        ("Kénitra", "القنيطرة", 34.2610, -6.5802),
        ("Sidi Slimane", "سيدي سليمان", 34.2648, -5.9255),
        ("Sidi Kacem", "سيدي قاسم", 34.2260, -5.7076),
        ("Souk El Arbaa", "سوق الأربعاء", 34.6833, -5.9833),
        ("Khémisset", "الخميسات", 33.8240, -6.0663),
        # Béni Mellal-Khénifra
        ("Béni Mellal", "بني ملال", 32.3373, -6.3498),
        ("Khouribga", "خريبكة", 32.8811, -6.9063),
        ("Oued Zem", "وادي زم", 32.8630, -6.5730),
        ("Fquih Ben Salah", "الفقيه بن صالح", 32.5022, -6.6885),
        ("Kasba Tadla", "قصبة تادلة", 32.5977, -6.2684),
        ("Azilal", "أزيلال", 31.9617, -6.5718),
        ("Khénifra", "خنيفرة", 32.9394, -5.6675),
        # Fès-Meknès
        ("Fès", "فاس", 34.0331, -5.0003),
        ("Meknès", "مكناس", 33.8935, -5.5473),
        ("Ifrane", "إفران", 33.5228, -5.1106),
        ("Azrou", "أزرو", 33.4342, -5.2213),
        ("El Hajeb", "الحاجب", 33.6928, -5.3711),
        ("Sefrou", "صفرو", 33.8305, -4.8353),
        ("Taounate", "تاونات", 34.5363, -4.6400),
        ("Taza", "تازة", 34.2100, -4.0100),
        ("Guercif", "جرسيف", 34.2257, -3.3536),
        ("Missour", "ميسور", 33.0466, -3.9930),
        # Tanger-Tétouan-Al Hoceïma
        ("Tanger", "طنجة", 35.7595, -5.8340),
        ("Asilah", "أصيلة", 35.4650, -6.0340),
        ("Larache", "العرائش", 35.1932, -6.1557),
        ("Ksar El Kébir", "القصر الكبير", 35.0017, -5.9077),
        ("Tétouan", "تطوان", 35.5889, -5.3626),
        ("Martil", "مرتيل", 35.6166, -5.2752),
        ("M'diq", "المضيق", 35.6858, -5.3253),
        ("Fnideq", "الفنيدق", 35.8494, -5.3570),
        ("Chefchaouen", "شفشاون", 35.1688, -5.2636),
        ("Ouazzane", "وزان", 34.7936, -5.5785),
        ("Al Hoceïma", "الحسيمة", 35.2517, -3.9372),
        # The Oriental
        ("Nador", "الناظور", 35.1681, -2.9335),
        ("Driouch", "الدريوش", 34.9786, -3.3833),
        ("Berkane", "بركان", 34.9200, -2.3200),
        ("Saïdia", "السعيدية", 35.0857, -2.2392),
        ("Oujda", "وجدة", 34.6814, -1.9086),
        ("Jerada", "جرادة", 34.3117, -2.1636),
        ("Taourirt", "تاوريرت", 34.4073, -2.8973),
        ("Bouarfa", "بوعرفة", 32.5330, -1.9600),
        ("Figuig", "فجيج", 32.1093, -1.2290),
        # Drâa-Tafilalet
        ("Errachidia", "الرشيدية", 31.9314, -4.4247),
        ("Erfoud", "أرفود", 31.4314, -4.2307),
        ("Rissani", "الريصاني", 31.2833, -4.2667),
        ("Midelt", "ميدلت", 32.6852, -4.7451),
        ("Tinghir", "تنغير", 31.5147, -5.5328),
        ("Ouarzazate", "ورزازات", 30.9189, -6.8934),
        ("Zagora", "زاكورة", 30.3324, -5.8384),
    ]
]


def nearest_city(point: LatLng) -> dict:
    return min(CITIES, key=lambda c: km_between(point, LatLng(c["lat"], c["lng"])))


def nearest_area_name(point: LatLng | None) -> str:
    """The name of a place: the nearest town of CITIES."""
    return nearest_city(point)["name"] if point is not None else ""


def area_name_ar(name: str) -> str:
    """The Arabic name of a town of the list, else the name as it was written."""
    return next((c["name_ar"] for c in CITIES if c["name"] == name), name)


def places_json() -> dict:
    """`GET /places`: the towns and the outline, for the map of the website."""
    return {"cities": CITIES, "outline": [list(p) for p in MOROCCO_OUTLINE]}


# `alembic revision --autogenerate` reads the database: tell it what `point` is.
postgresql_base.ischema_names.setdefault("point", Point)
