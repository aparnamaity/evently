from datetime import datetime
from typing import Optional, List, Literal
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

class BookingItemIn(BaseModel):
    ticket_type_id: int
    quantity: int = Field(ge=1, le=6)

class BookingCreate(BaseModel):
    event_id: int
    items: List[BookingItemIn] = Field(min_length=1)

class TicketTypeBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    price: int

class EventBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    city: str
    venue: str
    event_date: datetime
    poster_url: Optional[str] = None

class BookingTicketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    ticket_code: str
    is_used: bool
    ticket_type: TicketTypeBrief

class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    status: str
    total_amount: int
    created_at: datetime
    event: EventBrief
    tickets: List[BookingTicketOut] = []

class EventUpdate(BaseModel):
    title: Optional[str]=None
    artist: Optional[str]=None
    category: Optional[str]=None
    city: Optional[str]=None
    venue: Optional[str]=None
    event_date: Optional[datetime]=None
    description: Optional[str]=None
    poster_url: Optional[str]=None

class VerifyIn(BaseModel):
    ticket_code: str
    event_id: Optional[int] = None   # the event being checked at the gate

class VerifyOut(BaseModel):
    result: str    # valid | already_used | cancelled | wrong_event | invalid
    message: str
    attendee: Optional[str] = None
    event: Optional[str] = None
    category: Optional[str] = None

class StatusIn(BaseModel):
    status: Literal["approved", "rejected"]

class RoleIn(BaseModel):
    role: Literal["customer", "organizer", "admin"]