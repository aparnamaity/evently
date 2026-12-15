import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session
from models.event import Event, TicketType
from models.seat import VenueLayout, VenueSeat
import schemas

HOLD_DURATION_SECONDS = 15 * 60
MAX_SEATS_PER_ORDER = 6


def _utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _layout_meta_for_event(event: Event) -> tuple[str, str]:
    cat = (event.category or "").lower()
    if cat in {"theatre", "comedy"}:
        return "auditorium", "STAGE"
    if cat in {"sports"}:
        return "stadium", "PLAYING ARENA"
    if cat in {"conference", "workshops"}:
        return "auditorium", "KEYNOTE STAGE"
    if cat in {"festivals", "food", "cultural"}:
        return "amphitheatre", "FESTIVAL STAGE"
    return "arena", "MAIN STAGE"


def _section_name_for_tier(tier_name: str, row_idx: int, total_rows: int) -> str:
    low = (tier_name or "").lower()
    if "vip" in low:
        return "VIP"
    if "premium" in low or "gold" in low:
        return "Premium"
    if "standard" in low or "silver" in low:
        return "Standard"
    if "balcony" in low or "gallery" in low:
        return "Balcony"
    if "economy" in low:
        return "Economy"
    # Fallback for "General" or custom names: split rear rows into Standard & Balcony/Economy
    if row_idx >= max(2, total_rows - 2):
        return "Economy"
    return tier_name or "Standard"


def release_expired_holds(db: Session, event_id: Optional[int] = None) -> int:
    now = _utc_now_naive()
    query = db.query(VenueSeat).filter(
        VenueSeat.status == "held",
        VenueSeat.hold_expires_at.isnot(None),
        VenueSeat.hold_expires_at <= now,
    )
    if event_id is not None:
        query = query.filter(VenueSeat.event_id == event_id)

    released = query.update(
        {
            VenueSeat.status: "available",
            VenueSeat.held_by_user_id: None,
            VenueSeat.hold_token: None,
            VenueSeat.hold_expires_at: None,
        },
        synchronize_session=False,
    )
    if released:
        db.commit()
    return released


def generate_venue_layout_for_event(
    db: Session, event: Event, pre_block_seats: bool = False
) -> VenueLayout:
    existing = db.query(VenueLayout).filter(VenueLayout.event_id == event.id).first()
    if existing:
        return existing

    layout_type, stage_label = _layout_meta_for_event(event)
    layout = VenueLayout(
        event_id=event.id,
        name=event.venue or f"{event.title} Venue",
        stage_label=stage_label,
        layout_type=layout_type,
    )
    db.add(layout)
    db.flush()

    ticket_types = sorted(
        list(event.ticket_types or []),
        key=lambda t: t.price,
        reverse=True,
    )
    if not ticket_types:
        db.commit()
        db.refresh(layout)
        return layout

    # Build realistic rows for each tier from front (highest price) to back (lowest price)
    row_letters = list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
    row_cursor = 0
    seats_to_add: List[VenueSeat] = []

    for tier_idx, tt in enumerate(ticket_types):
        # Target up to 44 mapped seats per tier so the interactive SVG/DOM map stays crisp
        seat_budget = max(6, min(tt.total_quantity or 20, 44))
        # Choose balanced row width (10-16 seats per row)
        if tier_idx == 0:
            row_width = 10 if seat_budget <= 20 else 12
        elif tier_idx == 1:
            row_width = 12 if seat_budget <= 24 else 14
        else:
            row_width = 14 if seat_budget <= 28 else 16

        remaining = seat_budget
        while remaining > 0 and row_cursor < len(row_letters):
            count = min(row_width, remaining)
            # Ensure even-ish minimum width if leftover is tiny
            if count < 4 and remaining == count and seats_to_add:
                break
            row_label = row_letters[row_cursor]
            section_name = _section_name_for_tier(tt.name, row_cursor, 8)
            curve_offset = max(0, 12 - row_cursor * 2)
            aisle_after_num = count // 2

            for num in range(1, count + 1):
                seat_code = f"{row_label}{num}"
                is_accessible = row_cursor in (2, 4) and num in (1, count)
                is_blocked = False
                if pre_block_seats and row_cursor == 3 and num in (1, count):
                    # Sound/lighting console corner seats blocked from sale
                    is_blocked = True

                seats_to_add.append(
                    VenueSeat(
                        layout_id=layout.id,
                        event_id=event.id,
                        ticket_type_id=tt.id,
                        seat_code=seat_code,
                        section=section_name,
                        row_label=row_label,
                        seat_number=num,
                        price=tt.price,
                        status="blocked" if is_blocked else "available",
                        is_accessible=is_accessible,
                        is_aisle_after=(num == aisle_after_num),
                        curve_offset=curve_offset,
                    )
                )

            remaining -= count
            row_cursor += 1

    db.add_all(seats_to_add)
    db.commit()
    db.refresh(layout)
    return layout


