from datetime import datetime
from fastapi import HTTPException
from sqlalchemy.orm import Session
from models.booking import Booking, Payment
from models.event import Event, TicketType
from models.seat import VenueLayout, VenueSeat
from models.tickets import BookingTicket


def purge_expired_events(db: Session) -> int:
    """Permanently remove events whose scheduled date and time have already passed."""
    now = datetime.now()
    expired_ids = [
        row[0]
        for row in db.query(Event.id).filter(Event.event_date < now).all()
    ]
    if not expired_ids:
        return 0

    try:
        booking_ids = [
            row[0]
            for row in db.query(Booking.id).filter(Booking.event_id.in_(expired_ids)).all()
        ]
        ticket_type_ids = [
            row[0]
            for row in db.query(TicketType.id).filter(TicketType.event_id.in_(expired_ids)).all()
        ]

        if booking_ids:
            db.query(BookingTicket).filter(BookingTicket.booking_id.in_(booking_ids)).delete(
                synchronize_session=False
            )
            db.query(Payment).filter(Payment.booking_id.in_(booking_ids)).delete(
                synchronize_session=False
            )
        if ticket_type_ids:
            db.query(BookingTicket).filter(BookingTicket.ticket_type_id.in_(ticket_type_ids)).delete(
                synchronize_session=False
            )

        db.query(VenueSeat).filter(VenueSeat.event_id.in_(expired_ids)).delete(
            synchronize_session=False
        )
        db.query(VenueLayout).filter(VenueLayout.event_id.in_(expired_ids)).delete(
            synchronize_session=False
        )
        if booking_ids:
            db.query(Booking).filter(Booking.id.in_(booking_ids)).delete(
                synchronize_session=False
            )
        db.query(TicketType).filter(TicketType.event_id.in_(expired_ids)).delete(
            synchronize_session=False
        )
        db.query(Event).filter(Event.id.in_(expired_ids)).delete(
            synchronize_session=False
        )
        db.commit()
        return len(expired_ids)
    except Exception:
        db.rollback()
        raise


def get_owned_event(db: Session, user, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")
    if event.organizer_id != user.id:
        raise HTTPException(403, "You can only manage your own events")
    return event


def remove_event(db: Session, user, event_id: int):
    event = get_owned_event(db, user, event_id)
    if event.status == "cancelled":
        raise HTTPException(400, "Event is already cancelled")

    bookings = db.query(Booking).filter(Booking.event_id == event.id).all()

    try:
        # No bookings: safe to delete event, ticket types, and venue layout/seats
        if not bookings:
            db.query(VenueSeat).filter(VenueSeat.event_id == event.id).delete(
                synchronize_session=False
            )
            db.query(VenueLayout).filter(VenueLayout.event_id == event.id).delete(
                synchronize_session=False
            )
            db.query(TicketType).filter(TicketType.event_id == event.id).delete(
                synchronize_session=False
            )
            db.delete(event)
            db.commit()
            return {"message": "Event deleted", "cancelled_bookings": 0}

        # Has bookings: cancel the event, release seats, and refund every confirmed booking
        cancelled = 0
        for b in bookings:
            if b.status == "confirmed":
                b.status = "cancelled"
                payment = db.query(Payment).filter(Payment.booking_id == b.id).first()
                if payment:
                    payment.status = "refunded"
                cancelled += 1

        db.query(VenueSeat).filter(VenueSeat.event_id == event.id).update(
            {
                VenueSeat.status: "blocked",
                VenueSeat.held_by_user_id: None,
                VenueSeat.hold_token: None,
                VenueSeat.hold_expires_at: None,
            },
            synchronize_session=False,
        )
        event.status = "cancelled"
        db.commit()
        return {"message": "Event cancelled", "cancelled_bookings": cancelled}
    except Exception:
        db.rollback()
        raise
