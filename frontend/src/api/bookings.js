/**
 * api/bookings.js
 * ---------------
 * Ticket booking, My Tickets retrieval, and booking cancellation.
 * Planned backend endpoints are marked with TODO(CONNECT).
 */
import { request, USE_MOCK } from './client';
import { mockDelay, mockStore } from '../mock/store';

/**
 * Create a booking from either:
 * - Quick Book (ticket_items: [{ ticket_type_id, name, price, quantity }])
 * - Seat Selection (seats: [{ id, ticketTypeId, tierName, price }])
 */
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
          (t) => String(t.id) === String(seat.ticketTypeId) || t.name === seat.tierName
        );
        if (ticketType && ticketType.available_quantity > 0) {
          ticketType.available_quantity -= 1;
        }
        const code = `EVT-${bookingId}-${seat.id}${Math.random()
          .toString(36)
          .slice(2, 4)
          .toUpperCase()}`;
        generatedTickets.push({
          id: ++mockStore.nextTicketId,
          booking_id: bookingId,
          ticket_type_id: ticketType?.id || seat.ticketTypeId,
          ticket_type_name: seat.tierName,
          seat_label: seat.id,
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

    const totalAmount = generatedTickets.reduce((sum, t) => sum + t.price, 0);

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
      total_amount: totalAmount,
      status: 'confirmed',
      created_at: new Date().toISOString(),
      tickets: generatedTickets,
    };

    mockStore.bookings.unshift(newBooking);

    // Also add tickets to organizer's attendee check-in list
    generatedTickets.forEach((t) => {
      mockStore.attendees.unshift({
        id: mockStore.attendees.length + 100,
        booking_id: bookingId,
        attendee_name: payload.attendee_name || 'Ananya Verma',
        attendee_email: payload.attendee_email || 'ananya@evently.in',
        event_title: event.title,
        ticket_type: t.ticket_type_name,
        seat_label: t.seat_label,
        ticket_code: t.ticket_code,
        is_used: false,
      });
    });

    return structuredClone(newBooking);
  }

  // TODO(CONNECT): POST /bookings
  return request('/bookings', {
    method: 'POST',
    body: payload,
  });
}

/**
 * Fetch current user's bookings and generated tickets.
 */
export async function getMyBookings() {
  if (USE_MOCK) {
    await mockDelay();
    return structuredClone(mockStore.bookings);
  }

  // TODO(CONNECT): GET /bookings/my
  return request('/bookings/my');
}

/**
 * Fetch a single booking (e.g., on the Booking Confirmation page).
 */
export async function getBookingById(bookingId) {
  if (USE_MOCK) {
    await mockDelay(250, 400);
    const found = mockStore.bookings.find((b) => String(b.id) === String(bookingId));
    if (!found) throw new Error('Booking not found');
    return structuredClone(found);
  }

  // TODO(CONNECT): GET /bookings/{id}
  return request(`/bookings/${bookingId}`);
}

/**
 * Cancel an existing booking.
 */
export async function cancelBooking(bookingId) {
  if (USE_MOCK) {
    await mockDelay();
    const booking = mockStore.bookings.find((b) => String(b.id) === String(bookingId));
    if (!booking) throw new Error('Booking not found');
    booking.status = 'cancelled';
    return structuredClone(booking);
  }

  // TODO(CONNECT): DELETE /bookings/{id}
  return request(`/bookings/${bookingId}`, {
    method: 'DELETE',
  });
}
