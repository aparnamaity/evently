from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

engine = create_engine(
    "sqlite:///./evently.db",
    connect_args = {"check_same_thread": False}
)

Sessionlocal = sessionmaker(bind=engine, autoflush = False)
Base = declarative_base()

def get_db():
    db = Sessionlocal()
    try: 
        yield db
    finally:
        db.close()