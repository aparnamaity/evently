from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
from deps import require_role
from models.booking import Booking
from models.event import Event
from models.seat import VenueSeat
from models.tickets import BookingTicket
from models.user import User
from services import ai_writer_service, event_service, ticket_service
import schemas

router = APIRouter(prefix="/organizer", tags=["Organizer"])
organizer_only = require_role("organizer")


@router.get("/dashboard")
def organizer_dashboard(
    db: Session = Depends(get_db),
    user=Depends(organizer_only),
):
    events = (
        db.query(Event)
        .filter(Event.organizer_id == user.id)
        .order_by(Event.event_date)
        .all()
    )
    event_ids = [ev.id for ev in events]

    category_totals = {}
    total_revenue = 0
    tickets_sold = 0

    for ev in events:
        for t in ev.ticket_types or []:
            sold = max(0, (t.total_quantity or 0) - (t.available_quantity or 0))
            rev = sold * (t.price or 0)
            tickets_sold += sold
            total_revenue += rev
            bucket = category_totals.setdefault(t.name, {"sold": 0, "revenue": 0})
            bucket["sold"] += sold
            bucket["revenue"] += rev

    attendees = []
    checked_in_count = 0
    if event_ids:
        rows = (
            db.query(BookingTicket, Booking, User, Event)
            .join(Booking, BookingTicket.booking_id == Booking.id)
            .join(User, Booking.user_id == User.id)
            .join(Event, Booking.event_id == Event.id)
            .filter(Booking.event_id.in_(event_ids), Booking.status == "confirmed")
            .order_by(Booking.created_at.desc())
            .all()
        )
        for t, b, u, ev in rows:
            if t.is_used:
                checked_in_count += 1
            attendees.append(
                {
                    "id": t.id,
                    "booking_id": b.id,
                    "attendee_name": b.attendee_name or u.name,
                    "attendee_email": b.attendee_email or u.email,
                    "event_id": ev.id,
                    "event_title": ev.title,
                    "ticket_type": t.ticket_type.name if t.ticket_type else "Standard",
                    "seat_label": t.seat_label or "GA",
                    "ticket_code": t.ticket_code,
                    "is_used": bool(t.is_used),
                }
            )

    # Seat summary per event for organizer visibility
    serialized_events = []
    for ev in events:
        seats = db.query(VenueSeat).filter(VenueSeat.event_id == ev.id).all()
        seat_stats = {
            "total": len(seats),
            "available": sum(1 for s in seats if s.status == "available"),
            "held": sum(1 for s in seats if s.status == "held"),
            "booked": sum(1 for s in seats if s.status == "booked"),
            "blocked": sum(1 for s in seats if s.status == "blocked"),
        }
        ev_dict = schemas.EventOut.model_validate(ev).model_dump()
        ev_dict["seat_stats"] = seat_stats
        serialized_events.append(ev_dict)

    return {
        "stats": {
            "total_revenue": total_revenue,
            "tickets_sold": tickets_sold,
            "active_events": sum(1 for e in events if e.status == "approved"),
            "checked_in": checked_in_count,
        },
        "sales_by_category": [
            {"name": name, "sold": info["sold"], "revenue": info["revenue"]}
            for name, info in category_totals.items()
        ],
        "attendees": attendees,
        "events": serialized_events,
    }


@router.post("/verify", response_model=schemas.VerifyOut)
def verify(
    data: schemas.VerifyIn,
    db: Session = Depends(get_db),
    user=Depends(organizer_only),
):
    return ticket_service.verify_ticket(db, user, data)


@router.post("/verify-ticket", response_model=schemas.VerifyOut)
def verify_ticket_alias(
    data: schemas.VerifyIn,
    db: Session = Depends(get_db),
    user=Depends(organizer_only),
):
    return ticket_service.verify_ticket(db, user, data)


@router.get("/events", response_model=List[schemas.EventOut])
def my_events(db: Session = Depends(get_db), user=Depends(organizer_only)):
    return (
        db.query(Event)
        .filter(Event.organizer_id == user.id)
        .order_by(Event.event_date)
        .all()
    )


@router.get("/events/{event_id}/sales")
def sales(
    event_id: int,
    db: Session = Depends(get_db),
    user=Depends(organizer_only),
):
    event = event_service.get_owned_event(db, user, event_id)
    categories, total_sold, revenue = [], 0, 0
    for t in event.ticket_types:
        sold = max(0, (t.total_quantity or 0) - (t.available_quantity or 0))
        categories.append(
            {
                "category": t.name,
                "price": t.price,
                "total": t.total_quantity,
                "sold": sold,
                "revenue": sold * t.price,
            }
        )
        total_sold += sold
        revenue += sold * t.price
    seats = db.query(VenueSeat).filter(VenueSeat.event_id == event_id).all()
    return {
        "event": event.title,
        "total_sold": total_sold,
        "revenue": revenue,
        "categories": categories,
        "seat_stats": {
            "total": len(seats),
            "available": sum(1 for s in seats if s.status == "available"),
            "held": sum(1 for s in seats if s.status == "held"),
            "booked": sum(1 for s in seats if s.status == "booked"),
            "blocked": sum(1 for s in seats if s.status == "blocked"),
        },
    }


@router.get("/events/{event_id}/attendees")
def attendees(
    event_id: int,
    db: Session = Depends(get_db),
    user=Depends(organizer_only),
):
    event_service.get_owned_event(db, user, event_id)
    rows = (
        db.query(BookingTicket, Booking, User)
        .join(Booking, BookingTicket.booking_id == Booking.id)
        .join(User, Booking.user_id == User.id)
        .filter(Booking.event_id == event_id, Booking.status == "confirmed")
        .all()
    )
    return [
        {
            "name": b.attendee_name or u.name,
            "email": b.attendee_email or u.email,
            "category": t.ticket_type.name if t.ticket_type else "Standard",
            "seat_label": t.seat_label or "GA",
            "ticket_code": t.ticket_code,
            "checked_in": bool(t.is_used),
        }
        for t, b, u in rows
    ]


@router.post(
    "/ai/description-suggestions",
    response_model=schemas.EventDescriptionAssistOut,
)
def description_suggestions(
    data: schemas.EventDescriptionAssistIn,
    user=Depends(organizer_only),
):
    return ai_writer_service.suggest_event_description(user.id, data)
