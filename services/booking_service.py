import secrets
from datetime import datetime
from fastapi import HTTPException
from sqlalchemy.orm import Session
from models.event import Event, TicketType
from models.booking import Booking, Payment
from models.tickets import BookingTickets

MAX_TICKETS_PER_BOOKING = 6


def create_booking(db: Session, user, data):
    event = db.get(Event, data.event_id)
    if not event or event.status != "approved":
        raise HTTPException(404, "Event not found")
    if event.event_date < datetime.now():
        raise HTTPException(400, "This event has already happened")

    # merge repeated ticket types, then check the total limit
    wanted = {}
    for item in data.items:
        wanted[item.ticket_type_id] = wanted.get(item.ticket_type_id, 0) + item.quantity
    if sum(wanted.values()) > MAX_TICKETS_PER_BOOKING:
        raise HTTPException(400, f"You can book at most {MAX_TICKETS_PER_BOOKING} tickets at once")

    try:
        total = 0
        lines = []
        for tt_id, qty in wanted.items():
            tt = db.get(TicketType, tt_id)
            if not tt or tt.event_id != event.id:
                raise HTTPException(400, f"Ticket type {tt_id} does not belong to this event")

            # take the stock only if enough is left (one atomic step)
            updated = (
                db.query(TicketType)
                .filter(TicketType.id == tt_id, TicketType.available_quantity >= qty)
                .update(
                    {TicketType.available_quantity: TicketType.available_quantity - qty},
                    synchronize_session=False,
                )
            )
            if updated == 0:
                raise HTTPException(409, f"Not enough {tt.name} tickets left")

            total += tt.price * qty      # price always comes from the database
            lines.append((tt, qty))

        booking = Booking(user_id=user.id, event_id=event.id,
                          total_amount=total, status="pending")
        db.add(booking)
        db.flush()                       # gives booking.id

        payment = Payment(booking_id=booking.id, amount=total, status="pending",
                          transaction_ref=f"SIM-{secrets.token_hex(6).upper()}")
        db.add(payment)

        # simulated payment: always succeeds for now
        payment.status = "success"
        booking.status = "confirmed"

        for tt, qty in lines:
            for _ in range(qty):
                db.add(BookingTickets(
                    booking_id=booking.id,
                    ticket_type_id=tt.id,
                    ticket_code=f"EVT-{secrets.token_hex(5).upper()}",
                ))

        db.commit()
    except Exception:
        db.rollback()                    # undo stock changes, booking, everything
        raise

    db.refresh(booking)
    return booking


def cancel_booking(db: Session, user, booking_id: int):
    booking = db.get(Booking, booking_id)
    if not booking or booking.user_id != user.id:
        raise HTTPException(404, "Booking not found")
    if booking.status != "confirmed":
        raise HTTPException(400, "Only confirmed bookings can be cancelled")
    if any(t.is_used for t in booking.tickets):
        raise HTTPException(400, "Some tickets are already used")

    event = db.get(Event, booking.event_id)
    if event.event_date < datetime.now():
        raise HTTPException(400, "This event has already happened")

    try:
        counts = {}
        for t in booking.tickets:
            counts[t.ticket_type_id] = counts.get(t.ticket_type_id, 0) + 1
        for tt_id, qty in counts.items():
            db.query(TicketType).filter(TicketType.id == tt_id).update(
                {TicketType.available_quantity: TicketType.available_quantity + qty},
                synchronize_session=False,
            )

        booking.status = "cancelled"
        payment = db.query(Payment).filter(Payment.booking_id == booking.id).first()
        if payment:
            payment.status = "refunded"
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(booking)
    return booking