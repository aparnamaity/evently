import secrets
from datetime import datetime
from fastapi import HTTPException
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session
from models.booking import Booking, Payment
from models.event import Event, TicketType
from models.seat import VenueLayout, VenueSeat
from models.tickets import BookingTicket
from services import seat_service
import schemas

MAX_TICKETS_PER_BOOKING = 6


def serialize_booking(booking: Booking) -> schemas.BookingOut:
    ev = booking.event
    payment = booking.payment
    tickets_out = []
    for t in booking.tickets or []:
        tt = t.ticket_type
        tickets_out.append(
            schemas.BookingTicketOut(
                id=t.id,
                booking_id=t.booking_id,
                ticket_type_id=t.ticket_type_id,
                ticket_type_name=tt.name if tt else "Standard",
                seat_label=t.seat_label or (f"{tt.name[:3].upper()}" if tt else "GA"),
                section_name=t.section_name or (tt.name if tt else "Standard"),
                row_label=t.row_label,
                seat_number=t.seat_number,
                price=t.price if t.price else (tt.price if tt else 0),
                ticket_code=t.ticket_code,
                is_used=bool(t.is_used),
                ticket_type=schemas.TicketTypeBrief(
                    id=tt.id,
                    name=tt.name,
                    price=tt.price,
                ),
            )
        )

    return schemas.BookingOut(
        id=booking.id,
        user_id=booking.user_id,
        event_id=booking.event_id,
        status=booking.status,
        booking_mode=booking.booking_mode or "quick",
        quantity=booking.quantity or len(tickets_out),
        subtotal_amount=booking.subtotal_amount or booking.total_amount,
        convenience_fee=booking.convenience_fee or 0,
        total_amount=booking.total_amount,
        attendee_name=booking.attendee_name,
        attendee_email=booking.attendee_email,
        attendee_phone=booking.attendee_phone,
        payment_method=booking.payment_method or "UPI",
        payment_mode=payment.payment_mode if payment else "demo",
        is_demo_payment=bool(payment.is_demo) if payment else True,
        transaction_ref=payment.transaction_ref if payment else None,
        created_at=booking.created_at,
        event_title=ev.title if ev else "Event",
        artist=ev.artist if ev else None,
        city=ev.city if ev else "",
        venue=ev.venue if ev else "",
        event_date=ev.event_date if ev else None,
        poster_url=ev.poster_url if ev else None,
        event=schemas.EventBrief(
            id=ev.id,
            title=ev.title,
            artist=ev.artist,
            city=ev.city,
            venue=ev.venue,
            event_date=ev.event_date,
            poster_url=ev.poster_url,
        ),
        tickets=tickets_out,
    )


def create_booking(db: Session, user, data: schemas.BookingCreate) -> schemas.BookingOut:
    # Idempotency guard to prevent accidental duplicate bookings on double-submit
    if data.idempotency_key:
        existing = (
            db.query(Booking)
            .filter(
                Booking.user_id == user.id,
                Booking.idempotency_key == data.idempotency_key,
            )
            .first()
        )
        if existing:
            return serialize_booking(existing)

    event = db.get(Event, data.event_id)
    if not event or event.status != "approved":
        raise HTTPException(404, "Event not found")
    if seat_service.is_past_event(event.event_date):
        raise HTTPException(400, "This event has already happened")

    seat_service.release_expired_holds(db, event_id=event.id)

    if data.seat_ids:
        return _create_seat_booking(db, user, event, data)
    return _create_quick_booking(db, user, event, data)


