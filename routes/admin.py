from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from deps import require_role
from models.booking import Booking
from models.event import Event
from models.seat import VenueSeat
from models.user import User
from services import seat_service
import schemas

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/dashboard")
def admin_dashboard(
    db: Session = Depends(get_db),
    user=Depends(require_role("admin")),
):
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
    for ev in events:
        city_name = ev.city or "Other"
        city_counts[city_name] = city_counts.get(city_name, 0) + 1
    city_breakdown = [
        {"city": city, "count": count}
        for city, count in sorted(city_counts.items(), key=lambda x: -x[1])
    ]

    recent_bookings = []
    for b in bookings[:15]:
        seats_list = [t.seat_label for t in (b.tickets or []) if t.seat_label]
        recent_bookings.append(
            {
                "id": b.id,
                "event_id": b.event_id,
                "event_title": b.event.title if b.event else "Event",
                "attendee_name": b.attendee_name or (b.user.name if b.user else "Guest"),
                "attendee_email": b.attendee_email or (b.user.email if b.user else ""),
                "booking_mode": b.booking_mode or "quick",
                "ticket_count": len(b.tickets or []),
                "seats": seats_list,
                "total_amount": b.total_amount,
                "status": b.status,
                "created_at": b.created_at,
            }
        )

    return {
        "stats": {
            "total_events": len(events),
            "pending_count": len(pending_events),
            "approved_count": sum(1 for e in events if e.status == "approved"),
            "rejected_count": sum(1 for e in events if e.status == "rejected"),
            "platform_gmv": platform_gmv,
            "total_users": len(users),
            "total_bookings": len(confirmed_bookings),
        },
        "seat_stats": {
            "total": len(seats),
            "available": sum(1 for s in seats if s.status == "available"),
            "held": sum(1 for s in seats if s.status == "held"),
            "booked": sum(1 for s in seats if s.status == "booked"),
            "blocked": sum(1 for s in seats if s.status == "blocked"),
        },
        "city_breakdown": city_breakdown,
        "pending_events": pending_events,
        "all_events": all_events_out,
        "users": [schemas.UserOut.model_validate(u).model_dump() for u in users],
        "recent_bookings": recent_bookings,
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
        total_qty = tt.total_quantity if tt.total_quantity is not None else (sec.total_seats if sec else tt.available_quantity)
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

    ev_out = schemas.EventOut.model_validate(event).model_dump()
    ev_out["organizer"] = {
        "id": event.organizer.id if event.organizer else event.organizer_id,
        "name": event.organizer_name,
        "email": event.organizer_email,
    }
    ev_out["tier_inventory"] = tier_inventory
    ev_out["seat_stats"] = seat_stats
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
