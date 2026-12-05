from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict

class TicketTypeCreate(BaseModel):
    name: str
    price: int
    total_quantity: int

class TicketTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    price: int
    available_quantity: int 

class EventCreate(BaseModel):
    title: str
    artist: Optional[str]=None
    category: str
    city: str
    venue: str
    event_date: datetime
    description: Optional[str]=None
    poster_url: Optional[str]=None
    ticket_types: List[TicketTypeCreate]

class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    artist: Optional[str]=None
    category: str
    city: str
    venue: str
    event_date: datetime
    description: Optional[str]=None
    poster_url: Optional[str]=None
    status: str
    ticket_types: List[TicketTypeOut] = []
       