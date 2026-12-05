from fastapi import FastAPI
from models import tickets
from database import engine, Base
from models import user
from models import booking, event
from routes import events

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Evently")

app.include_router(events.router)

