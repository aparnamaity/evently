/**
 * api/organizer.js
 * ----------------
 * Organizer dashboard analytics, attendee check-in, ticket code verification,
 * and Admin event moderation endpoints.
 */
import { request, USE_MOCK } from './client';
import { mockDelay, mockStore } from '../mock/store';

export async function getOrganizerDashboard() {
  if (USE_MOCK) {
    await mockDelay();
    const myEvents = mockStore.events;
    const confirmedBookings = mockStore.bookings.filter((b) => b.status === 'confirmed');
    const totalRevenue =
      confirmedBookings.reduce((sum, b) => sum + b.total_amount, 0) + 184500;
    const ticketsSold =
      confirmedBookings.reduce((sum, b) => sum + (b.tickets?.length || 0), 0) + 92;
    const checkedInCount = mockStore.attendees.filter((a) => a.is_used).length;

    // Build sales per ticket category for lightweight CSS/SVG bar chart
    const categoryTotals = {
      VIP: { sold: 26, revenue: 103974 },
      Premium: { sold: 44, revenue: 96756 },
      General: { sold: 68, revenue: 67932 },
    };

    return {
      stats: {
        total_revenue: totalRevenue,
        tickets_sold: ticketsSold,
        active_events: myEvents.filter((e) => e.status === 'approved').length,
        checked_in: checkedInCount,
      },
      sales_by_category: Object.entries(categoryTotals).map(([name, info]) => ({
        name,
        ...info,
      })),
      attendees: structuredClone(mockStore.attendees),
      events: structuredClone(myEvents),
    };
  }

  // TODO(CONNECT): GET /organizer/dashboard
  return request('/organizer/dashboard');
}

/**
 * Verify a ticket code at the venue gate.
 * Returns { status: 'valid' | 'already_used' | 'invalid', ticket?: object, message: string }
 */
export async function verifyTicketCode(code, markUsed = false) {
  const cleanCode = (code || '').trim().toUpperCase();

  if (USE_MOCK) {
    await mockDelay(280, 450);
    if (!cleanCode) {
      return { status: 'invalid', message: 'Please enter a ticket code.' };
    }

    const attendee = mockStore.attendees.find(
      (a) => a.ticket_code.toUpperCase() === cleanCode
    );

    if (!attendee) {
      return {
        status: 'invalid',
        message: `No ticket found matching "${cleanCode}".`,
      };
    }

    if (attendee.is_used) {
      return {
        status: 'already_used',
        ticket: structuredClone(attendee),
        message: 'This ticket has already been checked in.',
      };
    }

    if (markUsed) {
      attendee.is_used = true;
      // Sync with user's booking ticket if present
      mockStore.bookings.forEach((b) => {
        b.tickets?.forEach((t) => {
          if (t.ticket_code.toUpperCase() === cleanCode) {
            t.is_used = true;
          }
        });
      });
    }

    return {
      status: 'valid',
      ticket: structuredClone(attendee),
      message: markUsed
        ? 'Ticket verified & checked in successfully!'
        : 'Ticket is valid and ready for check-in.',
    };
  }

  // TODO(CONNECT): POST /organizer/verify-ticket
  return request('/organizer/verify-ticket', {
    method: 'POST',
    body: { ticket_code: cleanCode, mark_used: markUsed },
  });
}

export async function getAdminOverview() {
  if (USE_MOCK) {
    await mockDelay();
    const events = structuredClone(mockStore.events);
    const pendingEvents = events.filter((e) => e.status === 'pending');
    const approvedEvents = events.filter((e) => e.status === 'approved');
    const rejectedEvents = events.filter((e) => e.status === 'rejected');

    const cityBreakdown = ['Mumbai', 'Bengaluru', 'Delhi', 'Kolkata'].map((city) => ({
      city,
      count: events.filter((e) => e.city === city).length,
    }));

    return {
      stats: {
        total_events: events.length,
        pending_count: pendingEvents.length,
        approved_count: approvedEvents.length,
        platform_gmv: 1485000,
        total_users: 4820,
      },
      city_breakdown: cityBreakdown,
      pending_events: pendingEvents,
      all_events: events,
      rejected_count: rejectedEvents.length,
    };
  }

  // TODO(CONNECT): GET /admin/dashboard
  return request('/admin/dashboard');
}

export async function moderateEvent(eventId, status) {
  if (USE_MOCK) {
    await mockDelay(280, 420);
    const ev = mockStore.events.find((e) => String(e.id) === String(eventId));
    if (!ev) throw new Error('Event not found');
    ev.status = status; // 'approved' | 'rejected'
    return structuredClone(ev);
  }

  // TODO(CONNECT): PATCH /admin/events/{id}
  return request(`/admin/events/${eventId}`, {
    method: 'PATCH',
    body: { status },
  });
}
