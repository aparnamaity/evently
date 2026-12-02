from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from database import Base

class Event(Base):
    __tablename__ = "events"
    id = Column(Integer, primary_key = True, index = True)
    organizer_id = Column(Integer, ForeignKey("users.id"))
    title = Column(String, nullable = False)
    artist = Column(String,  index = True)
    category = Column(String,  index = True)
    city = Column(String,  index = True)
    venue = Column(String)
    event_date = Column(DateTime)
    description = Column(Text)
    poster_url = Column(String)
    status = Column(String, default = "pending")

class TicketType(Base):
    __tablename__ = "ticket_types"
    id = Column(Integer, primary_key=True)
    event_id = Column(Integer, ForeignKey("events.id"))
    name = Column(String)
    price = Column(Integer)
    total_quantity = Column(Integer)
    available_quantity = Column(Integer)
    