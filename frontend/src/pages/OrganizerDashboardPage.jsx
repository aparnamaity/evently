import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  IndianRupee,
  Plus,
  QrCode,
  Search,
  Ticket,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { createEvent } from '../api/events';
import { getOrganizerDashboard, verifyTicketCode } from '../api/organizer';
import { CATEGORIES, CITIES } from '../mock/data';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatINR } from '../utils/formatters';
import { ErrorState } from '../components/States';

const DEFAULT_TICKET_TYPES = [
  { name: 'General', price: 799, available_quantity: 100 },
  { name: 'Premium', price: 1499, available_quantity: 40 },
];

export default function OrganizerDashboardPage() {
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Attendee search
  const [attendeeSearch, setAttendeeSearch] = useState('');

  // Ticket code verification
  const [verifyInput, setVerifyInput] = useState('EVT-5001-C7K9');
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifying, setVerifying] = useState(false);

  // Create-event form
  const [form, setForm] = useState({
    title: '',
    artist: '',
    category: 'Concerts',
    city: 'Mumbai',
    venue: '',
    event_date: '2027-02-14T19:30',
    description: '',
    poster_url: '',
  });
  const [ticketTypes, setTicketTypes] = useState(DEFAULT_TICKET_TYPES);
  const [creating, setCreating] = useState(false);
  const [createMessage, setCreateMessage] = useState('');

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
      { name: 'VIP', price: 2999, available_quantity: 20 },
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
    try {
      const created = await createEvent({
        ...form,
        event_date: new Date(form.event_date).toISOString(),
        ticket_types: ticketTypes.map((t) => ({
          name: t.name.trim() || 'General',
          price: Number(t.price) || 0,
          available_quantity: Number(t.available_quantity) || 0,
        })),
      });
      playSuccess();
      setCreateMessage(
        `"${created.title}" submitted for Admin approval! Switch to Admin role to approve it.`
      );
      setForm({
        title: '',
        artist: '',
        category: 'Concerts',
        city: 'Mumbai',
        venue: '',
        event_date: '2027-02-14T19:30',
        description: '',
        poster_url: '',
      });
      setTicketTypes(DEFAULT_TICKET_TYPES);
      loadDashboard();
    } catch (err) {
      playError();
      setCreateMessage(err.message || 'Could not create event.');
    } finally {
      setCreating(false);
    }
  };

  const filteredAttendees = useMemo(() => {
    const list = dashboard?.attendees || [];
    const q = attendeeSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((a) =>
      `${a.attendee_name} ${a.attendee_email} ${a.ticket_code} ${a.event_title}`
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

  const { stats, sales_by_category } = dashboard;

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

      {/* Row 2: Sales per Category (CSS/SVG Bars) + Verify Ticket Code */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 glass-card p-6 space-y-5">
          <h2 className="font-display font-bold text-xl text-white">Sales per Ticket Category</h2>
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
        </section>

        {/* Verify Ticket Code Box */}
        <section className="lg:col-span-6 glass-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-brand-magenta" />
            <h2 className="font-display font-bold text-xl text-white">Verify Ticket Code</h2>
          </div>
          <p className="text-xs text-slate-400">
            Try <code className="text-brand-fuchsia">EVT-5001-C7K9</code> (Valid),{' '}
            <code className="text-slate-300">EVT-5002-A4Q1</code> (Already used), or any random code.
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
                    {verifyResult.ticket.attendee_name} · {verifyResult.ticket.ticket_type} (
                    {verifyResult.ticket.seat_label})
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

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
              placeholder="Search name, email, or code..."
              aria-label="Search attendees"
              className="input-field pl-10 text-sm"
            />
          </div>
        </div>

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
                    {att.ticket_type} · {att.seat_label}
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
      </section>

      {/* Create Event Form with Add/Remove Ticket Types */}
      <section className="glass-card p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="font-display font-bold text-2xl text-white">Create a New Event</h2>
          <p className="text-sm text-slate-400 mt-1">
            Payload matches FastAPI <code className="text-brand-fuchsia">POST /events</code>.
          </p>
        </div>

        {createMessage && (
          <div
            role="status"
            className="p-4 rounded-xl bg-brand-violet/20 border border-brand-violet/40 text-sm text-white"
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
                onChange={(e) => setForm({ ...form, category: e.target.value })}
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
                      value={tt.available_quantity}
                      onChange={(e) =>
                        handleTicketTypeChange(idx, 'available_quantity', e.target.value)
                      }
                      placeholder="Quantity"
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
