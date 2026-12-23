"""A signed-in browser for the browser tests, without Google. Only for APP_ENV=dev.

    python scripts/test_session.py "Fatima Zahra"   # a person of seed_dev.py
    python scripts/test_session.py --new            # first sign-in, the profile is still empty
"""

import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402
from starlette.responses import Response  # noqa: E402

from app.auth.sessions import create_session  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models import User  # noqa: E402


def main() -> None:
    if os.environ.get("APP_ENV", "").lower() != "dev":
        sys.exit("test_session.py runs only with APP_ENV=dev")
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    name = sys.argv[1]
    with SessionLocal() as db:
        if name == "--new":
            user = User(full_name="Salma Alaoui")
            db.add(user)
            db.flush()
        else:
            user = db.scalars(select(User).where(User.full_name == name).order_by(User.id)).first()
            if user is None:
                sys.exit(f"no test person {name!r}")
        response = Response()
        session = create_session(db, user, response)
        db.commit()
        cookie = response.headers["set-cookie"].split(";")[0].split("=", 1)[1]
        print(json.dumps({"id": user.id, "name": user.full_name, "cookie": cookie, "csrf": session.csrf_token}))


if __name__ == "__main__":
    main()
