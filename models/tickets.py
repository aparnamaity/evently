from sqlalchemy import Boolean, Column, ForeignKey, Integer, String
from sqlalchemy.orm import relationship
from database import Base


class BookingTicket(Base):
    __tablename__ = "booking_tickets"

    id = Column(Integer, primary_key=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"))
    ticket_type_id = Column(Integer, ForeignKey("ticket_types.id"))
    venue_seat_id = Column(Integer, ForeignKey("venue_seats.id"), nullable=True)
    seat_label = Column(String, nullable=True)
    section_name = Column(String, nullable=True)
    row_label = Column(String, nullable=True)
    seat_number = Column(Integer, nullable=True)
    price = Column(Integer, default=0)
    ticket_code = Column(String, unique=True)
    is_used = Column(Boolean, default=False)

    booking = relationship("Booking", back_populates="tickets")
    ticket_type = relationship("TicketType")
    venue_seat = relationship("VenueSeat")