def _serialize_seat(seat: VenueSeat, tier_name_map: dict, current_user_id: Optional[int]) -> schemas.SeatOut:
    is_held_by_me = (
        seat.status == "held"
        and current_user_id is not None
        and seat.held_by_user_id == current_user_id
    )
    return schemas.SeatOut(
        id=seat.id,
        seat_code=seat.seat_code,
        section=seat.section,
        row_label=seat.row_label,
        seat_number=seat.seat_number,
        ticket_type_id=seat.ticket_type_id,
        tier_name=tier_name_map.get(seat.ticket_type_id, seat.section),
        price=seat.price,
        status=seat.status,
        is_accessible=bool(seat.is_accessible),
        is_aisle_after=bool(seat.is_aisle_after),
        curve_offset=seat.curve_offset or 0,
        is_held_by_me=is_held_by_me,
        hold_expires_at=_as_utc(seat.hold_expires_at) if seat.status == "held" else None,
    )


def get_venue_layout(
    db: Session, event_id: int, current_user=None
) -> schemas.VenueLayoutOut:
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(404, "Event not found")

    release_expired_holds(db, event_id=event_id)
    layout = db.query(VenueLayout).filter(VenueLayout.event_id == event_id).first()
    if not layout:
        layout = generate_venue_layout_for_event(db, event, pre_block_seats=True)

    seats = (
        db.query(VenueSeat)
        .filter(VenueSeat.layout_id == layout.id)
        .order_by(VenueSeat.row_label, VenueSeat.seat_number)
        .all()
    )

    tier_name_map = {tt.id: tt.name for tt in (event.ticket_types or [])}
    current_user_id = current_user.id if current_user else None

    # Build section summaries preserving front-to-back row order
    sections_dict = {}
    for s in seats:
        key = (s.section, s.ticket_type_id)
        if key not in sections_dict:
            sections_dict[key] = {
                "section": s.section,
                "ticket_type_id": s.ticket_type_id,
                "tier_name": tier_name_map.get(s.ticket_type_id, s.section),
                "price": s.price,
                "total_seats": 0,
                "available_seats": 0,
                "booked_seats": 0,
                "held_seats": 0,
                "blocked_seats": 0,
            }
        bucket = sections_dict[key]
        bucket["total_seats"] += 1
        if s.status == "available":
            bucket["available_seats"] += 1
        elif s.status == "booked":
            bucket["booked_seats"] += 1
        elif s.status == "held":
            bucket["held_seats"] += 1
        else:
            bucket["blocked_seats"] += 1

    return schemas.VenueLayoutOut(
        layout_id=layout.id,
        event_id=event.id,
        venue_name=layout.name,
        stage_label=layout.stage_label,
        layout_type=layout.layout_type,
        hold_duration_seconds=HOLD_DURATION_SECONDS,
        sections=[schemas.SeatSectionSummary(**v) for v in sections_dict.values()],
        seats=[_serialize_seat(s, tier_name_map, current_user_id) for s in seats],
    )


