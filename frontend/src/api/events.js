/**
 * api/events.js
 * -------------
 * Event discovery, filtering, ticket types, and event creation.
 * Notice how pages/components ONLY call these functions—never fetch() directly.
 */
import { request, USE_MOCK } from './client';
import { mockDelay, mockStore } from '../mock/store';

/**
 * Fetch public events with optional filters:
 * { q, city, category, date_from, date_to, includePending }
 */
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

  // TODO(CONNECT): GET /events?q=...&city=...&category=...&date_from=...&date_to=...
  return request('/events', {
    params: {
      q: filters.q,
      city: filters.city,
      category: filters.category,
      date_from: filters.date_from,
      date_to: filters.date_to,
    },
  });
}

/**
 * Fetch a single event by id (includes ticket_types[]).
 */
export async function getEventById(id) {
  if (USE_MOCK) {
    await mockDelay();
    const found = mockStore.events.find((e) => String(e.id) === String(id));
    if (!found) {
      throw new Error('Event not found');
    }
    return structuredClone(found);
  }

  // TODO(CONNECT): GET /events/{id}
  return request(`/events/${id}`);
}

/**
 * Fetch ticket types for a specific event.
 */
export async function getEventTickets(id) {
  if (USE_MOCK) {
    await mockDelay(250, 420);
    const found = mockStore.events.find((e) => String(e.id) === String(id));
    if (!found) throw new Error('Event not found');
    return structuredClone(found.ticket_types || []);
  }

  // TODO(CONNECT): GET /events/{id}/tickets
  return request(`/events/${id}/tickets`);
}

/**
 * Create a new event (Organizer).
 * Payload matches backend contract:
 * { title, artist, category, city, venue, event_date, description, poster_url, ticket_types[] }
 */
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
      status: 'pending', // Newly created events enter admin approval queue
      featured: false,
      trending: false,
      ticket_types: (payload.ticket_types || []).map((tt, idx) => ({
        id: newId * 100 + idx + 1,
        name: tt.name,
        price: Number(tt.price),
        available_quantity: Number(tt.available_quantity),
      })),
    };
    mockStore.events.unshift(newEvent);
    return structuredClone(newEvent);
  }

  // TODO(CONNECT): POST /events
  return request('/events', {
    method: 'POST',
    body: payload,
  });
}
