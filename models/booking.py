from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy import func
from sqlalchemy.orm import relationship
from database import Base


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    event_id = Column(Integer, ForeignKey("events.id"))
    subtotal_amount = Column(Integer, default=0)
    convenience_fee = Column(Integer, default=0)
    total_amount = Column(Integer)
    quantity = Column(Integer, default=1)
    status = Column(String, default="pending")
    booking_mode = Column(String, default="quick")  # quick | seats
    attendee_name = Column(String, nullable=True)
    attendee_email = Column(String, nullable=True)
    attendee_phone = Column(String, nullable=True)
    payment_method = Column(String, default="UPI")
    idempotency_key = Column(String, nullable=True, index=True)
    created_at = Column(DateTime, server_default=func.now())

    tickets = relationship("BookingTicket", back_populates="booking", cascade="all, delete-orphan")
    event = relationship("Event")
    user = relationship("User")
    payment = relationship("Payment", back_populates="booking", uselist=False, cascade="all, delete-orphan")


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"))
    amount = Column(Integer)
    status = Column(String, default="pending")
    payment_method = Column(String, default="UPI")
    payment_mode = Column(String, default="demo")  # demo | live
    is_demo = Column(Boolean, default=True)
    transaction_ref = Column(String)
    created_at = Column(DateTime, server_default=func.now())

    booking = relationship("Booking", back_populates="payment")