def hold_seats(
    db: Session, event_id: int, user, seat_ids: List[int]
) -> schemas.SeatHoldOut:
    event = db.get(Event, event_id)
    if not event or event.status != "approved":
        raise HTTPException(404, "Event not found")
    if event.event_date < datetime.now():
        raise HTTPException(400, "This event has already happened")

    unique_ids = list(dict.fromkeys(seat_ids))
    if len(unique_ids) != len(seat_ids):
        raise HTTPException(400, "Duplicate seats cannot be selected")
    if len(unique_ids) > MAX_SEATS_PER_ORDER:
        raise HTTPException(400, f"You can hold at most {MAX_SEATS_PER_ORDER} seats at once")

    release_expired_holds(db, event_id=event_id)

    hold_token = f"HLD-{secrets.token_hex(8).upper()}"
    expires_at_naive = _utc_now_naive() + timedelta(seconds=HOLD_DURATION_SECONDS)

    try:
        # Release any prior active hold owned by this user for this event before placing a fresh hold
        (
            db.query(VenueSeat)
            .filter(
                VenueSeat.event_id == event_id,
                VenueSeat.status == "held",
                VenueSeat.held_by_user_id == user.id,
            )
            .update(
                {
                    VenueSeat.status: "available",
                    VenueSeat.held_by_user_id: None,
                    VenueSeat.hold_token: None,
                    VenueSeat.hold_expires_at: None,
                },
                synchronize_session=False,
            )
        )

        updated = (
            db.query(VenueSeat)
            .filter(
                VenueSeat.event_id == event_id,
                VenueSeat.id.in_(unique_ids),
                VenueSeat.status == "available",
            )
            .update(
                {
                    VenueSeat.status: "held",
                    VenueSeat.held_by_user_id: user.id,
                    VenueSeat.hold_token: hold_token,
                    VenueSeat.hold_expires_at: expires_at_naive,
                },
                synchronize_session=False,
            )
        )

        if updated != len(unique_ids):
            db.rollback()
            # Inspect which seats could not be held to provide a clear error message
            seats_found = (
                db.query(VenueSeat)
                .filter(VenueSeat.event_id == event_id, VenueSeat.id.in_(unique_ids))
                .all()
            )
            if len(seats_found) != len(unique_ids):
                raise HTTPException(404, "One or more selected seats do not exist for this event")
            unavailable = [s.seat_code for s in seats_found if s.status != "available"]
            raise HTTPException(
                409,
                f"Seat(s) {', '.join(unavailable)} are no longer available. Please pick different seats.",
            )

        db.commit()
    except HTTPException:
        raise
    except Exception:
        db.rollback()
        raise

    held_seats = (
        db.query(VenueSeat)
        .filter(VenueSeat.id.in_(unique_ids))
        .order_by(VenueSeat.row_label, VenueSeat.seat_number)
        .all()
    )
    tier_name_map = {tt.id: tt.name for tt in (event.ticket_types or [])}
    return schemas.SeatHoldOut(
        event_id=event_id,
        hold_token=hold_token,
        expires_at=_as_utc(expires_at_naive),
        hold_duration_seconds=HOLD_DURATION_SECONDS,
        seats=[_serialize_seat(s, tier_name_map, user.id) for s in held_seats],
    )


def release_seats(
    db: Session,
    event_id: int,
    user,
    hold_token: Optional[str] = None,
    seat_ids: Optional[List[int]] = None,
) -> dict:
    query = db.query(VenueSeat).filter(
        VenueSeat.event_id == event_id,
        VenueSeat.status == "held",
        VenueSeat.held_by_user_id == user.id,
    )
    if hold_token:
        query = query.filter(VenueSeat.hold_token == hold_token)
    if seat_ids:
        query = query.filter(VenueSeat.id.in_(seat_ids))

    released = query.update(
        {
            VenueSeat.status: "available",
            VenueSeat.held_by_user_id: None,
            VenueSeat.hold_token: None,
            VenueSeat.hold_expires_at: None,
        },
        synchronize_session=False,
    )
    db.commit()
    return {"released": released}
