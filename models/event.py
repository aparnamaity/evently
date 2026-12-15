import json
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from database import Base


class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    organizer_id = Column(Integer, ForeignKey("users.id"))
    title = Column(String, nullable=False)
    artist = Column(String, index=True)
    category = Column(String, index=True)
    city = Column(String, index=True)
    venue = Column(String)
    event_date = Column(DateTime)
    description = Column(Text)
    poster_url = Column(String)
    gallery_urls = Column(Text, default="[]")
    featured = Column(Boolean, default=False)
    trending = Column(Boolean, default=False)
    status = Column(String, default="pending")
    rejection_reason = Column(Text, nullable=True)

    ticket_types = relationship(
        "TicketType", back_populates="event", cascade="all, delete-orphan"
    )
    organizer = relationship("User")
    venue_layout = relationship(
        "VenueLayout", back_populates="event", uselist=False, cascade="all, delete-orphan"
    )

    @property
    def gallery_list(self) -> list[str]:
        if not self.gallery_urls:
            return [self.poster_url] if self.poster_url else []
        try:
            parsed = json.loads(self.gallery_urls)
            if isinstance(parsed, list) and parsed:
                return parsed
        except (ValueError, TypeError):
            pass
        return [self.poster_url] if self.poster_url else []

    @property
    def organizer_name(self) -> str:
        if self.organizer and self.organizer.name:
            return self.organizer.name
        return "Evently Curated"

    @property
    def organizer_email(self) -> str | None:
        if self.organizer and self.organizer.email:
            return self.organizer.email
        return None


class TicketType(Base):
    __tablename__ = "ticket_types"

    id = Column(Integer, primary_key=True)
    event_id = Column(Integer, ForeignKey("events.id"))
    name = Column(String)
    price = Column(Integer)
    total_quantity = Column(Integer)
    available_quantity = Column(Integer)

    event = relationship("Event", back_populates="ticket_types")
