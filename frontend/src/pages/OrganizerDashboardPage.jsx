import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Armchair,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  ExternalLink,
  ImagePlus,
  IndianRupee,
  LayoutGrid,
  Plus,
  QrCode,
  Search,
  Ticket,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { createEvent, deleteEvent, updateEvent, uploadEventImages } from '../api/events';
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
import DescriptionAssistant from '../components/DescriptionAssistant';
import { EmptyState, ErrorState } from '../components/States';

const DEFAULT_TICKET_TYPES = [
  { name: 'VIP', price: 2999, total_quantity: 22 },
  { name: 'Premium', price: 1499, total_quantity: 28 },
  { name: 'Standard', price: 799, total_quantity: 32 },
];

const TABS = [
  { id: 'overview', label: 'Overview & Check-In', icon: LayoutGrid },
  { id: 'events', label: 'Manage Events', icon: Armchair },
  { id: 'attendees', label: 'Attendees', icon: Users },
  { id: 'create', label: 'Create Event', icon: CalendarPlus },
];

function toDatetimeLocal(iso) {
  if (!iso) return '2027-02-14T19:30';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '2027-02-14T19:30';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function OrganizerDashboardPage() {
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');

  // Event filters
  const [eventSearch, setEventSearch] = useState('');
  const [eventStatusFilter, setEventStatusFilter] = useState('all');

  // Attendee filters
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [attendeeStatusFilter, setAttendeeStatusFilter] = useState('all');

  // Ticket code verification
  const [verifyInput, setVerifyInput] = useState('');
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
    poster_url: '/posters/sufi-night-live.jpg',
  });
  const [ticketTypes, setTicketTypes] = useState(DEFAULT_TICKET_TYPES);
  const [uploadedPoster, setUploadedPoster] = useState(null);
  const [uploadedGallery, setUploadedGallery] = useState([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [creating, setCreating] = useState(false);
  const [createMessage, setCreateMessage] = useState('');
  const [createIsError, setCreateIsError] = useState(false);

  // Edit-event modal
  const [editingEvent, setEditingEvent] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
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

  const validateSelectedFiles = (fileList) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const maxBytes = 2 * 1024 * 1024;
    const valid = [];
    for (const f of fileList) {
      const ext = f.name.split('.').pop()?.toLowerCase();
      if (!allowed.includes(f.type) && !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
        throw new Error(`"${f.name}" is not a supported image. Use JPG, JPEG, PNG, or WEBP.`);
      }
      if (f.size > maxBytes) {
        throw new Error(`"${f.name}" exceeds the 2 MB file size limit.`);
      }
      valid.push(f);
    }
    return valid;
  };

  const handlePrimaryPosterUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    try {
      const [valid] = validateSelectedFiles([file]);
      setUploadingPhotos(true);
      const saved = await uploadEventImages([valid]);
      if (saved[0]) {
        setUploadedPoster(saved[0]);
        setForm((prev) => ({ ...prev, poster_url: saved[0].url }));
      }
    } catch (err) {
      playError();
      setUploadError(err.message || 'Could not upload primary poster.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleGalleryPhotosUpload = async (e) => {
    const rawFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (rawFiles.length === 0) return;
    setUploadError('');
    const remainingSlots = Math.max(0, 5 - uploadedGallery.length);
    if (remainingSlots === 0) {
      setUploadError('You can attach at most 5 gallery photos per event.');
      return;
    }
    const chosen = rawFiles.slice(0, remainingSlots);
    try {
      const valid = validateSelectedFiles(chosen);
      setUploadingPhotos(true);
      const saved = await uploadEventImages(valid);
      setUploadedGallery((prev) => [...prev, ...saved].slice(0, 5));
      if (rawFiles.length > remainingSlots) {
        setUploadError('Only the first 5 gallery photos were attached (limit: 5).');
      }
    } catch (err) {
      playError();
      setUploadError(err.message || 'Could not upload gallery photos.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleRemoveUploadedPoster = () => {
    playClick();
    setUploadedPoster(null);
    setForm((prev) => ({
      ...prev,
      poster_url: getCategoryFallbackPoster(prev.category),
    }));
  };

  const handleRemoveGalleryPhoto = (idx) => {
    playClick();
    setUploadedGallery((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setCreating(true);
    setCreateMessage('');
    setCreateIsError(false);
    try {
      const finalPosterUrl = form.poster_url.trim() || getCategoryFallbackPoster(form.category);
      const extraGallery = uploadedGallery.map((g) => g.url);
      const created = await createEvent({
        ...form,
        poster_url: finalPosterUrl,
        ...(extraGallery.length > 0
          ? { gallery_urls: [finalPosterUrl, ...extraGallery] }
          : {}),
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
          ? `"${created.title}" is live with an interactive venue seat map.`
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
      setUploadedPoster(null);
      setUploadedGallery([]);
      setUploadError('');
      setTicketTypes(DEFAULT_TICKET_TYPES);
      await loadDashboard();
    } catch (err) {
      playError();
      setCreateIsError(true);
      setCreateMessage(err.message || 'Could not create event.');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingEvent) return;
    setSavingEdit(true);
    try {
      await updateEvent(editingEvent.id, {
        title: editingEvent.title,
        artist: editingEvent.artist,
        category: editingEvent.category,
        city: editingEvent.city,
        venue: editingEvent.venue,
        event_date: new Date(editingEvent.event_date).toISOString(),
        description: editingEvent.description,
        poster_url: editingEvent.poster_url,
      });
      playSuccess();
      setEditingEvent(null);
      await loadDashboard();
    } catch (err) {
      playError();
      setError(err.message || 'Could not update event.');
    } finally {
      setSavingEdit(false);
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

  const filteredEvents = useMemo(() => {
    const list = dashboard?.events || [];
    const q = eventSearch.trim().toLowerCase();
    return list.filter((ev) => {
      if (eventStatusFilter !== 'all' && ev.status !== eventStatusFilter) return false;
      if (q) {
        const hay = `${ev.title} ${ev.artist || ''} ${ev.city} ${ev.venue} ${ev.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dashboard, eventSearch, eventStatusFilter]);

  const filteredAttendees = useMemo(() => {
    const list = dashboard?.attendees || [];
    const q = attendeeSearch.trim().toLowerCase();
    return list.filter((a) => {
      if (attendeeStatusFilter === 'checked_in' && !a.is_used) return false;
      if (attendeeStatusFilter === 'pending' && a.is_used) return false;
      if (q) {
        const hay = `${a.attendee_name} ${a.attendee_email} ${a.ticket_code} ${a.event_title} ${a.seat_label || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dashboard, attendeeSearch, attendeeStatusFilter]);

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

  const { stats, sales_by_category, events = [], attendees = [] } = dashboard;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-magenta">
            Organizer Studio
          </span>
          <h1 className="font-display font-extrabold text-3xl text-white mt-1">
            Events, Sales &amp; Check-In
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            playClick();
            setActiveTab('create');
          }}
          className="btn-primary !min-h-[42px] text-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Event
        </button>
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

      {/* Clear Section Tabs */}
      <div
        role="tablist"
        aria-label="Organizer sections"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const badge =
            tab.id === 'events'
              ? events.length
              : tab.id === 'attendees'
              ? attendees.length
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

      {/* TAB 1: Overview & Gate Verification */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 glass-card p-6 space-y-5">
            <h2 className="font-display font-bold text-xl text-white">Revenue by Ticket Tier</h2>
            {sales_by_category.length === 0 ? (
              <EmptyState
                title="No ticket sales yet"
                description="Once attendees book your events, category revenue will appear here."
              />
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

          <section className="lg:col-span-6 glass-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-brand-magenta" />
              <h2 className="font-display font-bold text-xl text-white">Gate Ticket Check-In</h2>
            </div>
            <p className="text-xs text-slate-400">
              Enter a ticket code from an attendee pass (e.g.{' '}
              <code className="text-brand-fuchsia">EVT-5001-C7K9</code>) to validate or admit.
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
                disabled={verifying || !verifyInput.trim()}
                onClick={() => handleVerify(false)}
                className="btn-secondary"
              >
                Check
              </button>
              <button
                type="button"
                disabled={verifying || !verifyInput.trim()}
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
      )}

      {/* TAB 2: Manage Events */}
      {activeTab === 'events' && (
        <section className="glass-card p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display font-bold text-xl text-white">
              Your Events ({filteredEvents.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="Search title, city..."
                  aria-label="Search organizer events"
                  className="input-field pl-9 text-sm !min-h-[40px]"
                />
              </div>
              <select
                value={eventStatusFilter}
                onChange={(e) => setEventStatusFilter(e.target.value)}
                aria-label="Filter by status"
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
              description="Try clearing your filter or publish a new event."
              actionLabel="Create Event"
              onAction={() => setActiveTab('create')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredEvents.map((ev) => {
                const ss = ev.seat_stats || { total: 0, available: 0, held: 0, booked: 0 };
                return (
                  <div
                    key={ev.id}
                    className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex gap-4 items-start"
                  >
                    <div className="w-16 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-navy-950">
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

                      {(ev.bookings_count > 0 || ev.tickets_sold > 0) && (
                        <div className="p-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-slate-200 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong className="text-white">{ev.bookings_count}</strong>{' '}
                              {ev.bookings_count === 1 ? 'booking' : 'bookings'} ·{' '}
                              <strong className="text-white">{ev.tickets_sold}</strong>{' '}
                              {ev.tickets_sold === 1 ? 'ticket' : 'tickets'} sold
                            </span>
                            <span className="font-semibold text-emerald-300">
                              {formatINR(ev.revenue || 0)}
                            </span>
                          </div>
                          {ev.recent_bookings && ev.recent_bookings.length > 0 && (
                            <p className="text-[11px] text-slate-400 truncate">
                              Recent:{' '}
                              {ev.recent_bookings
                                .map((rb) => `${rb.attendee_name} (${rb.quantity})`)
                                .join(', ')}
                            </p>
                          )}
                        </div>
                      )}

                      {ev.status === 'pending' && (
                        <p className="text-[11px] text-amber-300/90">
                          Awaiting Administrator approval before appearing in Explore.
                        </p>
                      )}

                      {ev.status === 'rejected' && (
                        <div
                          role="status"
                          className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200"
                        >
                          <span className="font-semibold text-rose-100">Rejection reason: </span>
                          {ev.rejection_reason || 'Did not meet platform publishing guidelines.'}
                        </div>
                      )}

                      {ev.ticket_types && ev.ticket_types.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {ev.ticket_types.map((tt) => (
                            <span
                              key={tt.id}
                              className="px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/10 text-[11px] text-slate-200"
                            >
                              <strong className="text-white">{tt.name}</strong> ·{' '}
                              {formatINR(tt.price)} · {tt.available_quantity}/
                              {tt.total_quantity ?? tt.available_quantity}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Link
                          to={`/events/${ev.id}`}
                          onClick={playClick}
                          className="btn-secondary !min-h-[34px] !px-2.5 text-xs"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          View
                        </Link>
                        <Link
                          to={`/events/${ev.id}/seats`}
                          onClick={playClick}
                          className="btn-secondary !min-h-[34px] !px-2.5 text-xs"
                        >
                          <Armchair className="w-3.5 h-3.5 text-brand-magenta" />
                          Seats
                        </Link>
                        {ev.status !== 'cancelled' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                playClick();
                                setEditingEvent({
                                  ...ev,
                                  event_date: toDatetimeLocal(ev.event_date),
                                });
                              }}
                              className="btn-secondary !min-h-[34px] !px-2.5 text-xs"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-brand-violet" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === ev.id}
                              onClick={() => handleDeleteEvent(ev)}
                              className="btn-secondary !min-h-[34px] !px-2.5 text-xs text-rose-300 border-rose-500/30 hover:bg-rose-500/20"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {deletingId === ev.id ? 'Removing...' : 'Remove'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Attendees */}
      {activeTab === 'attendees' && (
        <section className="glass-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display font-bold text-xl text-white">
              Attendee Roster ({filteredAttendees.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={attendeeSearch}
                  onChange={(e) => setAttendeeSearch(e.target.value)}
                  placeholder="Name, email, seat, code..."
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
              description="No attendee tickets match your current search or filter."
            />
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
      )}

      {/* TAB 4: Create New Event */}
      {activeTab === 'create' && (
        <section className="glass-card p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display font-bold text-2xl text-white">Create a New Event</h2>
            <p className="text-sm text-slate-400 mt-1">
              Generates ticket categories, artwork, and an interactive venue seat map automatically.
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

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center p-4 rounded-2xl bg-white/[0.03] border border-white/10">
              <div className="sm:col-span-2 w-20 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 bg-navy-950 mx-auto sm:mx-0">
                <EventPoster
                  event={{
                    title: form.title || 'Preview',
                    category: form.category,
                    poster_url: form.poster_url,
                  }}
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
                  <option value="" className="bg-surface-900">Custom URL</option>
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
                  onChange={(e) => {
                    setUploadedPoster(null);
                    setForm({ ...form, poster_url: e.target.value });
                  }}
                  placeholder="/posters/sufi-night-live.jpg"
                  className="input-field text-sm"
                />
              </div>
            </div>

            {/* Upload Your Event Photos (Primary Poster + up to 5 Gallery Photos) */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ImagePlus className="w-4 h-4 text-brand-magenta" />
                    Upload Your Event Photos
                  </h3>
                  <p className="text-xs text-slate-400">
                    Upload JPG, JPEG, PNG, or WEBP images (max 2 MB each). Works alongside or instead of a Poster URL.
                  </p>
                </div>
                {uploadingPhotos && (
                  <span className="text-xs text-brand-fuchsia font-medium">Uploading...</span>
                )}
              </div>

              {uploadError && (
                <p role="alert" className="text-xs text-rose-300">
                  {uploadError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-surface-950/60 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Primary Event Poster
                    </span>
                    {uploadedPoster && (
                      <button
                        type="button"
                        onClick={handleRemoveUploadedPoster}
                        className="text-[11px] text-rose-300 hover:underline"
                      >
                        Remove upload
                      </button>
                    )}
                  </div>
                  <label className="btn-secondary !min-h-[38px] text-xs cursor-pointer w-full">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadedPoster ? 'Replace Poster File' : 'Upload Poster Image'}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handlePrimaryPosterUpload}
                      disabled={uploadingPhotos}
                      className="sr-only"
                    />
                  </label>
                  {uploadedPoster && (
                    <p className="text-[11px] text-emerald-300 truncate">
                      Uploaded: {uploadedPoster.filename}
                    </p>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-surface-950/60 border border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Event Gallery Photos ({uploadedGallery.length}/5)
                    </span>
                  </div>
                  <label
                    className={`btn-secondary !min-h-[38px] text-xs w-full ${
                      uploadedGallery.length >= 5
                        ? 'opacity-50 cursor-not-allowed'
                        : 'cursor-pointer'
                    }`}
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-brand-violet" />
                    Add Gallery Photos
                    <input
                      type="file"
                      multiple
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleGalleryPhotosUpload}
                      disabled={uploadingPhotos || uploadedGallery.length >= 5}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {uploadedGallery.length > 0 && (
                <div className="flex flex-wrap gap-2.5 pt-1">
                  {uploadedGallery.map((img, idx) => (
                    <div
                      key={img.id || idx}
                      className="relative w-20 aspect-[16/9] rounded-xl overflow-hidden border border-white/15 bg-navy-950 group"
                    >
                      <EventPoster
                        event={{ title: form.title || 'Gallery photo', category: form.category }}
                        srcOverride={img.resolved_url || img.url}
                        size="sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveGalleryPhoto(idx)}
                        aria-label={`Remove gallery image ${idx + 1}`}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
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
              <DescriptionAssistant
                title={form.title}
                category={form.category}
                city={form.city}
                venue={form.venue}
                artist={form.artist}
                description={form.description}
                onApply={(nextText) => setForm((prev) => ({ ...prev, description: nextText }))}
              />
            </div>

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
      )}

      {/* Edit Event Modal */}
      {editingEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit event"
        >
          <div className="w-full max-w-xl glass-card p-6 space-y-4 max-h-[90vh] overflow-y-auto animate-fade-up">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-xl text-white">Edit Event</h3>
              <button
                type="button"
                onClick={() => setEditingEvent(null)}
                aria-label="Close edit modal"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Title</label>
                  <input
                    required
                    value={editingEvent.title || ''}
                    onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Artist</label>
                  <input
                    value={editingEvent.artist || ''}
                    onChange={(e) => setEditingEvent({ ...editingEvent, artist: e.target.value })}
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Venue</label>
                  <input
                    required
                    value={editingEvent.venue || ''}
                    onChange={(e) => setEditingEvent({ ...editingEvent, venue: e.target.value })}
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-300 block mb-1">Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={editingEvent.event_date || ''}
                    onChange={(e) =>
                      setEditingEvent({ ...editingEvent, event_date: e.target.value })
                    }
                    className="input-field text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editingEvent.description || ''}
                  onChange={(e) =>
                    setEditingEvent({ ...editingEvent, description: e.target.value })
                  }
                  className="input-field !min-h-[84px] text-sm"
                />
                <DescriptionAssistant
                  title={editingEvent.title}
                  category={editingEvent.category}
                  city={editingEvent.city}
                  venue={editingEvent.venue}
                  artist={editingEvent.artist}
                  description={editingEvent.description || ''}
                  onApply={(nextText) =>
                    setEditingEvent((prev) => (prev ? { ...prev, description: nextText } : prev))
                  }
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button type="submit" disabled={savingEdit} className="btn-primary text-xs">
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
