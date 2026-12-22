from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.bouch3ayb.router import router as bouch3ayb_router
from app.database import get_db
from app import user_part


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Each part can add its own start/stop work here.
    async with user_part.lifespan(app):
        yield


app = FastAPI(
    title="Website API",
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)
app.include_router(bouch3ayb_router)

user_part.install(app)  # person 3: /api/v1 requests of the normal user


@app.get("/api/health", tags=["health"])
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}
