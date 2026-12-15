from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import Base, engine
from models import booking, event, seat, tickets, user  # noqa: F401
from routes import admin, auth, bookings, events, organizer
from services.db_init import ensure_sqlite_columns

Base.metadata.create_all(bind=engine)
ensure_sqlite_columns()

app = FastAPI(title="Evently")


@app.get("/")
def read_root():
    return {"status": "ok"}


app.include_router(events.router)
app.include_router(auth.router)
app.include_router(bookings.router)
app.include_router(organizer.router)
app.include_router(admin.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
