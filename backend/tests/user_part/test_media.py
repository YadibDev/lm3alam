"""Photos and voice messages: rules 3 and 4."""

import io
import os
import subprocess
import sys
from pathlib import Path

import pytest
from PIL import Image

from app.user_part.settings import settings

from .helpers import headers, make_maalem, make_offer, make_user, send_job, set_status, sql

GPS_TAG = 0x8825
MODEL_TAG = 0x0110


def jpeg_with_gps(size=(3000, 2000)) -> bytes:
    img = Image.new("RGB", size, (30, 70, 184))
    exif = Image.Exif()
    exif[MODEL_TAG] = "Phone X Pro"
    exif[GPS_TAG] = {1: "N", 2: (30.0, 25.0, 12.0), 3: "W", 4: (9.0, 35.0, 24.0)}
    out = io.BytesIO()
    img.save(out, format="JPEG", exif=exif)
    return out.getvalue()


def upload(client, user_id: int, data: bytes, kind: str, name: str = "file", content_type: str = "application/octet-stream"):
    return client.post(
        "/api/v1/uploads",
        files={"file": (name, data, content_type)},
        data={"kind": kind},
        headers=headers(user_id),
    )


def test_rule_3_photo_loses_its_hidden_data_and_is_resized(client):
    customer = make_user()
    raw = jpeg_with_gps()
    assert Image.open(io.BytesIO(raw)).getexif().get(MODEL_TAG) == "Phone X Pro"

    response = upload(client, customer, raw, "photo", "leak.jpg", "image/jpeg")
    assert response.status_code == 201
    media = response.json()
    assert media["kind"] == "photo"
    assert media["url"] == f"/api/v1/media/{media['id']}"

    stored = client.get(media["url"], headers=headers(customer))
    assert stored.status_code == 200
    assert stored.headers["content-type"] == "image/jpeg"
    img = Image.open(io.BytesIO(stored.content))
    assert max(img.size) == 1600
    assert len(img.getexif()) == 0
    assert "exif" not in img.info
    assert b"Phone X Pro" not in stored.content


def test_photo_upright_from_exif_orientation(client):
    customer = make_user()
    img = Image.new("RGB", (40, 20), (200, 0, 0))
    exif = Image.Exif()
    exif[0x0112] = 6  # rotate 90 degrees when shown
    out = io.BytesIO()
    img.save(out, format="JPEG", exif=exif)
    media = upload(client, customer, out.getvalue(), "photo").json()
    stored = Image.open(io.BytesIO(client.get(media["url"], headers=headers(customer)).content))
    assert stored.size == (20, 40)


BACKEND = Path(__file__).resolve().parents[2]
MAKE_PHOTO = """
import sys
from PIL import Image
path = sys.argv[1]
g = Image.linear_gradient("L").resize((8000, 6000) if path.endswith(".jpg") else (6000, 4000))
Image.merge("RGB", (g, g, g)).save(path, quality=90, compress_level=1)
"""
MEMORY_OF_CLEANING = """
import resource, sys
from pathlib import Path
raw = Path(sys.argv[1]).read_bytes()
from app.user_part.media import clean_photo
unit = 1 if sys.platform == "darwin" else 1024
before = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
clean_photo(raw)
print((resource.getrusage(resource.RUSAGE_SELF).ru_maxrss - before) * unit // 2**20)
"""


@pytest.mark.parametrize("name", ["48mp.jpg", "24mp.png"])
def test_a_big_photo_needs_little_memory(tmp_path, name):
    """The free server has 512 MB: shrinking a phone's 48 MP photo took 411 MB of it, a 24 MP PNG 200.

    A JPEG is decoded at a half or a quarter of its size; any image is shrunk before it is copied."""
    pytest.importorskip("resource")  # not on Windows
    photo = tmp_path / name
    subprocess.run([sys.executable, "-c", MAKE_PHOTO, str(photo)], check=True)
    measured = subprocess.run(
        [sys.executable, "-c", MEMORY_OF_CLEANING, str(photo)],
        check=True, capture_output=True, text=True, cwd=BACKEND, env=os.environ,
    )
    assert int(measured.stdout) < 150  # MB, measured fresh in its own process


