from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from deps import require_role
from models.booking import Booking
from models.event import Event
from models.seat import VenueSeat
from models.tickets import BookingTicket
from models.user import User
from services import booking_service, event_service, seat_service
import schemas

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/dashboard")
def admin_dashboard(
    db: Session = Depends(get_db),
    user=Depends(require_role("admin")),
):
    event_service.purge_expired_events(db)
    seat_service.release_expired_holds(db)
    events = db.query(Event).order_by(Event.event_date).all()
    bookings = db.query(Booking).order_by(Booking.created_at.desc()).all()
    users = db.query(User).order_by(User.id).all()
    seats = db.query(VenueSeat).all()

    confirmed_bookings = [b for b in bookings if b.status == "confirmed"]
    platform_gmv = sum(b.total_amount or 0 for b in confirmed_bookings)

    pending_events = [
        schemas.EventOut.model_validate(e).model_dump()
        for e in events
        if e.status == "pending"
    ]
    all_events_out = [schemas.EventOut.model_validate(e).model_dump() for e in events]

    city_counts = {}
    sales_by_category = {}
    for ev in events:
        city_name = ev.city or "Other"
        city_counts[city_name] = city_counts.get(city_name, 0) + 1
        for t in ev.ticket_types or []:
            sold = max(0, (t.total_quantity or 0) - (t.available_quantity or 0))
            rev = sold * (t.price or 0)
            bucket = sales_by_category.setdefault(t.name, {"sold": 0, "revenue": 0})
            bucket["sold"] += sold
            bucket["revenue"] += rev

    city_breakdown = [
        {"city": city, "count": count}
        for city, count in sorted(city_counts.items(), key=lambda x: -x[1])
    ]

    # Organizer performance summary (read-only)
    organizers_out = []
    for u in users:
        if u.role == "organizer":
            org_events = [e for e in events if e.organizer_id == u.id]
            org_sold = 0
            org_rev = 0
            for ev in org_events:
                for t in ev.ticket_types or []:
                    sold = max(0, (t.total_quantity or 0) - (t.available_quantity or 0))
                    org_sold += sold
                    org_rev += sold * (t.price or 0)
            organizers_out.append(
                {
                    "id": u.id,
                    "name": u.name,
                    "email": u.email,
                    "total_events": len(org_events),
                    "approved_events": sum(1 for e in org_events if e.status == "approved"),
                    "pending_events": sum(1 for e in org_events if e.status == "pending"),
                    "tickets_sold": org_sold,
                    "total_revenue": org_rev,
                }
            )

    # Full read-only booking list with ticket & QR metadata
    recent_bookings = [
        booking_service.serialize_booking(b).model_dump()
        for b in bookings[:50]
    ]
    # Also attach compact `seats` helper array for quick table rendering
    for b_out in recent_bookings:
        b_out["ticket_count"] = len(b_out.get("tickets") or [])
        b_out["seats"] = [
            t.get("seat_label") for t in (b_out.get("tickets") or []) if t.get("seat_label")
        ]

    # Read-only attendee check-in roster across all events
    attendee_rows = (
        db.query(BookingTicket, Booking, User, Event)
        .join(Booking, BookingTicket.booking_id == Booking.id)
        .join(User, Booking.user_id == User.id)
        .join(Event, Booking.event_id == Event.id)
        .order_by(Booking.created_at.desc())
        .all()
    )
    attendees_out = []
    checked_in_count = 0
    for t, b, u, ev in attendee_rows:
        if b.status == "confirmed" and t.is_used:
            checked_in_count += 1
        attendees_out.append(
            {
                "id": t.id,
                "booking_id": b.id,
                "booking_status": b.status,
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

    total_tickets_sold = sum(v["sold"] for v in sales_by_category.values())

    return {
        "stats": {
            "total_events": len(events),
            "pending_count": len(pending_events),
            "approved_count": sum(1 for e in events if e.status == "approved"),
            "rejected_count": sum(1 for e in events if e.status == "rejected"),
            "platform_gmv": platform_gmv,
            "total_users": len(users),
            "total_organizers": len(organizers_out),
            "total_bookings": len(confirmed_bookings),
            "total_tickets_sold": total_tickets_sold,
            "checked_in_count": checked_in_count,
        },
        "seat_stats": {
            "total": len(seats),
            "available": sum(1 for s in seats if s.status == "available"),
            "held": sum(1 for s in seats if s.status == "held"),
            "booked": sum(1 for s in seats if s.status == "booked"),
            "blocked": sum(1 for s in seats if s.status == "blocked"),
        },
        "sales_by_category": [
            {"name": name, "sold": info["sold"], "revenue": info["revenue"]}
            for name, info in sales_by_category.items()
        ],
        "city_breakdown": city_breakdown,
        "pending_events": pending_events,
        "all_events": all_events_out,
        "organizers": organizers_out,
        "users": [schemas.UserOut.model_validate(u).model_dump() for u in users],
        "recent_bookings": recent_bookings,
        "attendees": attendees_out,
    }


@router.get("/events", response_model=List[schemas.EventOut])
def list_events(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    user=Depends(require_role("admin")),
):
    q = db.query(Event)
    if status:
        q = q.filter(Event.status == status)
    return q.order_by(Event.event_date).all()


@router.get("/events/{event_id}")
def get_admin_event_details(
    event_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_role("admin")),
):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")

    layout_data = seat_service.get_venue_layout(db, event_id, current_user=user)
    sections_by_tid = {s.ticket_type_id: s for s in layout_data.sections}

    tier_inventory = []
    for tt in event.ticket_types or []:
        sec = sections_by_tid.get(tt.id)
        total_qty = (
            tt.total_quantity
            if tt.total_quantity is not None
            else (sec.total_seats if sec else tt.available_quantity)
        )
        avail_qty = tt.available_quantity or 0
        tier_inventory.append(
            {
                "id": tt.id,
                "name": tt.name,
                "price": tt.price,
                "total_quantity": total_qty,
                "available_quantity": avail_qty,
                "booked_quantity": max(0, total_qty - avail_qty),
                "total_seats": sec.total_seats if sec else total_qty,
                "available_seats": sec.available_seats if sec else avail_qty,
                "held_seats": sec.held_seats if sec else 0,
                "booked_seats": sec.booked_seats if sec else max(0, total_qty - avail_qty),
                "blocked_seats": sec.blocked_seats if sec else 0,
            }
        )

    seats = layout_data.seats
    seat_stats = {
        "total": len(seats),
        "available": sum(1 for s in seats if s.status == "available"),
        "held": sum(1 for s in seats if s.status == "held"),
        "booked": sum(1 for s in seats if s.status == "booked"),
        "blocked": sum(1 for s in seats if s.status == "blocked"),
    }

    # Read-only attendee check-in list for this event
    att_rows = (
        db.query(BookingTicket, Booking, User)
        .join(Booking, BookingTicket.booking_id == Booking.id)
        .join(User, Booking.user_id == User.id)
        .filter(Booking.event_id == event_id)
        .order_by(Booking.created_at.desc())
        .all()
    )
    event_attendees = [
        {
            "id": t.id,
            "booking_id": b.id,
            "booking_status": b.status,
            "attendee_name": b.attendee_name or u.name,
            "attendee_email": b.attendee_email or u.email,
            "ticket_type": t.ticket_type.name if t.ticket_type else "Standard",
            "seat_label": t.seat_label or "GA",
            "ticket_code": t.ticket_code,
            "is_used": bool(t.is_used),
        }
        for t, b, u in att_rows
    ]

    ev_out = schemas.EventOut.model_validate(event).model_dump()
    ev_out["organizer"] = {
        "id": event.organizer.id if event.organizer else event.organizer_id,
        "name": event.organizer_name,
        "email": event.organizer_email,
    }
    ev_out["tier_inventory"] = tier_inventory
    ev_out["seat_stats"] = seat_stats
    ev_out["venue_layout"] = layout_data.model_dump()
    ev_out["event_attendees"] = event_attendees
    return ev_out


@router.patch("/events/{event_id}", response_model=schemas.EventOut)
@router.patch("/events/{event_id}/status", response_model=schemas.EventOut)
def set_event_status(
    event_id: int,
    data: schemas.StatusIn,
    db: Session = Depends(get_db),
    user=Depends(require_role("admin")),
):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")
    if event.status == "cancelled":
        raise HTTPException(400, "A cancelled event cannot be changed")

    if data.status == "rejected":
        reason = (data.rejection_reason or "").strip()
        if not reason:
            raise HTTPException(
                400,
                "Please provide a rejection reason when rejecting an event.",
            )
        event.rejection_reason = reason
    else:
        event.rejection_reason = None

    event.status = data.status
    db.commit()
    db.refresh(event)
    return event


@router.get("/users", response_model=List[schemas.UserOut])
def list_users(
    db: Session = Depends(get_db),
    user=Depends(require_role("admin")),
):
    return db.query(User).order_by(User.id).all()


@router.patch("/users/{user_id}/role", response_model=schemas.UserOut)
def set_user_role(
    user_id: int,
    data: schemas.RoleIn,
    db: Session = Depends(get_db),
    user=Depends(require_role("admin")),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "User not found")
    if target.id == user.id:
        raise HTTPException(400, "You cannot change your own role")
    target.role = data.role
    db.commit()
    db.refresh(target)
    return target
