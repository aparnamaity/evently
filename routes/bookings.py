from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from deps import get_current_user
from models.booking import Booking
from services import booking_service
import schemas

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.post("", response_model=schemas.BookingOut, status_code=201)
def book(
    data: schemas.BookingCreate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    return booking_service.create_booking(db, user, data)


@router.get("/my", response_model=List[schemas.BookingOut])
def my_bookings(
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    rows = (
        db.query(Booking)
        .filter(Booking.user_id == user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )
    return [booking_service.serialize_booking(b) for b in rows]


@router.get("/{booking_id}", response_model=schemas.BookingOut)
def get_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    booking = db.get(Booking, booking_id)
    if not booking or (booking.user_id != user.id and user.role != "admin"):
        raise HTTPException(404, "Booking not found")
    return booking_service.serialize_booking(booking)


@router.delete("/{booking_id}", response_model=schemas.BookingOut)
def cancel(
    booking_id: int,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
):
    return booking_service.cancel_booking(db, user, booking_id)