def test_a_huge_picture_that_cannot_be_decoded_smaller_is_refused(client):
    """A PNG is decoded whole: over 30 MP, shrinking it would not fit in 512 MB."""
    customer = make_user()
    out = io.BytesIO()
    Image.new("L", (6000, 5200)).save(out, format="PNG")  # 31 MP, a tiny file
    response = upload(client, customer, out.getvalue(), "photo")
    assert (response.status_code, response.json()) == (413, {"error": "file_too_big"})


def test_a_long_thin_photo_is_shrunk_too(client):
    """Decoding smaller must not divide by a side that rounds to 0."""
    customer = make_user()
    out = io.BytesIO()
    Image.new("RGB", (40000, 5), (30, 70, 184)).save(out, format="JPEG")
    response = upload(client, customer, out.getvalue(), "photo")
    assert response.status_code == 201
    stored = Image.open(io.BytesIO(client.get(response.json()["url"], headers=headers(customer)).content))
    assert max(stored.size) == 1600


def test_not_an_image_is_refused(client):
    customer = make_user()
    response = upload(client, customer, b"<?php echo 1; ?>", "photo", "x.jpg", "image/jpeg")
    assert (response.status_code, response.json()) == (422, {"error": "bad_file"})
    assert upload(client, customer, b"", "photo").status_code == 422


def test_voice_message_webm_and_mp4(client):
    customer = make_user()
    webm = b"\x1a\x45\xdf\xa3" + b"\x00" * 200
    mp4 = b"\x00\x00\x00\x20ftypM4A " + b"\x00" * 200
    for data, content_type in ((webm, "audio/webm"), (mp4, "audio/mp4")):
        response = upload(client, customer, data, "voice", "voice", content_type)
        assert response.status_code == 201
        stored = client.get(response.json()["url"], headers=headers(customer))
        assert stored.headers["content-type"] == content_type
        assert stored.content == data
    assert upload(client, customer, b"RIFF....WAVEfmt ", "voice").status_code == 422


def test_too_big_files_are_refused(client, monkeypatch):
    customer = make_user()
    monkeypatch.setattr(settings, "voice_max_bytes", 100)
    response = upload(client, customer, b"\x1a\x45\xdf\xa3" + b"\x00" * 200, "voice")
    assert (response.status_code, response.json()) == (413, {"error": "file_too_big"})


def test_uploads_need_login(client):
    assert upload(client, 12345, b"x", "photo").status_code == 401


def test_rule_4_files_are_stored_outside_any_public_folder(client):
    customer = make_user()
    media = upload(client, customer, jpeg_with_gps((50, 50)), "photo").json()
    key = sql("SELECT storage_key FROM job_media WHERE id = :id", id=media["id"])[0]["storage_key"]
    assert (settings.media_dir / key).is_file()
    assert "public" not in str(settings.media_dir)


def test_photo_and_voice_come_back_when_the_disk_is_wiped(client):
    """Render's free server starts with an empty disk: the files come back from the database."""
    customer = make_user("Fatima")
    told = make_maalem("Said")
    photo = upload(client, customer, jpeg_with_gps((50, 50)), "photo").json()
    voice = upload(client, customer, b"\x1a\x45\xdf\xa3" + b"\x00" * 200, "voice").json()
    job = send_job(client, customer, media_ids=[photo["id"], voice["id"]])
    before = {m["id"]: client.get(m["url"], headers=headers(customer)).content for m in (photo, voice)}

    for path in settings.media_dir.iterdir():
        path.unlink()

    for m in (photo, voice):
        again = client.get(m["url"], headers=headers(customer))
        assert (again.status_code, again.content) == (200, before[m["id"]])
    maalem_side = client.get(f"/api/v1/maalem/jobs/{job['id']}/media/{photo['id']}", headers=headers(told))
    assert (maalem_side.status_code, maalem_side.content) == (200, before[photo["id"]])
    key = sql("SELECT storage_key FROM job_media WHERE id = :id", id=photo["id"])[0]["storage_key"]
    assert (settings.media_dir / key).is_file()


