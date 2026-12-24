import logging
import os
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session
from database import Base, Sessionlocal, engine, get_db
from models import booking, event, seat, tickets, uploaded_image, user  # noqa: F401
from models.event import Event
from models.user import User
from routes import admin, auth, bookings, events, organizer
from services.admin_provisioning import ensure_env_admin
from services.db_init import ensure_sqlite_columns


def _build_allowed_origins() -> list[str]:
    origins: list[str] = []
    frontend_url = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
    if frontend_url:
        origins.append(frontend_url)

    raw_cors = os.getenv("CORS_ORIGINS", "")
    for item in raw_cors.split(","):
        cleaned = item.strip().rstrip("/")
        if cleaned and cleaned not in origins:
            origins.append(cleaned)

    if os.getenv("ENV", "development").strip().lower() != "production":
        for dev_origin in (
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
        ):
            if dev_origin not in origins:
                origins.append(dev_origin)

    return origins


def _seed_if_empty() -> None:
    # Always ensure an environment-configured administrator is provisioned securely
    db_admin = Sessionlocal()
    try:
        ensure_env_admin(db_admin)
    except ValueError as exc:
        logging.getLogger("evently.startup").error(
            "Skipping ADMIN_EMAIL/ADMIN_PASSWORD provisioning due to validation error: %s",
            exc,
        )
    finally:
        db_admin.close()

    if os.getenv("AUTO_SEED_IF_EMPTY", "true").strip().lower() == "false":
        return
    db = Sessionlocal()
    try:
        from services.event_service import purge_expired_events

        purge_expired_events(db)
        has_events = db.query(Event.id).first() is not None
    finally:
        db.close()

    # Seed sample events and demo accounts whenever events table is empty
    # (even if an env-configured admin user was provisioned first).
    if not has_events:
        from seed import seed_database

        seed_database(reset=False)
    else:
        from seed import sync_featured_demo_event

        sync_featured_demo_event()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns()
    _seed_if_empty()
    yield


app = FastAPI(title="Evently API", version="1.0.0", lifespan=lifespan)


@app.get("/")
def read_root():
    return {"status": "ok", "service": "Evently API", "docs": "/docs"}


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": engine.dialect.name}


app.include_router(events.router)
app.include_router(auth.router)
app.include_router(bookings.router)
app.include_router(organizer.router)
app.include_router(admin.router)

cors_origin_regex = os.getenv("CORS_ORIGIN_REGEX", r"^https://.*\.vercel\.app$").strip() or None

app.add_middleware(
    CORSMiddleware,
    allow_origins=_build_allowed_origins(),
    allow_origin_regex=cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
