import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Armchair,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  Plus,
  QrCode,
  Search,
  Ticket,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { createEvent, deleteEvent } from '../api/events';
import { getOrganizerDashboard, verifyTicketCode } from '../api/organizer';
import { CATEGORIES, CITIES } from '../mock/data';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import {
  CURATED_POSTER_CHOICES,
  formatEventDate,
  formatINR,
  getCategoryFallbackPoster,
} from '../utils/formatters';
import EventPoster from '../components/EventPoster';
import { EmptyState, ErrorState } from '../components/States';

const DEFAULT_TICKET_TYPES = [
  { name: 'VIP', price: 2999, total_quantity: 22 },
  { name: 'Premium', price: 1499, total_quantity: 28 },
  { name: 'Standard', price: 799, total_quantity: 32 },
];

export default function OrganizerDashboardPage() {
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [attendeeSearch, setAttendeeSearch] = useState('');

  const [verifyInput, setVerifyInput] = useState('EVT-5001-C7K9');
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const [form, setForm] = useState({
    title: '',
    artist: '',
    category: 'Concerts',
    city: 'Mumbai',
    venue: '',
    event_date: '2027-02-14T19:30',
    description: '',
    poster_url: '/posters/sufi-night-live.jpg',
  });
  const [ticketTypes, setTicketTypes] = useState(DEFAULT_TICKET_TYPES);
  const [creating, setCreating] = useState(false);
  const [createMessage, setCreateMessage] = useState('');
  const [createIsError, setCreateIsError] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    recordStep('/organizer', 'Organizer Studio');
  }, [recordStep]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getOrganizerDashboard();
      setDashboard(data);
    } catch (err) {
      setError(err.message || 'Unable to load organizer dashboard.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [playError]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleVerify = async (markUsed = false) => {
    setVerifying(true);
    try {
      const res = await verifyTicketCode(verifyInput, markUsed);
      setVerifyResult(res);
      if (res.status === 'valid') {
        playSuccess();
        if (markUsed) loadDashboard();
      } else {
        playError();
      }
    } catch (err) {
      playError();
      setVerifyResult({ status: 'invalid', message: err.message });
    } finally {
      setVerifying(false);
    }
  };

  const handleAddTicketType = () => {
    playClick();
    setTicketTypes((prev) => [
      ...prev,
      { name: 'Economy', price: 499, total_quantity: 24 },
    ]);
  };

  const handleRemoveTicketType = (idx) => {
    if (ticketTypes.length <= 1) return;
    playClick();
    setTicketTypes((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleTicketTypeChange = (idx, field, value) => {
    setTicketTypes((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setCreating(true);
    setCreateMessage('');
    setCreateIsError(false);
    try {
      const created = await createEvent({
        ...form,
        poster_url: form.poster_url.trim() || getCategoryFallbackPoster(form.category),
        event_date: new Date(form.event_date).toISOString(),
        ticket_types: ticketTypes.map((t) => ({
          name: t.name.trim() || 'Standard',
          price: Number(t.price) || 0,
          total_quantity: Number(t.total_quantity) || 10,
        })),
      });
      playSuccess();
      setCreateMessage(
        created.status === 'approved'
          ? `"${created.title}" is now live with an interactive venue seat map!`
          : `"${created.title}" submitted for Admin approval with a generated venue seat map.`
      );
      setForm({
        title: '',
        artist: '',
        category: 'Concerts',
        city: 'Mumbai',
        venue: '',
        event_date: '2027-02-14T19:30',
        description: '',
        poster_url: '/posters/sufi-night-live.jpg',
      });
      setTicketTypes(DEFAULT_TICKET_TYPES);
      loadDashboard();
    } catch (err) {
      playError();
      setCreateIsError(true);
      setCreateMessage(err.message || 'Could not create event.');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteEvent = async (ev) => {
    playClick();
    setDeletingId(ev.id);
    try {
      await deleteEvent(ev.id);
      playSuccess();
      await loadDashboard();
    } catch (err) {
      playError();
      setError(err.message || 'Could not remove event.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredAttendees = useMemo(() => {
    const list = dashboard?.attendees || [];
    const q = attendeeSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((a) =>
      `${a.attendee_name} ${a.attendee_email} ${a.ticket_code} ${a.event_title} ${a.seat_label || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [dashboard, attendeeSearch]);

  const maxCategoryRevenue = useMemo(() => {
    const cats = dashboard?.sales_by_category || [];
    return Math.max(1, ...cats.map((c) => c.revenue));
  }, [dashboard]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 animate-pulse space-y-6">
        <div className="h-10 w-64 bg-white/10 rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 glass-card bg-white/10" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !dashboard) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <ErrorState message={error} onRetry={loadDashboard} />
      </div>
    );
  }

  const { stats, sales_by_category, events = [] } = dashboard;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-8">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-magenta">
          Organizer Studio
        </span>
        <h1 className="font-display font-extrabold text-3xl text-white mt-1">
          Sales, Check-in &amp; Events
        </h1>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Revenue',
            value: formatINR(stats.total_revenue),
            icon: IndianRupee,
            color: 'text-emerald-300',
          },
          {
            label: 'Tickets Sold',
            value: stats.tickets_sold,
            icon: Ticket,
            color: 'text-brand-violet',
          },
          {
            label: 'Active Events',
            value: stats.active_events,
            icon: CalendarPlus,
            color: 'text-brand-fuchsia',
          },
          {
            label: 'Checked In',
            value: stats.checked_in,
            icon: Users,
            color: 'text-cyan-300',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="glass-card p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">{card.label}</span>
                <Icon className={`w-5 h-5 ${card.color}`} />
              </div>
              <div className="font-display font-extrabold text-2xl sm:text-3xl text-white">
                {card.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Sales per Category + Verify Ticket Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 glass-card p-6 space-y-5">
          <h2 className="font-display font-bold text-xl text-white">Sales per Ticket Category</h2>
          {sales_by_category.length === 0 ? (
            <p className="text-sm text-slate-400">No ticket categories yet.</p>
          ) : (
            <div className="space-y-4">
              {sales_by_category.map((cat) => {
                const pct = Math.round((cat.revenue / maxCategoryRevenue) * 100);
                return (
                  <div key={cat.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-white">
                        {cat.name}{' '}
                        <span className="text-xs text-slate-400 font-normal">
                          ({cat.sold} sold)
                        </span>
                      </span>
                      <span className="font-bold text-brand-fuchsia">
                        {formatINR(cat.revenue)}
                      </span>
                    </div>
                    <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-gradient transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Verify Ticket Code Box */}
        <section className="lg:col-span-6 glass-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-brand-magenta" />
            <h2 className="font-display font-bold text-xl text-white">Verify Ticket Code</h2>
          </div>
          <p className="text-xs text-slate-400">
            Try seeded ticket <code className="text-brand-fuchsia">EVT-5001-C7K9</code> or any booked ticket code.
          </p>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={verifyInput}
              onChange={(e) => setVerifyInput(e.target.value)}
              placeholder="Enter ticket code (e.g. EVT-5001-C7K9)"
              aria-label="Ticket code to verify"
              className="input-field font-mono uppercase flex-1"
            />
            <button
              type="button"
              disabled={verifying}
              onClick={() => handleVerify(false)}
              className="btn-secondary"
            >
              Check
            </button>
            <button
              type="button"
              disabled={verifying}
              onClick={() => handleVerify(true)}
              className="btn-primary"
            >
              Verify &amp; Admit
            </button>
          </div>

          {verifyResult && (
            <div
              role="status"
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                verifyResult.status === 'valid'
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : verifyResult.status === 'already_used'
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
              }`}
            >
              {verifyResult.status === 'valid' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : verifyResult.status === 'already_used' ? (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div className="text-sm">
                <div className="font-bold uppercase tracking-wider text-xs">
                  {verifyResult.status.replace('_', ' ')}
                </div>
                <p className="mt-0.5">{verifyResult.message}</p>
                {verifyResult.ticket && (
                  <p className="text-xs opacity-90 mt-1">
                    {verifyResult.ticket.attendee_name} · {verifyResult.ticket.ticket_type} (Seat{' '}
                    {verifyResult.ticket.seat_label})
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* My Events & Venue Seat Availability */}
      <section className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl text-white">
            Your Events &amp; Seat Map Occupancy ({events.length})
          </h2>
        </div>

        {events.length === 0 ? (
          <EmptyState
            title="No events published yet"
            description="Use the event builder below to publish your first show with an interactive venue seat map."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {events.map((ev) => {
              const ss = ev.seat_stats || { total: 0, available: 0, held: 0, booked: 0 };
              return (
                <div
                  key={ev.id}
                  className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex gap-4 items-start"
                >
                  <div className="w-16 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-surface-900">
                    <EventPoster event={ev} size="sm" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-base text-white truncate">
                          {ev.title}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">
                          {ev.city} · {formatEventDate(ev.event_date)}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize shrink-0 ${
                          ev.status === 'approved'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : ev.status === 'pending'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </div>

                    {ss.total > 0 && (
                      <div className="text-xs text-slate-300 flex flex-wrap gap-3">
                        <span className="text-emerald-300">{ss.available} avail</span>
                        <span className="text-amber-300">{ss.held} held</span>
                        <span className="text-rose-300">{ss.booked} booked</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Link
                        to={`/events/${ev.id}`}
                        onClick={playClick}
                        className="btn-secondary !min-h-[34px] !px-3 text-xs"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        View
                      </Link>
                      <Link
                        to={`/events/${ev.id}/seats`}
                        onClick={playClick}
                        className="btn-secondary !min-h-[34px] !px-3 text-xs"
                      >
                        <Armchair className="w-3.5 h-3.5 text-brand-magenta" />
                        Seat Map
                      </Link>
                      {ev.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={deletingId === ev.id}
                          onClick={() => handleDeleteEvent(ev)}
                          className="btn-secondary !min-h-[34px] !px-3 text-xs text-rose-300 border-rose-500/30 hover:bg-rose-500/20"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {deletingId === ev.id ? 'Removing...' : 'Cancel/Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Attendee List with Search */}
      <section className="glass-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display font-bold text-xl text-white">Attendee Check-In List</h2>
          <div className="relative sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={attendeeSearch}
              onChange={(e) => setAttendeeSearch(e.target.value)}
              placeholder="Search name, email, seat, or code..."
              aria-label="Search attendees"
              className="input-field pl-10 text-sm"
            />
          </div>
        </div>

        {filteredAttendees.length === 0 ? (
          <p className="text-sm text-slate-400 py-4">No attendees found matching your filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-4">Attendee</th>
                  <th className="py-3 pr-4">Event</th>
                  <th className="py-3 pr-4">Tier / Seat</th>
                  <th className="py-3 pr-4">Ticket Code</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredAttendees.map((att) => (
                  <tr key={att.id} className="hover:bg-white/[0.03]">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-white">{att.attendee_name}</div>
                      <div className="text-xs text-slate-400">{att.attendee_email}</div>
                    </td>
                    <td className="py-3 pr-4 text-slate-200">{att.event_title}</td>
                    <td className="py-3 pr-4 text-slate-300">
                      {att.ticket_type} · <strong className="text-white">{att.seat_label}</strong>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-brand-fuchsia">
                      {att.ticket_code}
                    </td>
                    <td className="py-3">
                      {att.is_used ? (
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

      {/* Create Event Form */}
      <section className="glass-card p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-display font-bold text-2xl text-white">Create a New Event</h2>
          <p className="text-sm text-slate-400 mt-1">
            Automatically generates ticket categories, poster artwork, and an interactive venue seat layout.
          </p>
        </div>

        {createMessage && (
          <div
            role="status"
            className={`p-4 rounded-xl border text-sm text-white ${
              createIsError
                ? 'bg-rose-500/20 border-rose-400/40'
                : 'bg-brand-violet/20 border-brand-violet/40'
            }`}
          >
            {createMessage}
          </div>
        )}

        <form onSubmit={handleCreateEvent} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ev-title" className="text-xs font-semibold text-slate-300 block mb-1.5">
                Event Title
              </label>
              <input
                id="ev-title"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Moonlight Indie Showcase"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="ev-artist" className="text-xs font-semibold text-slate-300 block mb-1.5">
                Artist / Host
              </label>
              <input
                id="ev-artist"
                required
                value={form.artist}
                onChange={(e) => setForm({ ...form, artist: e.target.value })}
                placeholder="Sana & The Blue Collective"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="ev-cat" className="text-xs font-semibold text-slate-300 block mb-1.5">
                Category
              </label>
              <select
                id="ev-cat"
                value={form.category}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    category: nextCat,
                    poster_url: getCategoryFallbackPoster(nextCat),
                  }));
                }}
                className="input-field"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-surface-900">
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ev-city" className="text-xs font-semibold text-slate-300 block mb-1.5">
                City
              </label>
              <select
                id="ev-city"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="input-field"
              >
                {CITIES.filter((c) => c !== 'All Cities').map((c) => (
                  <option key={c} value={c} className="bg-surface-900">
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ev-venue" className="text-xs font-semibold text-slate-300 block mb-1.5">
                Venue
              </label>
              <input
                id="ev-venue"
                required
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
                placeholder="Bandra Amphitheatre"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="ev-date" className="text-xs font-semibold text-slate-300 block mb-1.5">
                Date &amp; Time
              </label>
              <input
                id="ev-date"
                type="datetime-local"
                required
                value={form.event_date}
                onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          {/* Poster selector & live preview */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="sm:col-span-2 w-20 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 bg-surface-900 mx-auto sm:mx-0">
              <EventPoster
                event={{ title: form.title || 'Preview', category: form.category, poster_url: form.poster_url }}
                size="sm"
              />
            </div>
            <div className="sm:col-span-5">
              <label htmlFor="ev-poster-preset" className="text-xs font-semibold text-slate-300 block mb-1.5">
                Curated Poster Theme
              </label>
              <select
                id="ev-poster-preset"
                value={
                  CURATED_POSTER_CHOICES.some((p) => p.url === form.poster_url)
                    ? form.poster_url
                    : ''
                }
                onChange={(e) => setForm({ ...form, poster_url: e.target.value })}
                className="input-field text-sm"
              >
                <option value="" className="bg-surface-900">
                  Custom URL
                </option>
                {CURATED_POSTER_CHOICES.map((p) => (
                  <option key={p.url} value={p.url} className="bg-surface-900">
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-5">
              <label htmlFor="ev-poster-url" className="text-xs font-semibold text-slate-300 block mb-1.5">
                Poster Image URL
              </label>
              <input
                id="ev-poster-url"
                type="text"
                value={form.poster_url}
                onChange={(e) => setForm({ ...form, poster_url: e.target.value })}
                placeholder="/posters/sufi-night-live.jpg"
                className="input-field text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ev-desc" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Description
            </label>
            <textarea
              id="ev-desc"
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the vibe, lineup, and schedule..."
              className="input-field !min-h-[96px]"
            />
          </div>

          {/* Dynamic Ticket Types Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Ticket Categories (₹)</span>
              <button
                type="button"
                onClick={handleAddTicketType}
                className="btn-secondary !min-h-[38px] !px-3 text-xs"
              >
                <Plus className="w-4 h-4" /> Add Tier
              </button>
            </div>

            <div className="space-y-2.5">
              {ticketTypes.map((tt, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 rounded-2xl bg-white/[0.04] border border-white/10 items-center"
                >
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      required
                      value={tt.name}
                      onChange={(e) => handleTicketTypeChange(idx, 'name', e.target.value)}
                      placeholder="Tier name (e.g. VIP)"
                      aria-label={`Ticket tier ${idx + 1} name`}
                      className="input-field text-sm"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="number"
                      min={0}
                      required
                      value={tt.price}
                      onChange={(e) => handleTicketTypeChange(idx, 'price', e.target.value)}
                      placeholder="Price (₹)"
                      aria-label={`Ticket tier ${idx + 1} price`}
                      className="input-field text-sm"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="number"
                      min={1}
                      required
                      value={tt.total_quantity}
                      onChange={(e) =>
                        handleTicketTypeChange(idx, 'total_quantity', e.target.value)
                      }
                      placeholder="Total Seats / Qty"
                      aria-label={`Ticket tier ${idx + 1} quantity`}
                      className="input-field text-sm"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={ticketTypes.length <= 1}
                      onClick={() => handleRemoveTicketType(idx)}
                      aria-label={`Remove tier ${idx + 1}`}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-rose-500/20 disabled:opacity-30 flex items-center justify-center text-rose-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button type="submit" disabled={creating} className="btn-primary">
            <CalendarPlus className="w-4 h-4" />
            {creating ? 'Publishing...' : 'Publish Event'}
          </button>
        </form>
      </section>
    </div>
  );
}