def _create_seat_booking(db: Session, user, event: Event, data: schemas.BookingCreate) -> schemas.BookingOut:
    seat_ids = list(dict.fromkeys(data.seat_ids or []))
    if len(seat_ids) != len(data.seat_ids or []):
        raise HTTPException(400, "Duplicate seats in booking request")
    if len(seat_ids) > MAX_TICKETS_PER_BOOKING:
        raise HTTPException(400, f"You can book at most {MAX_TICKETS_PER_BOOKING} seats at once")

    try:
        seats = (
            db.query(VenueSeat)
            .filter(VenueSeat.event_id == event.id, VenueSeat.id.in_(seat_ids))
            .order_by(VenueSeat.row_label, VenueSeat.seat_number)
            .all()
        )
        if len(seats) != len(seat_ids):
            raise HTTPException(404, "One or more selected seats do not belong to this event")

        now_utc = seat_service._utc_now_naive()
        unavailable_codes = []
        counts_by_tier = {}
        subtotal = 0

        for s in seats:
            is_avail = s.status == "available"
            is_my_hold = (
                s.status == "held"
                and s.held_by_user_id == user.id
                and (s.hold_expires_at is None or s.hold_expires_at > now_utc)
                and (not data.hold_token or s.hold_token == data.hold_token)
            )
            if not (is_avail or is_my_hold):
                unavailable_codes.append(s.seat_code)
            counts_by_tier[s.ticket_type_id] = counts_by_tier.get(s.ticket_type_id, 0) + 1
            subtotal += s.price

        if unavailable_codes:
            raise HTTPException(
                409,
                f"Seat(s) {', '.join(unavailable_codes)} are no longer available or your hold expired.",
            )

        # Atomically decrement TicketType stock
        for tt_id, qty in counts_by_tier.items():
            updated_tt = (
                db.query(TicketType)
                .filter(TicketType.id == tt_id, TicketType.available_quantity >= qty)
                .update(
                    {TicketType.available_quantity: TicketType.available_quantity - qty},
                    synchronize_session=False,
                )
            )
            if updated_tt == 0:
                tt = db.get(TicketType, tt_id)
                raise HTTPException(409, f"Not enough {tt.name if tt else 'tier'} tickets left")

        convenience_fee = round(subtotal * 0.04)
        total_amount = subtotal + convenience_fee

        booking = Booking(
            user_id=user.id,
            event_id=event.id,
            quantity=len(seat_ids),
            subtotal_amount=subtotal,
            convenience_fee=convenience_fee,
            total_amount=total_amount,
            status="confirmed",
            booking_mode="seats",
            attendee_name=(data.attendee_name or user.name),
            attendee_email=(data.attendee_email or user.email),
            attendee_phone=data.attendee_phone,
            payment_method=data.payment_method or "UPI",
            idempotency_key=data.idempotency_key,
        )
        db.add(booking)
        db.flush()

        # Atomically lock and mark seats as booked
        hold_condition = and_(
            VenueSeat.status == "held",
            VenueSeat.held_by_user_id == user.id,
            or_(VenueSeat.hold_expires_at.is_(None), VenueSeat.hold_expires_at > now_utc),
        )
        if data.hold_token:
            hold_condition = and_(hold_condition, VenueSeat.hold_token == data.hold_token)

        updated_seats = (
            db.query(VenueSeat)
            .filter(
                VenueSeat.event_id == event.id,
                VenueSeat.id.in_(seat_ids),
                or_(VenueSeat.status == "available", hold_condition),
            )
            .update(
                {
                    VenueSeat.status: "booked",
                    VenueSeat.booking_id: booking.id,
                    VenueSeat.held_by_user_id: None,
                    VenueSeat.hold_token: None,
                    VenueSeat.hold_expires_at: None,
                },
                synchronize_session=False,
            )
        )
        if updated_seats != len(seat_ids):
            raise HTTPException(
                409,
                "One or more seats were just claimed by another customer. Please pick different seats.",
            )

        payment = Payment(
            booking_id=booking.id,
            amount=total_amount,
            status="success",
            payment_method=data.payment_method or "UPI",
            payment_mode="demo",
            is_demo=True,
            transaction_ref=f"DEMO-{secrets.token_hex(6).upper()}",
        )
        db.add(payment)

        for s in seats:
            db.add(
                BookingTicket(
                    booking_id=booking.id,
                    ticket_type_id=s.ticket_type_id,
                    venue_seat_id=s.id,
                    seat_label=s.seat_code,
                    section_name=s.section,
                    row_label=s.row_label,
                    seat_number=s.seat_number,
                    price=s.price,
                    ticket_code=f"EVT-{secrets.token_hex(5).upper()}",
                )
            )

        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(booking)
    return serialize_booking(booking)


