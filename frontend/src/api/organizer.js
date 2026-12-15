/**
 * api/organizer.js
 * ----------------
 * Organizer dashboard analytics, attendee check-in, ticket code verification,
 * and Admin event/user moderation endpoints.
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

  return request('/organizer/dashboard');
}

export async function verifyTicketCode(code, markUsed = false, eventId = null) {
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

  return request('/organizer/verify', {
    method: 'POST',
    body: {
      ticket_code: cleanCode,
      mark_used: markUsed,
      ...(eventId ? { event_id: Number(eventId) } : {}),
    },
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
      users: Object.values(mockStore.usersByRole),
      recent_bookings: [],
      seat_stats: { total: 0, available: 0, held: 0, booked: 0, blocked: 0 },
    };
  }

  return request('/admin/dashboard');
}

export async function getAdminEventDetails(eventId) {
  if (USE_MOCK) {
    await mockDelay(180, 280);
    const ev = mockStore.events.find((e) => String(e.id) === String(eventId));
    if (!ev) throw new Error('Event not found');
    const org = mockStore.usersByRole.organizer;
    return {
      ...structuredClone(ev),
      organizer: org,
      tier_inventory: (ev.ticket_types || []).map((tt) => ({
        id: tt.id,
        name: tt.name,
        price: tt.price,
        total_quantity: tt.total_quantity || tt.available_quantity,
        available_quantity: tt.available_quantity,
        booked_quantity: Math.max(
          0,
          (tt.total_quantity || tt.available_quantity) - tt.available_quantity
        ),
        total_seats: tt.total_quantity || tt.available_quantity,
        available_seats: tt.available_quantity,
        held_seats: 0,
        booked_seats: 0,
        blocked_seats: 0,
      })),
      seat_stats: { total: 0, available: 0, held: 0, booked: 0, blocked: 0 },
    };
  }

  return request(`/admin/events/${eventId}`);
}

export async function moderateEvent(eventId, status, rejectionReason = null) {
  if (USE_MOCK) {
    await mockDelay(280, 420);
    const ev = mockStore.events.find((e) => String(e.id) === String(eventId));
    if (!ev) throw new Error('Event not found');
    ev.status = status;
    ev.rejection_reason = status === 'rejected' ? rejectionReason : null;
    return structuredClone(ev);
  }

  return request(`/admin/events/${eventId}`, {
    method: 'PATCH',
    body: {
      status,
      ...(status === 'rejected' && rejectionReason
        ? { rejection_reason: rejectionReason }
        : {}),
    },
  });
}

export async function getDescriptionSuggestions(payload) {
  if (USE_MOCK) {
    await mockDelay(220, 350);
    const clean = (payload.description || '').trim();
    return {
      source: 'builtin',
      suggestions: [
        {
          id: 'grammar',
          type: 'grammar',
          title: 'Grammar & Polish',
          reason: 'Tightens punctuation and sentence structure while keeping your message intact.',
          suggested_text: clean.endsWith('.') ? clean : `${clean}.`,
        },
        {
          id: 'engaging',
          type: 'engaging',
          title: 'Make It More Engaging',
          reason: `Adds an inviting ${payload.category || 'live event'} opening tailored to ${
            payload.title || 'your event'
          }.`,
          suggested_text: `Experience ${payload.title || 'an unforgettable showcase'}${
            payload.venue ? ` live at ${payload.venue}` : ''
          }. ${clean.endsWith('.') ? clean : `${clean}.`} Reserve preferred seats for instant QR entry.`,
        },
      ],
    };
  }

  return request('/organizer/ai/description-suggestions', {
    method: 'POST',
    body: payload,
  });
}

export async function updateUserRole(userId, role) {
  if (USE_MOCK) {
    await mockDelay(200, 300);
    return { id: userId, role };
  }

  return request(`/admin/users/${userId}/role`, {
    method: 'PATCH',
    body: { role },
  });
}
