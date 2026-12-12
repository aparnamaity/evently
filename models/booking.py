from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy import func
from database import Base
from sqlalchemy.orm import relationship
class Booking(Base):
    __tablename__  = "bookings"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    event_id = Column(Integer, ForeignKey("events.id"))
    total_amount = Column(Integer)
    status = Column(String, default="pending")
    created_at = Column(DateTime, server_default=func.nonw())
    tickets = relationship("BookingTicket", back_populates="booking")
    event = relationship("Event")
class Payment(Base):
    __tablename__  = "payments"
    id = Column(Integer, primary_key=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"))
    amount = Column(Integer)
    status = Column(String, default="pending")
    transaction_ref = Column(String)  
    created_at = Column(DateTime, server_default=func.nonw())
    