import os
from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory

os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPOSITORY_DIR = BACKEND_DIR.parent
ALEMBIC_CONFIG = BACKEND_DIR / "alembic.ini"


def test_alembic_paths_resolve_from_backend_and_repository_directories(monkeypatch):
    for working_directory in (BACKEND_DIR, REPOSITORY_DIR):
        monkeypatch.chdir(working_directory)
        config = Config(str(ALEMBIC_CONFIG))
        script_directory = ScriptDirectory.from_config(config)

        assert Path(config.get_main_option("script_location")) == BACKEND_DIR / "alembic"
        assert Path(config.get_main_option("prepend_sys_path")) == BACKEND_DIR
        assert config.get_main_option("path_separator") == "os"
        assert Path(script_directory.get_revision("head").path).is_relative_to(
            BACKEND_DIR / "alembic"
        )
