/**
 * api/events.js
 * -------------
 * Event discovery, filtering, ticket types, interactive venue seats, and event CRUD.
 */
import { request, resolveMediaUrl, USE_MOCK } from './client';
import { mockDelay, mockStore } from '../mock/store';
import { generateSeatLayout } from '../utils/seatLayout';

export async function uploadEventImages(files) {
  if (!files || files.length === 0) return [];
  if (USE_MOCK) {
    throw new Error('Image uploads require the FastAPI backend server (VITE_USE_MOCK=false).');
  }
  const formData = new FormData();
  files.forEach((file) => formData.append('files', file));
  const res = await request('/events/upload-images', {
    method: 'POST',
    body: formData,
  });
  return (res?.images || []).map((img) => ({
    ...img,
    resolved_url: resolveMediaUrl(img.url),
  }));
}

export async function getEvents(filters = {}) {
  if (USE_MOCK) {
    await mockDelay();
    const {
      q = '',
      city = '',
      category = '',
      date_from = '',
      date_to = '',
      includePending = false,
    } = filters;

    const query = q.trim().toLowerCase();

    return mockStore.events.filter((ev) => {
      if (!includePending && ev.status !== 'approved') return false;
      if (city && city !== 'All Cities' && ev.city.toLowerCase() !== city.toLowerCase()) {
        return false;
      }
      if (category && category !== 'All' && ev.category.toLowerCase() !== category.toLowerCase()) {
        return false;
      }
      if (query) {
        const hay = `${ev.title} ${ev.artist} ${ev.venue} ${ev.city} ${ev.category}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      if (date_from) {
        if (new Date(ev.event_date) < new Date(date_from)) return false;
      }
      if (date_to) {
        const end = new Date(date_to);
        end.setHours(23, 59, 59, 999);
        if (new Date(ev.event_date) > end) return false;
      }
      return true;
    });
  }

  return request('/events', {
    params: {
      q: filters.q,
      city: filters.city,
      category: filters.category && filters.category !== 'All' ? filters.category : undefined,
      date_from: filters.date_from,
      date_to: filters.date_to,
    },
  });
}

export async function getEventById(id) {
  if (USE_MOCK) {
    await mockDelay();
    const found = mockStore.events.find((e) => String(e.id) === String(id));
    if (!found) throw new Error('Event not found');
    return structuredClone(found);
  }

  return request(`/events/${id}`);
}

export async function getEventTickets(id) {
  if (USE_MOCK) {
    await mockDelay(250, 420);
    const found = mockStore.events.find((e) => String(e.id) === String(id));
    if (!found) throw new Error('Event not found');
    return structuredClone(found.ticket_types || []);
  }

  return request(`/events/${id}/tickets`);
}

export async function getEventSeats(id) {
  if (USE_MOCK) {
    await mockDelay(220, 380);
    const found = mockStore.events.find((e) => String(e.id) === String(id));
    if (!found) throw new Error('Event not found');
    const mockLayout = generateSeatLayout(found);
    const flatSeats = mockLayout.rows.flatMap((r) =>
      r.seats.map((s, idx) => ({
        id: idx + 1,
        seat_code: s.id,
        section: s.tierName,
        row_label: s.row,
        seat_number: s.number,
        ticket_type_id: s.ticketTypeId,
        tier_name: s.tierName,
        price: s.price,
        status: s.status,
        is_accessible: s.isAccessible,
        is_aisle_after: s.isAisleAfter,
        curve_offset: r.curveOffset,
        is_held_by_me: false,
      }))
    );
    return {
      layout_id: found.id,
      event_id: found.id,
      venue_name: found.venue,
      stage_label: 'MAIN STAGE',
      layout_type: 'arena',
      hold_duration_seconds: 900,
      sections: mockLayout.sections.map((sec) => ({
        section: sec.name,
        ticket_type_id: sec.id,
        tier_name: sec.name,
        price: sec.price,
        total_seats: flatSeats.filter((s) => s.tier_name === sec.name).length,
        available_seats: flatSeats.filter((s) => s.tier_name === sec.name && s.status === 'available').length,
        booked_seats: flatSeats.filter((s) => s.tier_name === sec.name && s.status === 'booked').length,
        held_seats: flatSeats.filter((s) => s.tier_name === sec.name && s.status === 'held').length,
        blocked_seats: 0,
      })),
      seats: flatSeats,
    };
  }

  return request(`/events/${id}/seats`);
}

export async function holdEventSeats(eventId, seatIds) {
  if (USE_MOCK) {
    await mockDelay(180, 260);
    return {
      event_id: Number(eventId),
      hold_token: `MOCK-HLD-${Date.now()}`,
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      hold_duration_seconds: 900,
      seats: [],
    };
  }

  return request(`/events/${eventId}/seats/hold`, {
    method: 'POST',
    body: { seat_ids: seatIds },
  });
}

export async function releaseEventSeats(eventId, payload = {}) {
  if (USE_MOCK) {
    return { released: 0 };
  }

  return request(`/events/${eventId}/seats/release`, {
    method: 'POST',
    body: payload,
  });
}

export async function createEvent(payload) {
  if (USE_MOCK) {
    await mockDelay();
    const newId = ++mockStore.nextEventId;
    const newEvent = {
      id: newId,
      organizer_id: 2,
      title: payload.title,
      artist: payload.artist,
      category: payload.category,
      city: payload.city,
      venue: payload.venue,
      event_date: payload.event_date,
      description: payload.description || '',
      poster_url: payload.poster_url || '',
      status: 'pending',
      featured: false,
      trending: false,
      ticket_types: (payload.ticket_types || []).map((tt, idx) => ({
        id: newId * 100 + idx + 1,
        name: tt.name,
        price: Number(tt.price),
        total_quantity: Number(tt.total_quantity || tt.available_quantity || 20),
        available_quantity: Number(tt.total_quantity || tt.available_quantity || 20),
      })),
    };
    mockStore.events.unshift(newEvent);
    return structuredClone(newEvent);
  }

  return request('/events', {
    method: 'POST',
    body: payload,
  });
}

export async function updateEvent(id, payload) {
  if (USE_MOCK) {
    await mockDelay();
    const found = mockStore.events.find((e) => String(e.id) === String(id));
    if (!found) throw new Error('Event not found');
    Object.assign(found, payload);
    return structuredClone(found);
  }

  return request(`/events/${id}`, {
    method: 'PUT',
    body: payload,
  });
}

export async function deleteEvent(id) {
  if (USE_MOCK) {
    await mockDelay();
    const idx = mockStore.events.findIndex((e) => String(e.id) === String(id));
    if (idx === -1) throw new Error('Event not found');
    mockStore.events.splice(idx, 1);
    return { message: 'Event deleted', cancelled_bookings: 0 };
  }

  return request(`/events/${id}`, {
    method: 'DELETE',
  });
}
