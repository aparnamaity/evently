from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field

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

class SignupIn(BaseModel):
    name: str
    email: str
    password: str = Field(min_length=6)

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    role: str

class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    