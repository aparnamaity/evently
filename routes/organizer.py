from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
from deps import require_role
from models.event import Event
from models.booking import Booking
from models.tickets import BookingTicket
from models.user import User
from services import ticket_service, event_service
import schemas

router = APIRouter(prefix="/organizer", tags=["Organizer"])
organizer_only = require_role("organizer", "admin")


@router.post("/verify", response_model=schemas.VerifyOut)
def verify(data: schemas.VerifyIn,
           db: Session = Depends(get_db),
           user=Depends(organizer_only)):
    return ticket_service.verify_ticket(db, user, data)


@router.get("/events", response_model=List[schemas.EventOut])
def my_events(db: Session = Depends(get_db), user=Depends(organizer_only)):
    return (db.query(Event)
            .filter(Event.organizer_id == user.id)
            .order_by(Event.event_date).all())


@router.get("/events/{event_id}/sales")
def sales(event_id: int,
          db: Session = Depends(get_db),
          user=Depends(organizer_only)):
    event = event_service.get_owned_event(db, user, event_id)
    categories, total_sold, revenue = [], 0, 0
    for t in event.ticket_types:
        sold = t.total_quantity - t.available_quantity
        categories.append({"category": t.name, "price": t.price,
                           "total": t.total_quantity, "sold": sold,
                           "revenue": sold * t.price})
        total_sold += sold
        revenue += sold * t.price
    return {"event": event.title, "total_sold": total_sold,
            "revenue": revenue, "categories": categories}


@router.get("/events/{event_id}/attendees")
def attendees(event_id: int,
              db: Session = Depends(get_db),
              user=Depends(organizer_only)):
    event_service.get_owned_event(db, user, event_id)
    rows = (db.query(BookingTicket, Booking, User)
            .join(Booking, BookingTicket.booking_id == Booking.id)
            .join(User, Booking.user_id == User.id)
            .filter(Booking.event_id == event_id, Booking.status == "confirmed")
            .all())
    return [{"name": u.name, "email": u.email,
             "category": t.ticket_type.name,
             "ticket_code": t.ticket_code, "checked_in": t.is_used}
            for t, b, u in rows]