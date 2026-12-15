from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class TicketTypeCreate(BaseModel):
    name: str
    price: int = Field(ge=0)
    total_quantity: Optional[int] = Field(default=None, ge=1)
    available_quantity: Optional[int] = Field(default=None, ge=1)

    @model_validator(mode="after")
    def ensure_quantity(self):
        qty = self.total_quantity if self.total_quantity is not None else self.available_quantity
        if qty is None or qty < 1:
            raise ValueError("total_quantity must be at least 1")
        self.total_quantity = qty
        return self


class TicketTypeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    price: int
    total_quantity: Optional[int] = None
    available_quantity: int


class EventCreate(BaseModel):
    title: str
    artist: Optional[str] = None
    category: str
    city: str
    venue: str
    event_date: datetime
    description: Optional[str] = None
    poster_url: Optional[str] = None
    gallery_urls: Optional[List[str]] = None
    ticket_types: List[TicketTypeCreate] = Field(min_length=1)


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    organizer_id: Optional[int] = None
    organizer_name: Optional[str] = None
    organizer_email: Optional[str] = None
    title: str
    artist: Optional[str] = None
    category: str
    city: str
    venue: str
    event_date: datetime
    description: Optional[str] = None
    poster_url: Optional[str] = None
    gallery_urls: List[str] = Field(default_factory=list, validation_alias="gallery_list")
    featured: bool = False
    trending: bool = False
    status: str
    rejection_reason: Optional[str] = None
    ticket_types: List[TicketTypeOut] = []


class SignupIn(BaseModel):
    name: str = Field(min_length=2)
    email: str
    password: str = Field(min_length=6)
    role: Literal["customer", "organizer"] = "customer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    role: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class DemoLoginIn(BaseModel):
    role: Literal["customer", "organizer", "admin"]


class SeatOut(BaseModel):
    id: int
    seat_code: str
    section: str
    row_label: str
    seat_number: int
    ticket_type_id: int
    tier_name: str
    price: int
    status: str  # available | held | booked | blocked
    is_accessible: bool = False
    is_aisle_after: bool = False
    curve_offset: int = 0
    is_held_by_me: bool = False
    hold_expires_at: Optional[datetime] = None


class SeatSectionSummary(BaseModel):
    section: str
    ticket_type_id: int
    tier_name: str
    price: int
    total_seats: int
    available_seats: int
    booked_seats: int
    held_seats: int
    blocked_seats: int


class VenueLayoutOut(BaseModel):
    layout_id: int
    event_id: int
    venue_name: str
    stage_label: str
    layout_type: str
    hold_duration_seconds: int
    sections: List[SeatSectionSummary]
    seats: List[SeatOut]


class SeatHoldIn(BaseModel):
    seat_ids: List[int] = Field(min_length=1, max_length=6)


class SeatHoldOut(BaseModel):
    event_id: int
    hold_token: str
    expires_at: datetime
    hold_duration_seconds: int
    seats: List[SeatOut]


class SeatReleaseIn(BaseModel):
    hold_token: Optional[str] = None
    seat_ids: Optional[List[int]] = None


class BookingItemIn(BaseModel):
    ticket_type_id: int
    quantity: int = Field(ge=1, le=6)


class BookingCreate(BaseModel):
    event_id: int
    items: Optional[List[BookingItemIn]] = None
    seat_ids: Optional[List[int]] = None
    hold_token: Optional[str] = None
    attendee_name: Optional[str] = None
    attendee_email: Optional[str] = None
    attendee_phone: Optional[str] = None
    payment_method: Optional[str] = "UPI"
    idempotency_key: Optional[str] = None

    @model_validator(mode="after")
    def validate_items_or_seats(self):
        has_items = bool(self.items and len(self.items) > 0)
        has_seats = bool(self.seat_ids and len(self.seat_ids) > 0)
        if not has_items and not has_seats:
            raise ValueError("Provide either ticket items or seat_ids")
        if has_items and has_seats:
            raise ValueError("Provide either ticket items or seat_ids, not both")
        if has_seats and len(self.seat_ids) > 6:
            raise ValueError("You can book at most 6 seats at once")
        return self


class TicketTypeBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    price: int


class EventBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    artist: Optional[str] = None
    city: str
    venue: str
    event_date: datetime
    poster_url: Optional[str] = None


class BookingTicketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    booking_id: int
    ticket_type_id: int
    ticket_type_name: Optional[str] = None
    seat_label: Optional[str] = None
    section_name: Optional[str] = None
    row_label: Optional[str] = None
    seat_number: Optional[int] = None
    price: int = 0
    ticket_code: str
    is_used: bool
    ticket_type: TicketTypeBrief


class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    event_id: int
    status: str
    booking_mode: str = "quick"
    quantity: int = 1
    subtotal_amount: int = 0
    convenience_fee: int = 0
    total_amount: int
    attendee_name: Optional[str] = None
    attendee_email: Optional[str] = None
    attendee_phone: Optional[str] = None
    payment_method: Optional[str] = "UPI"
    payment_mode: str = "demo"
    is_demo_payment: bool = True
    transaction_ref: Optional[str] = None
    created_at: datetime
    event_title: Optional[str] = None
    artist: Optional[str] = None
    city: Optional[str] = None
    venue: Optional[str] = None
    event_date: Optional[datetime] = None
    poster_url: Optional[str] = None
    event: EventBrief
    tickets: List[BookingTicketOut] = []


class EventUpdate(BaseModel):
    title: Optional[str] = None
    artist: Optional[str] = None
    category: Optional[str] = None
    city: Optional[str] = None
    venue: Optional[str] = None
    event_date: Optional[datetime] = None
    description: Optional[str] = None
    poster_url: Optional[str] = None
    gallery_urls: Optional[List[str]] = None


class VerifyIn(BaseModel):
    ticket_code: str
    event_id: Optional[int] = None
    mark_used: bool = True


class VerifyOut(BaseModel):
    status: str
    result: str
    message: str
    attendee: Optional[str] = None
    event: Optional[str] = None
    category: Optional[str] = None
    ticket: Optional[dict] = None


class StatusIn(BaseModel):
    status: Literal["approved", "rejected"]
    rejection_reason: Optional[str] = Field(default=None, max_length=500)


class RoleIn(BaseModel):
    role: Literal["customer", "organizer", "admin"]


class EventDescriptionAssistIn(BaseModel):
    title: Optional[str] = Field(default="", max_length=160)
    category: Optional[str] = Field(default="", max_length=60)
    city: Optional[str] = Field(default="", max_length=80)
    venue: Optional[str] = Field(default="", max_length=120)
    artist: Optional[str] = Field(default="", max_length=120)
    description: str = Field(min_length=3, max_length=2500)
    mode: Literal["auto", "grammar", "clarity", "engaging"] = "auto"


class DescriptionSuggestionItem(BaseModel):
    id: str
    type: Literal["grammar", "clarity", "engaging"]
    title: str
    reason: str
    suggested_text: str


class EventDescriptionAssistOut(BaseModel):
    source: Literal["gemini", "openai", "builtin"]
    suggestions: List[DescriptionSuggestionItem]
