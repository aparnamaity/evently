/**
 * mock/store.js
 * -------------
 * In-memory reactive store used when VITE_USE_MOCK=true.
 * Keeping mutable mock state in one module lets Organizer event creation,
 * Customer booking/cancellation, Check-in verification, and Admin approvals
 * immediately reflect across all pages during your session.
 */
import {
  INITIAL_ATTENDEES,
  INITIAL_BOOKINGS,
  INITIAL_EVENTS,
  MOCK_USERS_BY_ROLE,
} from './data';

// Simulated network latency (300-600ms) so loading skeletons and states are genuinely exercised
export function mockDelay(min = 320, max = 560) {
  const ms = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const mockStore = {
  events: structuredClone(INITIAL_EVENTS),
  bookings: structuredClone(INITIAL_BOOKINGS),
  attendees: structuredClone(INITIAL_ATTENDEES),
  usersByRole: structuredClone(MOCK_USERS_BY_ROLE),
  nextEventId: 100,
  nextBookingId: 5010,
  nextTicketId: 9010,
};
