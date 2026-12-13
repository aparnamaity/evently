from fastapi import FastAPI
from models import tickets
from database import engine, Base
from models import user
from models import booking, event
from routes import events, auth, bookings, organizer, admin

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Evently")

@app.get("/")
def read_root():
    return {"status": "ok"}

app.include_router(events.router)
app.include_router(auth.router)
app.include_router(bookings.router)
app.include_router(organizer.router)
app.include_router(admin.router)