def test_an_upload_without_bytes_opens_from_disk_and_a_lost_one_is_not_found(client):
    """Uploads from before the database kept the bytes are only on the disk."""
    customer = make_user()
    media = upload(client, customer, jpeg_with_gps((50, 50)), "photo").json()
    sql("DELETE FROM job_media_files")
    assert client.get(media["url"], headers=headers(customer)).status_code == 200

    key = sql("SELECT storage_key FROM job_media WHERE id = :id", id=media["id"])[0]["storage_key"]
    (settings.media_dir / key).unlink()
    assert client.get(media["url"], headers=headers(customer)).status_code == 404


def test_rule_4_who_can_open_a_photo(client):
    customer = make_user("Fatima")
    stranger = make_user("Omar")
    told = make_maalem("Said")
    media = upload(client, customer, jpeg_with_gps((50, 50)), "photo").json()

    # Before it is attached to a job, only the owner can open it.
    assert client.get(media["url"], headers=headers(told)).status_code == 404

    job = send_job(client, customer, media_ids=[media["id"]])
    not_told = make_maalem("Late Comer")  # registered after the job went out
    assert client.get(media["url"], headers=headers(customer)).status_code == 200
    assert client.get(media["url"], headers=headers(told)).status_code == 200
    assert client.get(media["url"], headers=headers(stranger)).status_code == 404
    assert client.get(media["url"], headers=headers(not_told)).status_code == 404

    # A maalem with an offer, and the chosen maalem, keep access after the job is assigned.
    make_offer(job["id"], not_told)
    set_status(job["id"], "assigned", maalem_id=told, agreed_price=150)
    assert client.get(media["url"], headers=headers(told)).status_code == 200
    assert client.get(media["url"], headers=headers(not_told)).status_code == 200
    assert client.get(media["url"], headers=headers(stranger)).status_code == 404


def test_media_of_somebody_else_cannot_be_attached(client):
    owner = make_user("Fatima")
    thief = make_user("Omar")
    media = upload(client, owner, jpeg_with_gps((50, 50)), "photo").json()
    response = client.post(
        "/api/v1/jobs",
        json={
            "trade_id": "plumber",
            "problem_type_id": "leak",
            "media_ids": [media["id"]],
            "lat": 30.42,
            "lng": -9.577,
        },
        headers=headers(thief),
    )
    assert (response.status_code, response.json()) == (422, {"error": "bad_media"})
    assert sql("SELECT count(*) AS n FROM jobs")[0]["n"] == 0


def test_at_most_three_photos_and_one_voice(client):
    customer = make_user()
    photos = [upload(client, customer, jpeg_with_gps((20, 20)), "photo").json()["id"] for _ in range(4)]
    voices = [upload(client, customer, b"\x1a\x45\xdf\xa3" + b"\x00" * 50, "voice").json()["id"] for _ in range(2)]
    body = {"trade_id": "plumber", "problem_type_id": "leak", "lat": 30.42, "lng": -9.577}
    too_many = client.post("/api/v1/jobs", json={**body, "media_ids": photos}, headers=headers(customer))
    assert (too_many.status_code, too_many.json()) == (422, {"error": "too_many_media"})
    two_voices = client.post("/api/v1/jobs", json={**body, "media_ids": voices}, headers=headers(customer))
    assert two_voices.status_code == 422
    job = send_job(client, customer, media_ids=photos[:2] + voices[:1])
    assert [m["kind"] for m in job["media"]] == ["photo", "photo", "voice"]

    # PATCH can add one more photo, not two.
    path = f"/api/v1/jobs/{job['id']}"
    two_more = client.patch(path, json={"media_ids": photos[2:4]}, headers=headers(customer))
    assert two_more.status_code == 422
    added = client.patch(path, json={"media_ids": [photos[2]]}, headers=headers(customer))
    assert added.status_code == 200
    assert len(added.json()["media"]) == 4
