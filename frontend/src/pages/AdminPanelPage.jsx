import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Armchair,
  ArrowLeft,
  BarChart3,
  Calendar,
  Check,
  Clock,
  Eye,
  IndianRupee,
  Lock,
  Mail,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  getAdminEventDetails,
  getAdminOverview,
  moderateEvent,
  updateUserRole,
} from '../api/organizer';
import { useAuth } from '../context/AuthContext';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import {
  formatEventDate,
  formatEventTime,
  formatINR,
  getPriceRange,
} from '../utils/formatters';
import EventPoster from '../components/EventPoster';
import { EmptyState, ErrorState } from '../components/States';

const TABS = [
  { id: 'overview', label: 'Overview & Approvals', icon: BarChart3 },
  { id: 'events', label: 'Events & Seat Maps', icon: Sparkles },
  { id: 'bookings', label: 'Bookings & Tickets', icon: Ticket },
  { id: 'attendees', label: 'Attendee Check-In', icon: UserCheck },
  { id: 'users', label: 'Users & Organizers', icon: Users },
];

export default function AdminPanelPage() {
  const { user: currentUser } = useAuth();
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');

  // Selected event detail inspection (includes read-only seat layout & event attendees)
  const [selectedEventDetail, setSelectedEventDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Selected booking ticket QR inspection modal (read-only)
  const [inspectBooking, setInspectBooking] = useState(null);

  const [busyId, setBusyId] = useState(null);
  const [roleBusyId, setRoleBusyId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  // Filters
  const [eventSearch, setEventSearch] = useState('');
  const [eventStatusFilter, setEventStatusFilter] = useState('all');
  const [bookingSearch, setBookingSearch] = useState('');
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [attendeeStatusFilter, setAttendeeStatusFilter] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');

  useEffect(() => {
    recordStep('/admin', 'Admin Panel');
  }, [recordStep]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAdminOverview();
      setOverview(data);
    } catch (err) {
      setError(err.message || 'Unable to load admin overview.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [playError]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const openEventDetails = async (eventId) => {
    playClick();
    setDetailLoading(true);
    setDetailError('');
    try {
      const details = await getAdminEventDetails(eventId);
      setSelectedEventDetail(details);
    } catch (err) {
      playError();
      setDetailError(err.message || 'Could not load event details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const openRejectModal = (ev) => {
    playClick();
    setRejectTarget({ id: ev.id, title: ev.title });
    setRejectReason('');
    setRejectError('');
  };

  const handleModerate = async (eventId, status, rejectionReason = null) => {
    playClick();
    setBusyId(eventId);
    try {
      await moderateEvent(eventId, status, rejectionReason);
      if (status === 'approved') playSuccess();
      setRejectTarget(null);
      setRejectReason('');
      setRejectError('');
      if (selectedEventDetail && selectedEventDetail.id === eventId) {
        const refreshed = await getAdminEventDetails(eventId);
        setSelectedEventDetail(refreshed);
      }
      await loadOverview();
    } catch (err) {
      playError();
      if (status === 'rejected' && rejectTarget) {
        setRejectError(err.message || 'Could not reject event.');
      } else {
        setError(err.message || 'Action failed.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const submitRejectModal = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (!trimmed) {
      setRejectError('Please enter a clear rejection reason for the organizer.');
      return;
    }
    await handleModerate(rejectTarget.id, 'rejected', trimmed);
  };

  const handleRoleChange = async (userId, nextRole) => {
    playClick();
    setRoleBusyId(userId);
    try {
      await updateUserRole(userId, nextRole);
      playSuccess();
      await loadOverview();
    } catch (err) {
      playError();
      setError(err.message || 'Could not update role.');
    } finally {
      setRoleBusyId(null);
    }
  };

  const filteredEvents = useMemo(() => {
    const list = overview?.all_events || [];
    const q = eventSearch.trim().toLowerCase();
    return list.filter((ev) => {
      if (eventStatusFilter !== 'all' && ev.status !== eventStatusFilter) return false;
      if (q) {
        const hay = `${ev.title} ${ev.artist || ''} ${ev.city} ${ev.category} ${ev.organizer_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [overview, eventSearch, eventStatusFilter]);

  const filteredBookings = useMemo(() => {
    const list = overview?.recent_bookings || [];
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((b) =>
      `${b.id} ${b.event_title || ''} ${b.attendee_name || ''} ${b.attendee_email || ''} ${(b.seats || []).join(' ')} ${b.transaction_ref || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [overview, bookingSearch]);

  const filteredAttendees = useMemo(() => {
    const list = overview?.attendees || [];
    const q = attendeeSearch.trim().toLowerCase();
    return list.filter((a) => {
      if (attendeeStatusFilter === 'checked_in' && !a.is_used) return false;
      if (attendeeStatusFilter === 'pending' && (a.is_used || a.booking_status !== 'confirmed')) {
        return false;
      }
      if (q) {
        const hay = `${a.attendee_name} ${a.attendee_email} ${a.ticket_code} ${a.event_title} ${a.seat_label || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [overview, attendeeSearch, attendeeStatusFilter]);

  const filteredUsers = useMemo(() => {
    const list = overview?.users || [];
    const q = userSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      if (q) {
        const hay = `${u.name} ${u.email} ${u.role}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [overview, userSearch, userRoleFilter]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 animate-pulse space-y-6">
        <div className="h-10 w-56 bg-white/10 rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 glass-card bg-white/10" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <ErrorState message={error} onRetry={loadOverview} />
      </div>
    );
  }

  const {
    stats,
    city_breakdown = [],
    sales_by_category = [],
    pending_events = [],
    seat_stats = {},
    organizers = [],
    users = [],
  } = overview;
  const maxCityCount = Math.max(1, ...city_breakdown.map((c) => c.count));
  const maxCatRev = Math.max(1, ...sales_by_category.map((c) => c.revenue));

  const rejectModal = rejectTarget ? (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Reject ${rejectTarget.title}`}
    >
      <div className="w-full max-w-md glass-card p-6 space-y-4 animate-fade-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-rose-300 font-bold">
              Event Moderation
            </span>
            <h3 className="font-display font-bold text-lg text-white">
              Reject Event
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
              {rejectTarget.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRejectTarget(null)}
            aria-label="Close rejection dialog"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submitRejectModal} className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              'Incomplete venue or schedule details',
              'Ticket tier pricing or capacity issue',
              'Event details require verification',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setRejectReason(preset);
                  setRejectError('');
                }}
                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 transition-colors"
              >
                {preset}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="reject-reason-input" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Reason shown to organizer
            </label>
            <textarea
              id="reject-reason-input"
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                if (rejectError) setRejectError('');
              }}
              placeholder="Explain why this event was rejected and what the organizer should fix..."
              className="input-field !min-h-[90px] text-sm"
            />
          </div>

          {rejectError && (
            <p role="alert" className="text-xs text-rose-300">
              {rejectError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="btn-secondary !min-h-[40px] text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyId === rejectTarget.id}
              className="btn-primary !min-h-[40px] text-xs bg-rose-600 hover:bg-rose-500"
            >
              <X className="w-4 h-4" />
              {busyId === rejectTarget.id ? 'Rejecting...' : 'Confirm Reject'}
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  // Admin Event Detail Inspection View (Read-Only Organizer Data + Approve/Reject Actions)
  if (detailLoading || selectedEventDetail || detailError) {
    const ev = selectedEventDetail;
    const tiers = ev?.tier_inventory || [];
    const evSeats = ev?.seat_stats || { total: 0, available: 0, held: 0, booked: 0, blocked: 0 };
    const layoutSeats = ev?.venue_layout?.seats || [];
    const eventAttendees = ev?.event_attendees || [];

    // Group seats by row for compact read-only seat map preview
    const rowsByLabel = layoutSeats.reduce((acc, s) => {
      if (!acc[s.row_label]) acc[s.row_label] = [];
      acc[s.row_label].push(s);
      return acc;
    }, {});

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              playClick();
              setSelectedEventDetail(null);
              setDetailError('');
            }}
            className="btn-secondary !min-h-[42px] text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to {activeTab === 'overview' ? 'Pending Approvals' : 'Events & Seat Maps'}
          </button>

          {ev && ev.status !== 'cancelled' && (
            <div className="flex items-center gap-2.5">
              {ev.status !== 'approved' && (
                <button
                  type="button"
                  disabled={busyId === ev.id}
                  onClick={() => handleModerate(ev.id, 'approved')}
                  className="btn-primary !min-h-[42px] text-xs sm:text-sm"
                >
                  <Check className="w-4 h-4" />
                  {busyId === ev.id ? 'Updating...' : 'Approve Event'}
                </button>
              )}
              {ev.status !== 'rejected' && (
                <button
                  type="button"
                  disabled={busyId === ev.id}
                  onClick={() => openRejectModal(ev)}
                  className="btn-secondary !min-h-[42px] text-xs sm:text-sm text-rose-300 border-rose-500/35 hover:bg-rose-500/20"
                >
                  <X className="w-4 h-4" />
                  {busyId === ev.id ? 'Updating...' : 'Reject Event'}
                </button>
              )}
            </div>
          )}
        </div>

        {detailLoading ? (
          <div className="glass-card p-8 animate-pulse space-y-4">
            <div className="h-8 w-1/2 bg-white/10 rounded-xl" />
            <div className="h-56 bg-white/10 rounded-2xl" />
          </div>
        ) : detailError ? (
          <ErrorState
            message={detailError}
            onRetry={() => {
              setDetailError('');
              setSelectedEventDetail(null);
            }}
          />
        ) : ev ? (
          <div className="space-y-6">
            <div className="glass-card p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 aspect-[3/4] rounded-2xl overflow-hidden border border-white/15 bg-navy-950">
                <EventPoster event={ev} size="lg" eager />
              </div>

              <div className="lg:col-span-8 space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold capitalize ${
                      ev.status === 'approved'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                        : ev.status === 'rejected'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-400/35'
                        : ev.status === 'cancelled'
                        ? 'bg-slate-600/30 text-slate-300 border border-slate-500/35'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                    }`}
                  >
                    {ev.status}
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-slate-200 border border-white/15">
                    {ev.category}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-500/15 border border-indigo-400/30 text-indigo-200">
                    <Lock className="w-3 h-3" /> Read-Only Event Inspection
                  </span>
                </div>

                <div>
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
                    {ev.title}
                  </h1>
                  {ev.artist && (
                    <p className="text-base font-semibold text-brand-fuchsia mt-1">{ev.artist}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
                    <Calendar className="w-4 h-4 text-brand-violet shrink-0 mt-0.5" />
                    <div>
                      <span className="text-xs text-slate-400 block">Date &amp; Time</span>
                      <span className="font-semibold text-white">
                        {formatEventDate(ev.event_date)}
                      </span>
                      <span className="text-xs text-slate-300 block mt-0.5">
                        <Clock className="w-3 h-3 inline mr-1" />
                        {formatEventTime(ev.event_date)}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-brand-magenta shrink-0 mt-0.5" />
                    <div>
                      <span className="text-xs text-slate-400 block">Venue &amp; City</span>
                      <span className="font-semibold text-white">{ev.venue}</span>
                      <span className="text-xs text-slate-300 block mt-0.5">{ev.city}, India</span>
                    </div>
                  </div>
                </div>

                {/* Organizer Card */}
                <div className="p-4 rounded-2xl bg-[#101B3D]/70 border border-brand-violet/25 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-gradient flex items-center justify-center text-white shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 block">Organizer</span>
                      <span className="font-semibold text-white">
                        {ev.organizer?.name || ev.organizer_name || 'Evently Organizer'}
                      </span>
                    </div>
                  </div>
                  {(ev.organizer?.email || ev.organizer_email) && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                      <Mail className="w-3.5 h-3.5 text-brand-magenta" />
                      {ev.organizer?.email || ev.organizer_email}
                    </span>
                  )}
                </div>

                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Event Description
                  </h2>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {ev.description || 'No description provided.'}
                  </p>
                </div>

                {ev.status === 'rejected' && ev.rejection_reason && (
                  <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                    <strong className="text-rose-100">Rejection Reason: </strong>
                    {ev.rejection_reason}
                  </div>
                )}
              </div>
            </div>

            {/* Configured Ticket Tiers & Inventory (Read-Only) */}
            <div className="glass-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-xl text-white">
                    Ticket Tiers &amp; Seat Inventory
                  </h2>
                  <p className="text-xs text-slate-400">
                    Read-only view of organizer-configured prices and live seat stock
                  </p>
                </div>
                {evSeats.total > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300">
                      {evSeats.available} Avail
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300">
                      {evSeats.held} Held
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300">
                      {evSeats.booked} Booked
                    </span>
                    {evSeats.blocked > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-600/30 text-slate-300">
                        {evSeats.blocked} Blocked
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                      <th className="py-3 pr-4">Ticket Tier</th>
                      <th className="py-3 pr-4">Price</th>
                      <th className="py-3 pr-4">Total Seats</th>
                      <th className="py-3 pr-4">Available</th>
                      <th className="py-3 pr-4">Held</th>
                      <th className="py-3">Booked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {tiers.map((tier) => (
                      <tr key={tier.id} className="hover:bg-white/[0.03]">
                        <td className="py-3 pr-4 font-bold text-white">{tier.name}</td>
                        <td className="py-3 pr-4 font-semibold text-brand-fuchsia">
                          {formatINR(tier.price)}
                        </td>
                        <td className="py-3 pr-4 text-slate-200">{tier.total_quantity}</td>
                        <td className="py-3 pr-4 text-emerald-300 font-semibold">
                          {tier.available_seats}
                        </td>
                        <td className="py-3 pr-4 text-amber-300">{tier.held_seats}</td>
                        <td className="py-3 text-rose-300 font-semibold">{tier.booked_seats}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Read-Only Seat Layout Preview */}
            {layoutSeats.length > 0 && (
              <div className="glass-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Armchair className="w-5 h-5 text-brand-magenta" />
                    <h2 className="font-display font-bold text-xl text-white">
                      Venue Seat Layout (Read-Only)
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-emerald-500/40 border border-emerald-400" />
                      Available
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-amber-400/40 border border-amber-400" />
                      Held
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-rose-500/50 border border-rose-400" />
                      Booked
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded bg-slate-600/60 border border-slate-500" />
                      Blocked
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl bg-surface-950/75 border border-white/10 p-4 space-y-1.5">
                  <div className="text-center text-[10px] font-bold uppercase tracking-[0.25em] text-brand-fuchsia pb-2">
                    {ev.venue_layout?.stage_label || 'STAGE'}
                  </div>
                  {Object.entries(rowsByLabel).map(([rowLabel, rowSeats]) => (
                    <div key={rowLabel} className="flex items-center justify-center gap-1 min-w-max">
                      <span className="w-6 text-[10px] font-bold text-slate-400 text-right mr-1">
                        {rowLabel}
                      </span>
                      {rowSeats.map((s) => {
                        const cls =
                          s.status === 'booked'
                            ? 'bg-rose-600/40 border-rose-500/60 text-rose-200'
                            : s.status === 'held'
                            ? 'bg-amber-400/30 border-amber-400 text-amber-100'
                            : s.status === 'blocked'
                            ? 'bg-slate-700/60 border-slate-600 text-slate-400'
                            : 'bg-emerald-500/25 border-emerald-400/70 text-emerald-100';
                        return (
                          <span
                            key={s.id}
                            title={`${s.seat_code} · ${s.tier_name} · ${formatINR(s.price)} (${s.status})`}
                            className={`w-6 h-6 rounded border text-[9px] font-semibold inline-flex items-center justify-center ${cls}`}
                          >
                            {s.seat_number}
                          </span>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Read-Only Event Attendees */}
            <div className="glass-card p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-white">
                Event Attendees &amp; Check-In ({eventAttendees.length})
              </h2>
              {eventAttendees.length === 0 ? (
                <p className="text-sm text-slate-400">No attendees booked for this event yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                        <th className="py-2.5 pr-3">Attendee</th>
                        <th className="py-2.5 pr-3">Tier / Seat</th>
                        <th className="py-2.5 pr-3">Ticket Code</th>
                        <th className="py-2.5">Check-In</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {eventAttendees.map((att) => (
                        <tr key={att.id}>
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold text-white">{att.attendee_name}</div>
                            <div className="text-xs text-slate-400">{att.attendee_email}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-200">
                            {att.ticket_type} · <strong>{att.seat_label}</strong>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-xs text-brand-fuchsia">
                            {att.ticket_code}
                          </td>
                          <td className="py-2.5">
                            {att.booking_status === 'cancelled' ? (
                              <span className="px-2 py-0.5 rounded-full text-[11px] bg-rose-500/20 text-rose-300">
                                Cancelled
                              </span>
                            ) : att.is_used ? (
                              <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/20 text-emerald-300">
                                Checked in
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[11px] bg-amber-500/20 text-amber-300">
                                Pending
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : null}
        {rejectModal}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <ShieldCheck className="w-4 h-4" /> Platform Governance
          </span>
          <h1 className="font-display font-extrabold text-3xl text-white mt-1">Admin Dashboard</h1>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#101B3D]/70 border border-white/10 text-xs text-slate-300">
          <Lock className="w-3.5 h-3.5 text-brand-violet" />
          Organizer data is Read-Only · Moderation enabled
        </span>
      </div>

      {/* Platform Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Platform GMV', value: formatINR(stats.platform_gmv), icon: IndianRupee },
          { label: 'Tickets Sold', value: (stats.total_tickets_sold || 0).toLocaleString('en-IN'), icon: Ticket },
          { label: 'Approved Events', value: stats.approved_count, icon: Sparkles },
          { label: 'Pending Review', value: stats.pending_count, icon: Calendar },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="glass-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{item.label}</span>
                <Icon className="w-4 h-4 text-brand-magenta" />
              </div>
              <div className="font-display font-extrabold text-2xl sm:text-3xl text-white">
                {item.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const badge =
            tab.id === 'overview' && pending_events.length > 0
              ? pending_events.length
              : tab.id === 'users'
              ? users.length
              : tab.id === 'attendees'
              ? (overview.attendees || []).length
              : null;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                playClick();
                setActiveTab(tab.id);
              }}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shrink-0 border transition-colors ${
                active
                  ? 'bg-brand-gradient text-white border-transparent shadow-glow-magenta'
                  : 'bg-[#101B3D]/55 text-slate-300 border-white/10 hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
              {badge !== null && (
                <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[11px]">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview & Pending Approvals */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {seat_stats && seat_stats.total > 0 && (
            <section className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Armchair className="w-5 h-5 text-brand-magenta" />
                <div>
                  <h2 className="font-display font-bold text-base text-white">
                    Platform Venue Seat Inventory (Read-Only)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Across all {stats.total_events} event venue layouts · {stats.checked_in_count || 0} attendees checked in
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5 text-xs font-semibold">
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                  {seat_stats.available} Available
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-400/30">
                  {seat_stats.held} Held
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-400/30">
                  {seat_stats.booked} Booked
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-slate-600/25 text-slate-300 border border-slate-500/30">
                  {seat_stats.blocked} Blocked
                </span>
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 glass-card p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-white">
                Pending Event Approvals ({pending_events.length})
              </h2>

              {pending_events.length === 0 ? (
                <EmptyState
                  title="Approval queue is clear"
                  description="All submitted events have been reviewed."
                />
              ) : (
                <div className="space-y-3">
                  {pending_events.map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => openEventDetails(ev.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openEventDetails(ev.id);
                        }
                      }}
                      className="p-4 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-brand-violet/45 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-14 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-navy-950">
                          <EventPoster event={ev} size="sm" />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300">
                              Pending
                            </span>
                            <span className="text-xs text-slate-400">{ev.category}</span>
                          </div>
                          <h3 className="font-display font-bold text-base text-white truncate">
                            {ev.title}
                          </h3>
                          <p className="text-xs text-slate-300 truncate">
                            {ev.artist} · <MapPin className="w-3 h-3 inline text-brand-magenta" />{' '}
                            {ev.city} · {formatEventDate(ev.event_date)} ·{' '}
                            {getPriceRange(ev.ticket_types)}
                          </p>
                        </div>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-2 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEventDetails(ev.id)}
                          className="btn-secondary !min-h-[38px] !px-3 text-xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-brand-violet" />
                          View Details
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => handleModerate(ev.id, 'approved')}
                          className="btn-primary !min-h-[38px] !px-3 text-xs"
                        >
                          <Check className="w-4 h-4" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === ev.id}
                          onClick={() => openRejectModal(ev)}
                          className="btn-secondary !min-h-[38px] !px-3 text-xs text-rose-300 border-rose-500/30 hover:bg-rose-500/20"
                        >
                          <X className="w-4 h-4" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Analytics Column: Revenue by Tier + Events by City */}
            <div className="lg:col-span-5 space-y-6">
              <section className="glass-card p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-xl text-white">
                    Sales by Ticket Tier
                  </h2>
                  <span className="text-[11px] text-slate-400">Read-Only</span>
                </div>
                <div className="space-y-3">
                  {sales_by_category.map((cat) => {
                    const pct = Math.round((cat.revenue / maxCatRev) * 100);
                    return (
                      <div key={cat.name} className="space-y-1">
                        <div className="flex justify-between text-xs sm:text-sm">
                          <span className="text-slate-200 font-medium">
                            {cat.name} <span className="text-slate-400">({cat.sold} sold)</span>
                          </span>
                          <span className="text-brand-fuchsia font-bold">
                            {formatINR(cat.revenue)}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-brand-gradient"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="glass-card p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-white">Events by City</h2>
                <div className="space-y-3">
                  {city_breakdown.map((c) => {
                    const pct = Math.round((c.count / maxCityCount) * 100);
                    return (
                      <div key={c.city} className="space-y-1">
                        <div className="flex justify-between text-sm">
                          <span className="text-slate-200 font-medium">{c.city}</span>
                          <span className="text-white font-bold">{c.count}</span>
                        </div>
                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-brand-gradient"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: All Events Moderation & Seat Maps (Read-Only + Approve/Reject) */}
      {activeTab === 'events' && (
        <section className="glass-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-xl text-white">
                All Platform Events ({filteredEvents.length})
              </h2>
              <p className="text-xs text-slate-400">
                Inspect any event&apos;s organizer details, ticket inventory, and live seat layout
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="Search event, organizer, city..."
                  aria-label="Search platform events"
                  className="input-field pl-9 text-sm !min-h-[40px]"
                />
              </div>
              <select
                value={eventStatusFilter}
                onChange={(e) => setEventStatusFilter(e.target.value)}
                aria-label="Filter platform events by status"
                className="input-field !w-auto !min-h-[40px] text-sm"
              >
                <option value="all" className="bg-surface-900">All statuses</option>
                <option value="approved" className="bg-surface-900">Approved</option>
                <option value="pending" className="bg-surface-900">Pending</option>
                <option value="rejected" className="bg-surface-900">Rejected</option>
                <option value="cancelled" className="bg-surface-900">Cancelled</option>
              </select>
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <EmptyState
              title="No matching events"
              description="Try clearing your search or status filter."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => openEventDetails(ev.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openEventDetails(ev.id);
                    }
                  }}
                  className="p-3.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-brand-violet/40 flex items-center justify-between gap-3 text-sm cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 aspect-[3/4] rounded-xl overflow-hidden border border-white/10 shrink-0 bg-navy-950">
                      <EventPoster event={ev} size="sm" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{ev.title}</div>
                      <div className="text-xs text-slate-400 truncate">
                        {ev.city} · {ev.category} · {ev.organizer_name || 'Organizer'}
                      </div>
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openEventDetails(ev.id)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-white/10 text-slate-200 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Details
                    </button>
                    {ev.status !== 'approved' && ev.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() => handleModerate(ev.id, 'approved')}
                        title="Approve event"
                        className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-semibold"
                      >
                        Approve
                      </button>
                    )}
                    {ev.status !== 'rejected' && ev.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={busyId === ev.id}
                        onClick={() => openRejectModal(ev)}
                        title="Reject event"
                        className="min-h-[34px] px-2.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 text-xs font-semibold"
                      >
                        Reject
                      </button>
                    )}
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize ${
                        ev.status === 'approved'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : ev.status === 'rejected'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {ev.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Bookings & Tickets (Read-Only) */}
      {activeTab === 'bookings' && (
        <section className="glass-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-xl text-white">
                Platform Bookings &amp; Tickets ({filteredBookings.length})
              </h2>
              <p className="text-xs text-slate-400">
                Read-only booking records, payment mode, seat allocations, and QR codes
              </p>
            </div>
            <div className="relative sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                placeholder="Search booking #, event, attendee..."
                aria-label="Search bookings"
                className="input-field pl-9 text-sm !min-h-[40px]"
              />
            </div>
          </div>

          {filteredBookings.length === 0 ? (
            <EmptyState
              title="No matching bookings"
              description="Customer bookings and seat assignments will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                    <th className="py-3 pr-3">Booking</th>
                    <th className="py-3 pr-3">Event</th>
                    <th className="py-3 pr-3">Mode</th>
                    <th className="py-3 pr-3">Seats</th>
                    <th className="py-3 pr-3">Amount</th>
                    <th className="py-3 pr-3">Status</th>
                    <th className="py-3">Tickets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-white/[0.03]">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-white">#{b.id}</div>
                        <div className="text-xs text-slate-400">{b.attendee_name}</div>
                      </td>
                      <td className="py-3 pr-3 text-slate-200 max-w-[200px] truncate">
                        {b.event_title}
                      </td>
                      <td className="py-3 pr-3 capitalize text-slate-300">{b.booking_mode}</td>
                      <td className="py-3 pr-3 text-brand-fuchsia font-mono text-xs">
                        {b.seats?.length ? b.seats.join(', ') : `${b.ticket_count}x GA`}
                      </td>
                      <td className="py-3 pr-3 font-semibold text-white">
                        {formatINR(b.total_amount)}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                            b.status === 'confirmed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => {
                            playClick();
                            setInspectBooking(b);
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1"
                        >
                          <QrCode className="w-3.5 h-3.5 text-brand-magenta" />
                          View ({b.ticket_count})
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: Attendee Check-In Roster (Read-Only) */}
      {activeTab === 'attendees' && (
        <section className="glass-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-xl text-white">
                Attendee Check-In Roster ({filteredAttendees.length})
              </h2>
              <p className="text-xs text-slate-400">
                Read-only gate check-in status and ticket codes across all organizer events
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={attendeeSearch}
                  onChange={(e) => setAttendeeSearch(e.target.value)}
                  placeholder="Name, email, event, code..."
                  aria-label="Search attendees"
                  className="input-field pl-9 text-sm !min-h-[40px]"
                />
              </div>
              <select
                value={attendeeStatusFilter}
                onChange={(e) => setAttendeeStatusFilter(e.target.value)}
                aria-label="Filter attendee check-in status"
                className="input-field !w-auto !min-h-[40px] text-sm"
              >
                <option value="all" className="bg-surface-900">All tickets</option>
                <option value="pending" className="bg-surface-900">Pending entry</option>
                <option value="checked_in" className="bg-surface-900">Checked in</option>
              </select>
            </div>
          </div>

          {filteredAttendees.length === 0 ? (
            <EmptyState
              title="No matching attendees"
              description="No attendee tickets match your current filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                    <th className="py-3 pr-4">Attendee</th>
                    <th className="py-3 pr-4">Event</th>
                    <th className="py-3 pr-4">Tier / Seat</th>
                    <th className="py-3 pr-4">Ticket Code</th>
                    <th className="py-3">Check-In Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredAttendees.map((att) => (
                    <tr key={att.id} className="hover:bg-white/[0.03]">
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-white">{att.attendee_name}</div>
                        <div className="text-xs text-slate-400">{att.attendee_email}</div>
                      </td>
                      <td className="py-3 pr-4 text-slate-200 max-w-[220px] truncate">
                        {att.event_title}
                      </td>
                      <td className="py-3 pr-4 text-slate-300">
                        {att.ticket_type} · <strong className="text-white">{att.seat_label}</strong>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-brand-fuchsia">
                        {att.ticket_code}
                      </td>
                      <td className="py-3">
                        {att.booking_status === 'cancelled' ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/20 text-rose-300">
                            Cancelled
                          </span>
                        ) : att.is_used ? (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300">
                            Checked in
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300">
                            Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 5: Users & Organizers Overview + Role Management */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* Organizer Performance Summary (Read-Only) */}
          <section className="glass-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-xl text-white">
                  Organizer Summary ({organizers.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Read-only overview of registered organizers, hosted events, and ticket sales
                </p>
              </div>
              <span className="text-[11px] px-2.5 py-1 rounded-lg bg-white/5 text-slate-300 border border-white/10">
                Read-Only
              </span>
            </div>

            {organizers.length === 0 ? (
              <p className="text-sm text-slate-400">No organizers registered yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {organizers.map((org) => (
                  <div
                    key={org.id}
                    className="p-4 rounded-2xl bg-[#101B3D]/55 border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{org.name}</div>
                        <div className="text-xs text-slate-400 truncate">{org.email}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-brand-violet/20 text-brand-fuchsia">
                        Organizer
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-xs">
                      <div>
                        <span className="text-slate-400 block">Events</span>
                        <strong className="text-white">
                          {org.total_events} ({org.approved_events} live)
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Sold</span>
                        <strong className="text-white">{org.tickets_sold}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Revenue</span>
                        <strong className="text-brand-fuchsia">
                          {formatINR(org.total_revenue)}
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* All Users Role Directory */}
          <section className="glass-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display font-bold text-xl text-white">
                All Registered Users ({filteredUsers.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name or email..."
                    aria-label="Search users"
                    className="input-field pl-9 text-sm !min-h-[40px]"
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value)}
                  aria-label="Filter by role"
                  className="input-field !w-auto !min-h-[40px] text-sm"
                >
                  <option value="all" className="bg-surface-900">All roles</option>
                  <option value="customer" className="bg-surface-900">Customers</option>
                  <option value="organizer" className="bg-surface-900">Organizers</option>
                  <option value="admin" className="bg-surface-900">Admins</option>
                </select>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <EmptyState
                title="No matching users"
                description="Try clearing your search or role filter."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredUsers.map((u) => {
                  const isSelf = currentUser && currentUser.id === u.id;
                  return (
                    <div
                      key={u.id}
                      className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-white truncate">
                          {u.name} {isSelf && <span className="text-xs text-brand-fuchsia">(You)</span>}
                        </div>
                        <div className="text-xs text-slate-400 truncate">{u.email}</div>
                      </div>
                      <select
                        value={u.role}
                        disabled={isSelf || roleBusyId === u.id}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        aria-label={`Role for ${u.email}`}
                        className="input-field !w-auto !min-h-[36px] !py-1 text-xs capitalize"
                      >
                        <option value="customer" className="bg-surface-900">customer</option>
                        <option value="organizer" className="bg-surface-900">organizer</option>
                        <option value="admin" className="bg-surface-900">admin</option>
                      </select>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Read-Only Booking Tickets & QR Modal */}
      {inspectBooking && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Tickets for booking #${inspectBooking.id}`}
        >
          <div className="w-full max-w-lg glass-card p-6 space-y-4 max-h-[85vh] overflow-y-auto animate-fade-up">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-brand-fuchsia font-bold">
                  Read-Only Ticket Inspection
                </span>
                <h3 className="font-display font-bold text-lg text-white">
                  Booking #{inspectBooking.id} · {inspectBooking.event_title}
                </h3>
                <p className="text-xs text-slate-400">
                  {inspectBooking.attendee_name} ({inspectBooking.attendee_email}) ·{' '}
                  {inspectBooking.transaction_ref || 'Demo'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectBooking(null)}
                aria-label="Close ticket modal"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {(inspectBooking.tickets || []).map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="font-bold text-sm text-white">
                      {t.ticket_type_name} · Seat {t.seat_label}
                    </div>
                    <div className="font-mono text-xs text-brand-fuchsia break-all">
                      {t.ticket_code}
                    </div>
                    <div className="text-xs text-slate-400">
                      {t.is_used ? 'Checked in' : 'Not yet scanned'}
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-white shrink-0">
                    <QRCodeSVG
                      value={JSON.stringify({
                        booking_id: inspectBooking.id,
                        ticket_code: t.ticket_code,
                        event: inspectBooking.event_title,
                        seat: t.seat_label,
                      })}
                      size={72}
                      level="M"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {rejectModal}
    </div>
  );
}
