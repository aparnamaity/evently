from sqlalchemy.orm import Session
from models.event import Event
from models.tickets import BookingTicket
from models.user import User
import schemas


def verify_ticket(db: Session, user, data: schemas.VerifyIn) -> schemas.VerifyOut:
    code = data.ticket_code.strip().upper()
    if not code:
        return schemas.VerifyOut(
            status="invalid",
            result="invalid",
            message="Please enter a ticket code.",
        )

    ticket = db.query(BookingTicket).filter(BookingTicket.ticket_code == code).first()
    if not ticket:
        return schemas.VerifyOut(
            status="invalid",
            result="invalid",
            message=f'No ticket found matching "{code}".',
        )

    booking = ticket.booking
    event = db.get(Event, booking.event_id)

    # Organizers can only check tickets for their own events (admin: any)
    if user.role != "admin" and event.organizer_id != user.id:
        return schemas.VerifyOut(
            status="invalid",
            result="invalid",
            message="Ticket not found for your events.",
        )

    if data.event_id and data.event_id != event.id:
        return schemas.VerifyOut(
            status="wrong_event",
            result="wrong_event",
            message=f"This ticket is for '{event.title}'",
            event=event.title,
        )

    attendee = db.get(User, booking.user_id)
    attendee_name = booking.attendee_name or (attendee.name if attendee else "Guest")
    tier_name = ticket.ticket_type.name if ticket.ticket_type else "Standard"
    seat_label = ticket.seat_label or "GA"

    ticket_info = {
        "attendee_name": attendee_name,
        "attendee_email": booking.attendee_email or (attendee.email if attendee else ""),
        "event_title": event.title,
        "ticket_type": tier_name,
        "seat_label": seat_label,
        "ticket_code": ticket.ticket_code,
        "is_used": bool(ticket.is_used),
    }

    info = dict(
        attendee=attendee_name,
        event=event.title,
        category=tier_name,
        ticket=ticket_info,
    )

    if booking.status != "confirmed":
        return schemas.VerifyOut(
            status="cancelled",
            result="cancelled",
            message="This booking was cancelled.",
            **info,
        )

    if ticket.is_used:
        return schemas.VerifyOut(
            status="already_used",
            result="already_used",
            message="This ticket has already been checked in.",
            **info,
        )

    if not data.mark_used:
        return schemas.VerifyOut(
            status="valid",
            result="valid",
            message="Ticket is valid and ready for check-in.",
            **info,
        )

    # Mark as used atomically (safe even with two scans at once)
    updated = (
        db.query(BookingTicket)
        .filter(
            BookingTicket.id == ticket.id,
            BookingTicket.is_used.is_(False),
        )
        .update({BookingTicket.is_used: True}, synchronize_session=False)
    )
    db.commit()

    if updated == 0:
        return schemas.VerifyOut(
            status="already_used",
            result="already_used",
            message="This ticket was already scanned.",
            **info,
        )

    ticket_info["is_used"] = True
    return schemas.VerifyOut(
        status="valid",
        result="valid",
        message="Ticket verified & checked in successfully!",
        **info,
    )
