/**
 * api/bookings.js
 * ---------------
 * Ticket booking (Quick Book & Venue Seat Selection), My Tickets retrieval, and cancellation.
 */
import { request, USE_MOCK } from './client';
import { mockDelay, mockStore } from '../mock/store';

export async function createBooking(payload) {
  if (USE_MOCK) {
    await mockDelay(420, 600);
    const event = mockStore.events.find((e) => String(e.id) === String(payload.event_id));
    if (!event) throw new Error('Event no longer exists.');

    const bookingId = ++mockStore.nextBookingId;
    const generatedTickets = [];

    if (payload.seats && payload.seats.length > 0) {
      payload.seats.forEach((seat) => {
        const ticketType = event.ticket_types.find(
          (t) => String(t.id) === String(seat.ticket_type_id || seat.ticketTypeId) || t.name === (seat.tier_name || seat.tierName)
        );
        if (ticketType && ticketType.available_quantity > 0) {
          ticketType.available_quantity -= 1;
        }
        const label = seat.seat_code || seat.id;
        const code = `EVT-${bookingId}-${label}${Math.random()
          .toString(36)
          .slice(2, 4)
          .toUpperCase()}`;
        generatedTickets.push({
          id: ++mockStore.nextTicketId,
          booking_id: bookingId,
          ticket_type_id: ticketType?.id || seat.ticket_type_id || seat.ticketTypeId,
          ticket_type_name: seat.tier_name || seat.tierName,
          seat_label: label,
          price: seat.price,
          ticket_code: code,
          is_used: false,
        });
      });
    } else if (payload.items && payload.items.length > 0) {
      payload.items.forEach((item) => {
        const ticketType = event.ticket_types.find(
          (t) => String(t.id) === String(item.ticket_type_id)
        );
        if (ticketType) {
          if (ticketType.available_quantity < item.quantity) {
            throw new Error(`Not enough ${ticketType.name} tickets available.`);
          }
          ticketType.available_quantity -= item.quantity;
        }
        for (let i = 0; i < item.quantity; i += 1) {
          const randSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
          generatedTickets.push({
            id: ++mockStore.nextTicketId,
            booking_id: bookingId,
            ticket_type_id: item.ticket_type_id,
            ticket_type_name: item.name,
            seat_label: `${item.name.slice(0, 3).toUpperCase()}-${i + 1}`,
            price: item.price,
            ticket_code: `EVT-${bookingId}-${randSuffix}`,
            is_used: false,
          });
        }
      });
    } else {
      throw new Error('Select at least one ticket or seat before checking out.');
    }

    const subtotal = generatedTickets.reduce((sum, t) => sum + t.price, 0);
    const fee = Math.round(subtotal * 0.04);

    const newBooking = {
      id: bookingId,
      user_id: payload.user_id || 1,
      event_id: event.id,
      poster_url: event.poster_url || '',
      event_title: event.title,
      artist: event.artist,
      city: event.city,
      venue: event.venue,
      event_date: event.event_date,
      attendee_name: payload.attendee_name || 'Guest',
      attendee_email: payload.attendee_email || '',
      payment_method: payload.payment_method || 'UPI',
      payment_mode: 'demo',
      is_demo_payment: true,
      subtotal_amount: subtotal,
      convenience_fee: fee,
      total_amount: subtotal + fee,
      status: 'confirmed',
      created_at: new Date().toISOString(),
      tickets: generatedTickets,
    };

    mockStore.bookings.unshift(newBooking);
    return structuredClone(newBooking);
  }

  const body = {
    event_id: Number(payload.event_id),
    attendee_name: payload.attendee_name,
    attendee_email: payload.attendee_email,
    attendee_phone: payload.attendee_phone,
    payment_method: payload.payment_method || 'UPI',
    idempotency_key: payload.idempotency_key,
  };

  if (payload.seat_ids && payload.seat_ids.length > 0) {
    body.seat_ids = payload.seat_ids;
    if (payload.hold_token) body.hold_token = payload.hold_token;
  } else if (payload.seats && payload.seats.length > 0) {
    body.seat_ids = payload.seats.map((s) => s.id);
    if (payload.hold_token) body.hold_token = payload.hold_token;
  } else if (payload.items && payload.items.length > 0) {
    body.items = payload.items.map((item) => ({
      ticket_type_id: Number(item.ticket_type_id),
      quantity: Number(item.quantity),
    }));
  }

  return request('/bookings', {
    method: 'POST',
    body,
  });
}

export async function getMyBookings() {
  if (USE_MOCK) {
    await mockDelay();
    return structuredClone(mockStore.bookings);
  }

  return request('/bookings/my');
}

export async function getBookingById(bookingId) {
  if (USE_MOCK) {
    await mockDelay(250, 400);
    const found = mockStore.bookings.find((b) => String(b.id) === String(bookingId));
    if (!found) throw new Error('Booking not found');
    return structuredClone(found);
  }

  return request(`/bookings/${bookingId}`);
}

export async function cancelBooking(bookingId) {
  if (USE_MOCK) {
    await mockDelay();
    const booking = mockStore.bookings.find((b) => String(b.id) === String(bookingId));
    if (!booking) throw new Error('Booking not found');
    booking.status = 'cancelled';
    return structuredClone(booking);
  }

  return request(`/bookings/${bookingId}`, {
    method: 'DELETE',
  });
}
