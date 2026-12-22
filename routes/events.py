import json
import os
from datetime import date, datetime, time, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session
from database import get_db
from deps import get_current_user, get_optional_user, require_role
from models.event import Event, TicketType
from services import event_service, seat_service
from services.db_init import default_gallery_for_event, default_poster_for_category
import schemas

router = APIRouter(prefix="/events", tags=["Events"])

CATEGORY_ALIASES = {
    "concerts": ["concerts", "concert", "music"],
    "music": ["concerts", "concert", "music"],
    "festivals": ["festivals", "festival"],
    "festival": ["festivals", "festival"],
}


@router.get("", response_model=List[schemas.EventOut])
def list_events(
    q: Optional[str] = None,
    city: Optional[str] = None,
    category: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Event).filter(
        Event.status == "approved",
        Event.event_date >= datetime.now(),
    )

    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Event.title.ilike(like),
                Event.artist.ilike(like),
                Event.venue.ilike(like),
                Event.city.ilike(like),
                Event.category.ilike(like),
                Event.description.ilike(like),
            )
        )
    if city and city.lower() != "all cities":
        query = query.filter(Event.city.ilike(city.strip()))
    if category and category.lower() != "all":
        cat_clean = category.strip().lower()
        aliases = CATEGORY_ALIASES.get(cat_clean)
        if aliases:
            query = query.filter(or_(*[Event.category.ilike(a) for a in aliases]))
        else:
            query = query.filter(Event.category.ilike(category.strip()))
    if date_from:
        query = query.filter(Event.event_date >= datetime.combine(date_from, time.min))
    if date_to:
        query = query.filter(Event.event_date <= datetime.combine(date_to, time.max))

    return query.order_by(Event.event_date).all()


def _can_view_unapproved(event: Event, user) -> bool:
    if event.status == "approved":
        return True
    if not user:
        return False
    return user.role == "admin" or event.organizer_id == user.id


@router.get("/{event_id}", response_model=schemas.EventOut)
def get_event(
    event_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_optional_user),
):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event or not _can_view_unapproved(event, user):
        raise HTTPException(status_code=404, detail="Event not found")
    seat_service.release_expired_holds(db, event_id=event_id)
    db.refresh(event)
    return event


@router.get("/{event_id}/tickets", response_model=List[schemas.TicketTypeOut])
def get_tickets(
    event_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_optional_user),
):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event or not _can_view_unapproved(event, user):
        raise HTTPException(status_code=404, detail="Event not found")
    return event.ticket_types


@router.get("/{event_id}/seats", response_model=schemas.VenueLayoutOut)
def get_event_seats(
    event_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_optional_user),
):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event or not _can_view_unapproved(event, user):
        raise HTTPException(status_code=404, detail="Event not found")
    return seat_service.get_venue_layout(db, event_id, current_user=user)


@router.post("/{event_id}/seats/hold", response_model=schemas.SeatHoldOut)
def hold_event_seats(
    event_id: int,
    data: schemas.SeatHoldIn,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    return seat_service.hold_seats(db, event_id, user, data.seat_ids)


@router.post("/{event_id}/seats/release")
def release_event_seats(
    event_id: int,
    data: Optional[schemas.SeatReleaseIn] = None,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    payload = data or schemas.SeatReleaseIn()
    return seat_service.release_seats(
        db,
        event_id,
        user,
        hold_token=payload.hold_token,
        seat_ids=payload.seat_ids,
    )


@router.post("", response_model=schemas.EventOut, status_code=201)
def create_event(
    data: schemas.EventCreate,
    db: Session = Depends(get_db),
    user=Depends(require_role("organizer")),
):
    if seat_service.is_past_event(data.event_date):
        raise HTTPException(status_code=400, detail="Event date must be in the future.")

    poster = (data.poster_url or "").strip() or default_poster_for_category(data.category)
    gallery = (
        data.gallery_urls
        if data.gallery_urls
        else default_gallery_for_event(poster, data.category)
    )
    auto_approve = os.getenv("AUTO_APPROVE_EVENTS", "false").strip().lower() == "true"

    event = Event(
        title=data.title.strip(),
        artist=(data.artist or "").strip() or None,
        category=data.category.strip(),
        city=data.city.strip(),
        venue=data.venue.strip(),
        event_date=seat_service.normalize_naive_datetime(data.event_date),
        description=(data.description or "").strip() or f"{data.title} in {data.city}.",
        poster_url=poster,
        gallery_urls=json.dumps(gallery),
        organizer_id=user.id,
        status="approved" if auto_approve else "pending",
    )
    db.add(event)
    db.flush()

    for t in data.ticket_types:
        db.add(
            TicketType(
                event_id=event.id,
                name=t.name.strip(),
                price=t.price,
                total_quantity=t.total_quantity,
                available_quantity=t.total_quantity,
            )
        )
    db.commit()
    db.refresh(event)

    # Auto-generate an interactive venue seating layout for the new event
    seat_service.generate_venue_layout_for_event(db, event, pre_block_seats=False)
    db.refresh(event)
    return event


@router.put("/{event_id}", response_model=schemas.EventOut)
def update_event(
    event_id: int,
    data: schemas.EventUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_role("organizer")),
):
    event = event_service.get_owned_event(db, user, event_id)
    if event.status == "cancelled":
        raise HTTPException(400, "A cancelled event cannot be edited")

    updates = data.model_dump(exclude_unset=True)
    if "gallery_urls" in updates:
        val = updates.pop("gallery_urls")
        event.gallery_urls = json.dumps(val or [])
    if "event_date" in updates:
        updates["event_date"] = seat_service.normalize_naive_datetime(updates["event_date"])
    for field, value in updates.items():
        setattr(event, field, value)

    db.commit()
    db.refresh(event)
    return event


@router.delete("/{event_id}")
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    user=Depends(require_role("organizer")),
):
    return event_service.remove_event(db, user, event_id)
