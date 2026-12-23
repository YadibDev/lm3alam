"""FastAPI in the Render container (start.sh): the migrations, then the server, in one process.

Render's free plan has a tenth of a CPU: importing the app twice (alembic, then uvicorn)
took a minute more. No WebSockets: the live updates are server-sent events.
"""

import uvicorn
from alembic import command
from alembic.config import Config

command.upgrade(Config("alembic.ini"), "head")
uvicorn.run("app.main:app", host="127.0.0.1", port=8000, access_log=False, ws="none")