def _create_quick_booking(db: Session, user, event: Event, data: schemas.BookingCreate) -> schemas.BookingOut:
    wanted = {}
    for item in data.items or []:
        wanted[item.ticket_type_id] = wanted.get(item.ticket_type_id, 0) + item.quantity
    if sum(wanted.values()) > MAX_TICKETS_PER_BOOKING:
        raise HTTPException(400, f"You can book at most {MAX_TICKETS_PER_BOOKING} tickets at once")

    try:
        subtotal = 0
        lines = []
        layout = db.query(VenueLayout).filter(VenueLayout.event_id == event.id).first()

        for tt_id, qty in wanted.items():
            tt = db.get(TicketType, tt_id)
            if not tt or tt.event_id != event.id:
                raise HTTPException(400, f"Ticket type {tt_id} does not belong to this event")

            # Verify enough unheld, unbooked seats exist before claiming stock
            assigned_seats = []
            if layout:
                candidate_seats = (
                    db.query(VenueSeat)
                    .filter(
                        VenueSeat.event_id == event.id,
                        VenueSeat.ticket_type_id == tt.id,
                        VenueSeat.status == "available",
                    )
                    .order_by(VenueSeat.id)
                    .limit(qty)
                    .all()
                )
                if len(candidate_seats) < qty:
                    raise HTTPException(
                        409,
                        f"Only {len(candidate_seats)} {tt.name} seat(s) currently available (others may be held or booked).",
                    )
                assigned_seats = candidate_seats

            updated = (
                db.query(TicketType)
                .filter(TicketType.id == tt_id, TicketType.available_quantity >= qty)
                .update(
                    {TicketType.available_quantity: TicketType.available_quantity - qty},
                    synchronize_session=False,
                )
            )
            if updated == 0:
                raise HTTPException(409, f"Not enough {tt.name} tickets left")

            subtotal += tt.price * qty
            lines.append((tt, qty, assigned_seats))

        convenience_fee = round(subtotal * 0.04)
        total_amount = subtotal + convenience_fee

        booking = Booking(
            user_id=user.id,
            event_id=event.id,
            quantity=sum(wanted.values()),
            subtotal_amount=subtotal,
            convenience_fee=convenience_fee,
            total_amount=total_amount,
            status="confirmed",
            booking_mode="quick",
            attendee_name=(data.attendee_name or user.name),
            attendee_email=(data.attendee_email or user.email),
            attendee_phone=data.attendee_phone,
            payment_method=data.payment_method or "UPI",
            idempotency_key=data.idempotency_key,
        )
        db.add(booking)
        db.flush()

        payment = Payment(
            booking_id=booking.id,
            amount=total_amount,
            status="success",
            payment_method=data.payment_method or "UPI",
            payment_mode="demo",
            is_demo=True,
            transaction_ref=f"DEMO-{secrets.token_hex(6).upper()}",
        )
        db.add(payment)

        for tt, qty, assigned_seats in lines:
            if assigned_seats:
                candidate_ids = [cs.id for cs in assigned_seats]
                claimed = (
                    db.query(VenueSeat)
                    .filter(
                        VenueSeat.id.in_(candidate_ids),
                        VenueSeat.status == "available",
                    )
                    .update(
                        {
                            VenueSeat.status: "booked",
                            VenueSeat.booking_id: booking.id,
                        },
                        synchronize_session=False,
                    )
                )
                if claimed != len(candidate_ids):
                    raise HTTPException(
                        409,
                        f"Selected {tt.name} seats were claimed by another customer. Please retry.",
                    )

            for idx in range(qty):
                seat_obj = assigned_seats[idx] if idx < len(assigned_seats) else None
                db.add(
                    BookingTicket(
                        booking_id=booking.id,
                        ticket_type_id=tt.id,
                        venue_seat_id=seat_obj.id if seat_obj else None,
                        seat_label=seat_obj.seat_code if seat_obj else f"{tt.name[:3].upper()}-{idx + 1}",
                        section_name=tt.name,
                        row_label=seat_obj.row_label if seat_obj else None,
                        seat_number=seat_obj.seat_number if seat_obj else None,
                        price=tt.price,
                        ticket_code=f"EVT-{secrets.token_hex(5).upper()}",
                    )
                )

        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(booking)
    return serialize_booking(booking)


def cancel_booking(db: Session, user, booking_id: int) -> schemas.BookingOut:
    booking = db.get(Booking, booking_id)
    if not booking or booking.user_id != user.id:
        raise HTTPException(404, "Booking not found")
    if booking.status != "confirmed":
        raise HTTPException(400, "Only confirmed bookings can be cancelled")
    if any(t.is_used for t in booking.tickets):
        raise HTTPException(400, "Some tickets are already used")

    event = db.get(Event, booking.event_id)
    if event and seat_service.is_past_event(event.event_date):
        raise HTTPException(400, "This event has already happened")

    try:
        counts = {}
        for t in booking.tickets:
            counts[t.ticket_type_id] = counts.get(t.ticket_type_id, 0) + 1
        for tt_id, qty in counts.items():
            db.query(TicketType).filter(TicketType.id == tt_id).update(
                {TicketType.available_quantity: TicketType.available_quantity + qty},
                synchronize_session=False,
            )

        # Release any VenueSeat rows associated with this booking
        db.query(VenueSeat).filter(VenueSeat.booking_id == booking.id).update(
            {
                VenueSeat.status: "available",
                VenueSeat.booking_id: None,
                VenueSeat.held_by_user_id: None,
                VenueSeat.hold_token: None,
                VenueSeat.hold_expires_at: None,
            },
            synchronize_session=False,
        )

        booking.status = "cancelled"
        payment = db.query(Payment).filter(Payment.booking_id == booking.id).first()
        if payment:
            payment.status = "refunded"
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(booking)
    return serialize_booking(booking)
