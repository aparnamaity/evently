from fastapi import FastAPI
from models import tickets
from database import engine, Base
from models import user
from models import booking, event

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Evently")

@app.get("/")
def root():
    return {"message" : "Evently API running..."}