from sqlalchemy.orm import Session
from models.tickets import BookingTicket
from models.event import Event
from models.user import User
import schemas

def verify_ticket(db: Session, user, data) -> schemas.VerifyOut:
    code = data.ticket_code.strip().upper()
    ticket = db.query(BookingTicket).filter(BookingTicket.ticket_code == code).first()
    if not ticket:
        return schemas.VerifyOut(result="invalid", message="Ticket not found")

    booking = ticket.booking
    event = db.get(Event, booking.event_id)

    # organizers can only check tickets for their own events (admin: any)
    if user.role != "admin" and event.organizer_id != user.id:
        return schemas.VerifyOut(result="invalid", message="Ticket not found")

    if data.event_id and data.event_id != event.id:
        return schemas.VerifyOut(result="wrong_event",
                                 message=f"This ticket is for '{event.title}'",
                                 event=event.title)

    attendee = db.get(User, booking.user_id)
    info = dict(attendee=attendee.name if attendee else None,
                event=event.title,
                category=ticket.ticket_type.name)

    if booking.status != "confirmed":
        return schemas.VerifyOut(result="cancelled",
                                 message="This booking was cancelled", **info)

    # mark as used only if it is still unused (safe even with two scans at once)
    updated = (db.query(BookingTicket)
               .filter(BookingTicket.id == ticket.id,
                       BookingTicket.is_used.is_(False))
               .update({BookingTicket.is_used: True}, synchronize_session=False))
    db.commit()

    if updated == 0:
        return schemas.VerifyOut(result="already_used",
                                 message="This ticket was already scanned", **info)
    return schemas.VerifyOut(result="valid", message="Entry allowed", **info)