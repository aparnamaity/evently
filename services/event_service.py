from fastapi import HTTPException
from sqlalchemy.orm import Session
from models.event import Event, TicketType
from models.booking import Booking, Payment


def get_owned_event(db: Session, user, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")
    if user.role != "admin" and event.organizer_id != user.id:
        raise HTTPException(403, "You can only manage your own events")
    return event


def remove_event(db: Session, user, event_id: int):
    event = get_owned_event(db, user, event_id)
    if event.status == "cancelled":
        raise HTTPException(400, "Event is already cancelled")

    bookings = db.query(Booking).filter(Booking.event_id == event.id).all()

    try:
        # no bookings: safe to really delete
        if not bookings:
            db.query(TicketType).filter(
                TicketType.event_id == event.id
            ).delete(synchronize_session=False)
            db.delete(event)
            db.commit()
            return {"message": "Event deleted", "cancelled_bookings": 0}

        # has bookings: cancel the event and refund every confirmed booking
        cancelled = 0
        for b in bookings:
            if b.status == "confirmed":
                b.status = "cancelled"
                payment = db.query(Payment).filter(Payment.booking_id == b.id).first()
                if payment:
                    payment.status = "refunded"
                cancelled += 1

        event.status = "cancelled"
        db.commit()
        return {"message": "Event cancelled", "cancelled_bookings": cancelled}
    except Exception:
        db.rollback()
        raise