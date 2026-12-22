"""
Demo Reset Utility
------------------
Clears all bookings, tickets, payments, and non-sample visitor events,
resets every VenueSeat to `available`, and restores every TicketType's
`available_quantity` to `total_quantity`.

Usage:
  python reset_demo.py
"""
from database import Base, Sessionlocal, engine
from models import booking, event, seat, tickets, user  # noqa: F401
from models.booking import Booking, Payment
from models.event import Event, TicketType
from models.seat import VenueLayout, VenueSeat
from models.tickets import BookingTicket
from seed import SAMPLE_EVENTS, seed_database
from services.db_init import ensure_database_schema


def reset_demo_state() -> dict:
    Base.metadata.create_all(bind=engine)
    ensure_database_schema()
    db = Sessionlocal()
    try:
        # Clear seat foreign-key references before deleting bookings/tickets
        db.query(VenueSeat).update(
            {
                VenueSeat.status: "available",
                VenueSeat.booking_id: None,
                VenueSeat.held_by_user_id: None,
                VenueSeat.hold_token: None,
                VenueSeat.hold_expires_at: None,
            },
            synchronize_session=False,
        )

        deleted_tickets = db.query(BookingTicket).delete(synchronize_session=False)
        deleted_payments = db.query(Payment).delete(synchronize_session=False)
        deleted_bookings = db.query(Booking).delete(synchronize_session=False)

        sample_titles = {item["title"].strip().lower() for item in SAMPLE_EVENTS}
        extra_events = [
            ev
            for ev in db.query(Event).all()
            if (ev.title or "").strip().lower() not in sample_titles
        ]
        deleted_events = 0
        for ev in extra_events:
            db.query(VenueSeat).filter(VenueSeat.event_id == ev.id).delete(synchronize_session=False)
            db.query(VenueLayout).filter(VenueLayout.event_id == ev.id).delete(synchronize_session=False)
            db.query(TicketType).filter(TicketType.event_id == ev.id).delete(synchronize_session=False)
            db.delete(ev)
            deleted_events += 1

        # Restore every sample TicketType stock to full total_quantity
        restored_tiers = 0
        for tt in db.query(TicketType).all():
            tt.available_quantity = tt.total_quantity or 0
            restored_tiers += 1

        db.commit()
    finally:
        db.close()

    # Restore any missing sample events or demo customer/organizer accounts without adding bookings back
    seed_database(reset=False, seed_sample_bookings=False)

    return {
        "deleted_tickets": deleted_tickets,
        "deleted_payments": deleted_payments,
        "deleted_bookings": deleted_bookings,
        "deleted_custom_events": deleted_events,
        "restored_ticket_tiers": restored_tiers,
    }


if __name__ == "__main__":
    summary = reset_demo_state()
    print("Demo reset complete:", summary)
