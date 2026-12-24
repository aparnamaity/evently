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
    event_service.purge_expired_events(db)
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
    attendees = []
    checked_in_count = 0
    per_event_metrics = {
        ev.id: {"bookings_count": 0, "tickets_sold": 0, "revenue": 0, "recent_bookings": []}
        for ev in events
    }

    if event_ids:
        confirmed_bookings = (
            db.query(Booking)
            .filter(Booking.event_id.in_(event_ids), Booking.status == "confirmed")
            .order_by(Booking.created_at.desc())
            .all()
        )
        for b in confirmed_bookings:
            paid_amount = (
                b.payment.amount
                if b.payment and b.payment.status == "success" and b.payment.amount is not None
                else (b.total_amount or b.subtotal_amount or 0)
            )
            b_ticket_count = len(b.tickets or []) or (b.quantity or 0)
            total_revenue += paid_amount

            bucket_ev = per_event_metrics.get(b.event_id)
            if bucket_ev is not None:
                bucket_ev["bookings_count"] += 1
                bucket_ev["tickets_sold"] += b_ticket_count
                bucket_ev["revenue"] += paid_amount
                if len(bucket_ev["recent_bookings"]) < 5:
                    customer_user = b.user
                    bucket_ev["recent_bookings"].append(
                        {
                            "id": b.id,
                            "attendee_name": b.attendee_name
                            or (customer_user.name if customer_user else "Customer"),
                            "attendee_email": b.attendee_email
                            or (customer_user.email if customer_user else ""),
                            "quantity": b_ticket_count,
                            "total_amount": paid_amount,
                            "created_at": b.created_at.isoformat() if b.created_at else None,
                        }
                    )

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
            tickets_sold += 1
            if t.is_used:
                checked_in_count += 1
            tier_name = t.ticket_type.name if t.ticket_type else (t.section_name or "Standard")
            ticket_price = t.price if t.price else (t.ticket_type.price if t.ticket_type else 0)
            bucket = category_totals.setdefault(tier_name, {"sold": 0, "revenue": 0})
            bucket["sold"] += 1
            bucket["revenue"] += ticket_price

            attendees.append(
                {
                    "id": t.id,
                    "booking_id": b.id,
                    "attendee_name": b.attendee_name or u.name,
                    "attendee_email": b.attendee_email or u.email,
                    "event_id": ev.id,
                    "event_title": ev.title,
                    "ticket_type": tier_name,
                    "seat_label": t.seat_label or "GA",
                    "ticket_code": t.ticket_code,
                    "is_used": bool(t.is_used),
                    "created_at": b.created_at.isoformat() if b.created_at else None,
                }
            )

    # Seat summary + synced booking stats per event for organizer visibility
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
        ev_metrics = per_event_metrics.get(
            ev.id, {"bookings_count": 0, "tickets_sold": 0, "revenue": 0, "recent_bookings": []}
        )
        ev_dict["bookings_count"] = ev_metrics["bookings_count"]
        ev_dict["tickets_sold"] = ev_metrics["tickets_sold"]
        ev_dict["revenue"] = ev_metrics["revenue"]
        ev_dict["recent_bookings"] = ev_metrics["recent_bookings"]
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
    confirmed_bookings = (
        db.query(Booking)
        .filter(Booking.event_id == event_id, Booking.status == "confirmed")
        .all()
    )
    revenue = sum(
        b.payment.amount
        if b.payment and b.payment.status == "success" and b.payment.amount is not None
        else (b.total_amount or b.subtotal_amount or 0)
        for b in confirmed_bookings
    )
    ticket_rows = (
        db.query(BookingTicket)
        .join(Booking, BookingTicket.booking_id == Booking.id)
        .filter(Booking.event_id == event_id, Booking.status == "confirmed")
        .all()
    )
    sold_by_tier = {}
    for row in ticket_rows:
        sold_by_tier[row.ticket_type_id] = sold_by_tier.get(row.ticket_type_id, 0) + 1

    categories, total_sold = [], 0
    for t in event.ticket_types:
        sold = sold_by_tier.get(t.id, 0)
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
