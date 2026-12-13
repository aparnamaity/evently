from typing import Optional, List
from datetime import date, time, datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session
from database import get_db
from models.event import Event, TicketType
from deps import require_role
from services import event_service
import schemas

router = APIRouter(prefix="/events", tags=["Events"])

@router.get("", response_model=List[schemas.EventOut])
def list_events(
    q: Optional[str] = None,
    city: Optional[str] = None,
    category: Optional[str] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Event).filter(Event.status == "approved")

    if q:
        like = f"%{q}%"
        query = query.filter(or_(
           Event.title.ilike(like),
           Event.artist.ilike(like),
           Event.venue.ilike(like),  
           Event.city.ilike(like),  
        ))
    if city:
        query = query.filter(Event.city.ilike(city))
    if category:
        query = query.filter(Event.category.ilike(category))
    if date_from:
        query = query.filter(Event.event_date >= datetime.combine(date_from, time.min))
    if date_to:
        query = query.filter(Event.event_date <= datetime.combine(date_to, time.max))
   
    return query.order_by(Event.event_date).all()

@router.get("/{event_id}", response_model=schemas.EventOut)
def get_event(event_id: int, db: Session = Depends(get_db)):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return event

@router.get("/{event_id}/tickets", response_model=List[schemas.TicketTypeOut])
def get_tickets(event_id: int, db: Session = Depends(get_db)):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    return event.ticket_types

@router.post("", response_model=schemas.EventOut, status_code=201)
def create_event(data: schemas.EventCreate, 
                 db: Session = Depends(get_db),
                 user = Depends(require_role("organizer","admin"))):
    event = Event(
        **data.model_dump(exclude={"ticket_types"}),
        organizer_id = user.id,
        status = "approved" if user.role == "admin" else "pending"
    )
    db.add(event)
    db.flush()

    for t in data.ticket_types:
        db.add(TicketType(
            event_id = event.id,
            name=t.name,
            price=t.price,
            total_quantity = t.total_quantity,
            available_quantity = t.total_quantity,
        ))
    db.commit()
    db.refresh(event)
    return event

@router.put("/{event_id}", response_model=schemas.EventOut)
def update_event(event_id: int,
                 data: schemas.EventUpdate,
                 db: Session = Depends(get_db),
                 user=Depends(require_role("organizer", "admin"))):
    event = event_service.get_owned_event(db, user, event_id)
    if event.status == "cancelled":
        raise HTTPException(400, "A cancelled event cannot be edited")

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(event, field, value)

    db.commit()
    db.refresh(event)
    return event


@router.delete("/{event_id}")
def delete_event(event_id: int,
                 db: Session = Depends(get_db),
                 user=Depends(require_role("organizer", "admin"))):
    return event_service.remove_event(db, user, event_id)