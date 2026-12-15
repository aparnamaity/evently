from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy import func
from sqlalchemy.orm import relationship
from database import Base


class VenueLayout(Base):
    __tablename__ = "venue_layouts"

    id = Column(Integer, primary_key=True)
    event_id = Column(Integer, ForeignKey("events.id"), unique=True, nullable=False, index=True)
    name = Column(String, nullable=False)
    stage_label = Column(String, default="MAIN STAGE")
    layout_type = Column(String, default="arena")
    created_at = Column(DateTime, server_default=func.now())

    event = relationship("Event", back_populates="venue_layout")
    seats = relationship(
        "VenueSeat",
        back_populates="layout",
        cascade="all, delete-orphan",
        order_by="VenueSeat.row_label, VenueSeat.seat_number",
    )


class VenueSeat(Base):
    __tablename__ = "venue_seats"
    __table_args__ = (
        UniqueConstraint("event_id", "seat_code", name="uq_event_seat_code"),
    )

    id = Column(Integer, primary_key=True)
    layout_id = Column(Integer, ForeignKey("venue_layouts.id"), nullable=False, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False, index=True)
    ticket_type_id = Column(Integer, ForeignKey("ticket_types.id"), nullable=False)
    seat_code = Column(String, nullable=False)
    section = Column(String, nullable=False)
    row_label = Column(String, nullable=False)
    seat_number = Column(Integer, nullable=False)
    price = Column(Integer, nullable=False)
    status = Column(String, default="available", nullable=False)  # available | held | booked | blocked
    is_accessible = Column(Boolean, default=False)
    is_aisle_after = Column(Boolean, default=False)
    curve_offset = Column(Integer, default=0)
    held_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    hold_token = Column(String, nullable=True, index=True)
    hold_expires_at = Column(DateTime, nullable=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=True)

    layout = relationship("VenueLayout", back_populates="seats")
    ticket_type = relationship("TicketType")
