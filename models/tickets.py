from sqlalchemy import Column, Integer, String, Boolean, ForeignKey
from database import Base
from sqlalchemy.orm import relationship
class BookingTickets(Base):
    __tablename__ = "booking_tickets"
    id = Column(Integer, primary_key=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"))
    ticket_type_id = Column(Integer, ForeignKey("ticket_types.id"))
    ticket_code = Column(String, unique=True)
    is_used = Column(Boolean, default=False)
    booking = relationship("Booking", back_populates="tickets")
    ticket_type = relationship("TicketType")