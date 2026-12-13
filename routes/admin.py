from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from deps import require_role
from models.event import Event
from models.user import User
import schemas

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/events", response_model=List[schemas.EventOut])
def list_events(status: Optional[str] = None,
                db: Session = Depends(get_db),
                user=Depends(require_role("admin"))):
    q = db.query(Event)
    if status:
        q = q.filter(Event.status == status)
    return q.order_by(Event.event_date).all()


@router.patch("/events/{event_id}/status", response_model=schemas.EventOut)
def set_event_status(event_id: int, data: schemas.StatusIn,
                     db: Session = Depends(get_db),
                     user=Depends(require_role("admin"))):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")
    if event.status == "cancelled":
        raise HTTPException(400, "A cancelled event cannot be changed")
    event.status = data.status
    db.commit()
    db.refresh(event)
    return event


@router.patch("/users/{user_id}/role", response_model=schemas.UserOut)
def set_user_role(user_id: int, data: schemas.RoleIn,
                  db: Session = Depends(get_db),
                  user=Depends(require_role("admin"))):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(404, "User not found")
    if target.id == user.id:
        raise HTTPException(400, "You cannot change your own role")
    target.role = data.role
    db.commit()
    db.refresh(target)
    return target