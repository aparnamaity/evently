import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Accessibility,
  ArrowLeft,
  Calendar,
  ChevronUp,
  ChevronDown,
  Clock,
  MapPin,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getEventById, getEventSeats, holdEventSeats } from '../api/events';
import { useAuth } from '../context/AuthContext';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatEventDate, formatINR } from '../utils/formatters';
import EventPoster from '../components/EventPoster';
import { ErrorState } from '../components/States';

const MAX_SEATS = 6;
const PENDING_SEATS_KEY = 'evently_pending_seat_selection';

const SECTION_BADGES = {
  VIP: 'border-rose-400/40 bg-rose-500/10 text-rose-200',
  Premium: 'border-violet-400/40 bg-violet-500/10 text-violet-200',
  Standard: 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200',
  Economy: 'border-indigo-400/40 bg-indigo-500/10 text-indigo-200',
  Balcony: 'border-fuchsia-400/40 bg-fuchsia-500/10 text-fuchsia-200',
};

export default function SeatSelectionPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { recordStep } = useJourney();
  const { playClick, playSeatSelect, playError, playSuccess } = useSound();

  const [event, setEvent] = useState(null);
  const [venueData, setVenueData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [holding, setHolding] = useState(false);
  const [error, setError] = useState('');

  // Selected seat IDs (DB integer IDs) + feedback toast
  const [selectedIds, setSelectedIds] = useState([]);
  const [notice, setNotice] = useState('');
  const [activeTierFilter, setActiveTierFilter] = useState('ALL');

  // Quantity & price-range filters + Best Available helper
  const [desiredQty, setDesiredQty] = useState(2);
  const [maxPrice, setMaxPrice] = useState(10000);
  const [accessibleOnly, setAccessibleOnly] = useState(false);

  // Mobile expandable summary sheet
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Pan & Zoom state (supports mouse drag, wheel zoom, and mobile pinch-zoom)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const viewportRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });
  const pinchRef = useRef({ active: false, startDist: 0, startZoom: 1 });

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError('');
      try {
        const [evData, seatLayoutData] = await Promise.all([
          getEventById(id),
          getEventSeats(id),
        ]);
        setEvent(evData);
        setVenueData(seatLayoutData);

        const prices = (seatLayoutData?.sections || evData?.ticket_types || []).map((t) => t.price);
        if (prices.length && !silent) {
          setMaxPrice(Math.max(...prices));
        }

        // Restore any pending seat selection saved before login redirect
        if (!silent) {
          try {
            const raw = window.sessionStorage.getItem(PENDING_SEATS_KEY);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (String(parsed.eventId) === String(id) && Array.isArray(parsed.seatIds)) {
                const availSet = new Set(
                  (seatLayoutData?.seats || [])
                    .filter((s) => s.status === 'available' || s.is_held_by_me)
                    .map((s) => s.id)
                );
                const restored = parsed.seatIds.filter((sid) => availSet.has(sid));
                if (restored.length) {
                  setSelectedIds(restored);
                  setNotice('Your seat selection was restored. Click Continue to Checkout to hold them.');
                }
              }
              window.sessionStorage.removeItem(PENDING_SEATS_KEY);
            }
          } catch {
            // Ignore sessionStorage read errors
          }
        }

        recordStep(`/events/${id}/seats`, 'Seats');
      } catch (err) {
        if (!silent) setError(err.message || 'Could not load venue map.');
        playError();
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, playError, recordStep]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Periodically sync real-time seat availability (every 20s)
  useEffect(() => {
    const interval = window.setInterval(() => {
      loadData(true);
    }, 20000);
    return () => window.clearInterval(interval);
  }, [loadData]);

  const allSeats = useMemo(() => venueData?.seats || [], [venueData]);

  // Prune any selected seat if backend update marks it unavailable
  useEffect(() => {
    if (!allSeats.length || !selectedIds.length) return;
    const stillSelectable = new Set(
      allSeats
        .filter((s) => s.status === 'available' || s.is_held_by_me)
        .map((s) => s.id)
    );
    setSelectedIds((prev) => {
      const next = prev.filter((sid) => stillSelectable.has(sid));
      if (next.length !== prev.length) {
        setNotice('Some seats became unavailable and were removed from your selection.');
      }
      return next;
    });
  }, [allSeats, selectedIds.length]);

  // Group flat backend seats into rows with section headers using exact ticket_type_id
  const rowsWithSections = useMemo(() => {
    const map = new Map();
    for (const seat of allSeats) {
      if (!map.has(seat.row_label)) {
        map.set(seat.row_label, {
          rowLabel: seat.row_label,
          section: seat.tier_name || seat.section,
          tierName: seat.tier_name || seat.section,
          ticketTypeId: seat.ticket_type_id,
          price: seat.price,
          curveOffset: seat.curve_offset || 0,
          seats: [],
        });
      }
      map.get(seat.row_label).seats.push(seat);
    }
    return Array.from(map.values()).map((r, idx, arr) => ({
      ...r,
      isSectionStart: idx === 0 || arr[idx - 1].ticketTypeId !== r.ticketTypeId,
    }));
  }, [allSeats]);

  // Fit large venues cleanly on initial load without clipping Stage or bottom rows
  const didAutoFitRef = useRef(false);
  useEffect(() => {
    if (didAutoFitRef.current || rowsWithSections.length === 0) return;
    didAutoFitRef.current = true;
    const maxCols = Math.max(...rowsWithSections.map((r) => r.seats.length));
    if (rowsWithSections.length > 14 || maxCols > 16) {
      setZoom(0.75);
    } else if (rowsWithSections.length > 9 || maxCols > 14) {
      setZoom(0.88);
    }
  }, [rowsWithSections]);

  const selectedSeats = useMemo(
    () => allSeats.filter((s) => selectedIds.includes(s.id)),
    [allSeats, selectedIds]
  );

  const isSeatSelectable = (seat) =>
    seat.status === 'available' || Boolean(seat.is_held_by_me);

  const toggleSeat = (seat) => {
    if (dragRef.current.moved) return;
    if (!isSeatSelectable(seat)) {
      playError();
      const reason =
        seat.status === 'booked'
          ? 'already booked'
          : seat.status === 'held'
          ? 'temporarily reserved by another customer'
          : 'blocked / unavailable';
      setNotice(`Seat ${seat.seat_code} is ${reason}.`);
      return;
    }

    setNotice('');
    setSelectedIds((prev) => {
      const already = prev.includes(seat.id);
      if (already) {
        playSeatSelect(false);
        return prev.filter((sid) => sid !== seat.id);
      }
      if (prev.length >= MAX_SEATS) {
        playError();
        setNotice(`Maximum ${MAX_SEATS} seats allowed per booking.`);
        return prev;
      }
      playSeatSelect(true);
      return [...prev, seat.id];
    });
  };

  // Smart "Best Available" algorithm
  const handleBestAvailable = () => {
    playClick();
    setNotice('');
    const eligible = allSeats.filter(
      (s) =>
        isSeatSelectable(s) &&
        s.price <= maxPrice &&
        (activeTierFilter === 'ALL' || String(s.ticket_type_id) === String(activeTierFilter)) &&
        (!accessibleOnly || s.is_accessible)
    );

    if (eligible.length < desiredQty) {
      playError();
      setNotice(
        `Only ${eligible.length} matching seats available under ${formatINR(maxPrice)}.`
      );
      return;
    }

    let chosen = null;
    for (const row of rowsWithSections) {
      const rowEligible = row.seats.filter(
        (s) =>
          isSeatSelectable(s) &&
          s.price <= maxPrice &&
          (activeTierFilter === 'ALL' || String(s.ticket_type_id) === String(activeTierFilter)) &&
          (!accessibleOnly || s.is_accessible)
      );
      const mid = (row.seats.length + 1) / 2;
      for (let i = 0; i <= rowEligible.length - desiredQty; i += 1) {
        const slice = rowEligible.slice(i, i + desiredQty);
        const isContiguous = slice.every(
          (seat, idx) => idx === 0 || seat.seat_number === slice[idx - 1].seat_number + 1
        );
        if (isContiguous) {
          const rowScore = 100 - (row.rowLabel.charCodeAt(0) - 65) * 8;
          const score = slice.reduce(
            (sum, s) => sum + rowScore - Math.abs(s.seat_number - mid) * 3,
            0
          );
          if (!chosen || score > chosen.score) {
            chosen = { seats: slice, score };
          }
        }
      }
    }

    const picked = chosen ? chosen.seats : eligible.slice(0, desiredQty);
    setSelectedIds(picked.map((s) => s.id));
    playSeatSelect(true);
    setNotice(
      `Selected ${picked.length} best available seat(s): ${picked
        .map((s) => s.seat_code)
        .join(', ')}`
    );
  };

  const handleContinueToCheckout = async () => {
    if (selectedSeats.length === 0) return;

    if (!user) {
      playClick();
      try {
        window.sessionStorage.setItem(
          PENDING_SEATS_KEY,
          JSON.stringify({ eventId: id, seatIds: selectedIds })
        );
      } catch {
        // Ignore storage failure
      }
      navigate('/login', {
        state: {
          from: `/events/${id}/seats`,
          reason: 'Sign in to temporarily reserve your selected seats and proceed to checkout.',
        },
      });
      return;
    }

    setHolding(true);
    setNotice('');
    try {
      const holdRes = await holdEventSeats(id, selectedIds);
      playSuccess();
      const heldSeatsPayload =
        holdRes?.seats && holdRes.seats.length > 0 ? holdRes.seats : selectedSeats;
      navigate('/checkout', {
        state: {
          mode: 'seats',
          event,
          seats: heldSeatsPayload,
          hold_token: holdRes?.hold_token,
          hold_expires_at: holdRes?.expires_at,
        },
      });
    } catch (err) {
      playError();
      setNotice(err.message || 'Could not hold selected seats. Refreshing availability...');
      await loadData(true);
    } finally {
      setHolding(false);
    }
  };

  // Zoom controls
  const adjustZoom = (delta) => {
    playClick();
    setZoom((z) => Math.min(2.2, Math.max(0.65, Number((z + delta).toFixed(2)))));
  };

  const resetView = () => {
    playClick();
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Pointer drag-to-pan handlers
  const onPointerDown = (e) => {
    if (e.pointerType === 'touch' && !e.isPrimary) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
      moved: false,
    };
  };

  const onPointerMove = (e) => {
    if (!dragRef.current.active || pinchRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      dragRef.current.moved = true;
    }
    if (dragRef.current.moved) {
      setPan({
        x: Math.max(-280, Math.min(280, dragRef.current.origX + dx)),
        y: Math.max(-240, Math.min(240, dragRef.current.origY + dy)),
      });
    }
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
    window.setTimeout(() => {
      dragRef.current.moved = false;
    }, 30);
  };

  const onTouchStart = (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        active: true,
        startDist: Math.hypot(dx, dy),
        startZoom: zoom,
      };
    }
  };

  const onTouchMove = (e) => {
    if (pinchRef.current.active && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchRef.current.startDist > 0) {
        const scale = dist / pinchRef.current.startDist;
        setZoom(Math.min(2.2, Math.max(0.65, Number((pinchRef.current.startZoom * scale).toFixed(2)))));
      }
    }
  };

  const onTouchEnd = () => {
    if (pinchRef.current.active) {
      pinchRef.current.active = false;
    }
  };

  const totalOrder = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  const priceBounds = useMemo(() => {
    const prices = (venueData?.sections || event?.ticket_types || []).map((t) => t.price);
    if (!prices.length) return { min: 500, max: 6000 };
    return { min: Math.min(...prices), max: Math.max(...prices) };
  }, [venueData, event]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10 animate-pulse space-y-6">
        <div className="h-10 w-72 bg-white/10 rounded-xl" />
        <div className="h-[500px] bg-white/10 rounded-3xl" />
      </div>
    );
  }

  if (error || !event || !venueData) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <ErrorState message={error || 'Venue map unavailable'} onRetry={() => loadData(false)} />
      </div>
    );
  }

  const sections = venueData.sections || [];

  const renderSummaryBody = () => (
    <>
      {/* Event preview inside booking summary */}
      <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center gap-3">
        <div className="w-12 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-surface-900">
          <EventPoster event={event} size="sm" />
        </div>
        <div className="min-w-0">
          <div className="font-bold text-sm text-white truncate">{event.title}</div>
          <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
            <Calendar className="w-3 h-3 text-brand-violet shrink-0" />
            {formatEventDate(event.event_date)}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-1 truncate">
            <MapPin className="w-3 h-3 text-brand-magenta shrink-0" />
            {event.venue}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h2 className="font-display font-bold text-lg text-white">Booking Summary</h2>
          <p className="text-xs text-slate-400">
            {selectedSeats.length} / {MAX_SEATS} seats selected
          </p>
        </div>
        {selectedSeats.length > 0 && (
          <button
            type="button"
            onClick={() => {
              playClick();
              setSelectedIds([]);
            }}
            className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        )}
      </div>

      {selectedSeats.length === 0 ? (
        <div className="py-6 text-center space-y-2">
          <p className="text-sm text-slate-300">Click any green seat on the venue map</p>
          <p className="text-xs text-slate-500">
            Or use &ldquo;Best Available&rdquo; above to pick contiguous seats automatically.
          </p>
        </div>
      ) : (
        <ul className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {selectedSeats.map((seat) => (
            <li
              key={seat.id}
              className="p-3 rounded-xl bg-white/[0.05] border border-brand-violet/30 flex items-center justify-between gap-2"
            >
              <div>
                <div className="font-bold text-white text-sm flex items-center gap-2">
                  Seat {seat.seat_code}
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-magenta/20 text-brand-fuchsia font-semibold">
                    {seat.tier_name}
                  </span>
                  {seat.is_accessible && (
                    <Accessibility className="w-3.5 h-3.5 text-cyan-300" />
                  )}
                </div>
                <div className="text-xs text-slate-400">
                  {seat.section} Section · Row {seat.row_label} · #{seat.seat_number}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-bold text-brand-fuchsia text-sm">
                  {formatINR(seat.price)}
                </span>
                <button
                  type="button"
                  onClick={() => toggleSeat(seat)}
                  aria-label={`Remove seat ${seat.seat_code}`}
                  className="min-h-[34px] min-w-[34px] rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="pt-3 border-t border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm text-slate-300">
            Total ({selectedSeats.length} {selectedSeats.length === 1 ? 'seat' : 'seats'})
          </span>
          <span className="text-2xl font-extrabold text-white">{formatINR(totalOrder)}</span>
        </div>

        <button
          type="button"
          disabled={selectedSeats.length === 0 || holding}
          onClick={handleContinueToCheckout}
          className="btn-primary w-full"
        >
          {holding
            ? 'Holding Seats...'
            : `Continue to Checkout (${selectedSeats.length} ${
                selectedSeats.length === 1 ? 'seat' : 'seats'
              })`}
        </button>
      </div>
    </>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-36 lg:pb-16 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-surface-900">
            <EventPoster event={event} size="sm" />
          </div>
          <div>
            <Link
              to={`/events/${event.id}`}
              onClick={playClick}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to event
            </Link>
            <h1 className="font-display font-extrabold text-xl sm:text-3xl text-white">
              Choose Your Seats — {event.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              {venueData.venue_name} · {event.city} · Max {MAX_SEATS} seats per order
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => {
              playClick();
              loadData(true);
            }}
            disabled={refreshing}
            className="btn-secondary !min-h-[40px] !px-3.5 text-xs"
            title="Refresh live seat availability"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Syncing...' : 'Sync Seats'}
          </button>

          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border bg-white/5 border-white/10 text-xs font-semibold text-slate-300">
            <Clock className="w-4 h-4 text-amber-400" />
            <span>15-min hold at checkout</span>
          </div>
        </div>
      </div>

      {/* Dynamic Ticket Tier Overview Strip (exact configured tiers) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {sections.map((sec) => {
          const isActive = String(activeTierFilter) === String(sec.ticket_type_id);
          const toneClass =
            SECTION_BADGES[sec.tier_name] || 'border-white/15 bg-white/5 text-slate-200';
          return (
            <button
              key={sec.ticket_type_id}
              type="button"
              onClick={() => {
                playClick();
                setActiveTierFilter((prev) =>
                  String(prev) === String(sec.ticket_type_id) ? 'ALL' : sec.ticket_type_id
                );
              }}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                isActive
                  ? 'border-brand-magenta bg-brand-magenta/15 shadow-glow-magenta'
                  : `${toneClass} hover:bg-white/10`
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-sm text-white truncate">
                  {sec.tier_name}
                </span>
                <span className="text-xs font-extrabold text-brand-fuchsia shrink-0">
                  {formatINR(sec.price)}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-300">
                <span>{sec.available_seats} avail</span>
                <span className="text-slate-400">{sec.total_seats} total</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filters + Best Available Bar */}
      <div className="glass-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor="seat-qty" className="text-xs font-semibold text-slate-300">
              Seats:
            </label>
            <select
              id="seat-qty"
              value={desiredQty}
              onChange={(e) => {
                playClick();
                setDesiredQty(Number(e.target.value));
              }}
              className="input-field !w-auto !min-h-[40px] !py-1.5 text-sm"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n} className="bg-surface-900">
                  {n} {n === 1 ? 'seat' : 'seats'}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 min-w-[200px]">
            <label
              htmlFor="price-cap"
              className="text-xs font-semibold text-slate-300 whitespace-nowrap"
            >
              Max Price: <strong className="text-brand-fuchsia">{formatINR(maxPrice)}</strong>
            </label>
            <input
              id="price-cap"
              type="range"
              min={priceBounds.min}
              max={priceBounds.max}
              step={50}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-28 sm:w-36 accent-pink-500"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer min-h-[40px]">
            <input
              type="checkbox"
              checked={accessibleOnly}
              onChange={(e) => {
                playClick();
                setAccessibleOnly(e.target.checked);
              }}
              className="w-4 h-4 accent-pink-500 rounded"
            />
            <Accessibility className="w-4 h-4 text-cyan-300" />
            Accessible only
          </label>
        </div>

        <button
          type="button"
          onClick={handleBestAvailable}
          className="btn-primary !min-h-[42px] text-sm"
        >
          <Sparkles className="w-4 h-4" />
          Best Available ({desiredQty})
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-brand-violet/20 border border-brand-violet/40 text-sm text-white flex items-center justify-between"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-xs text-slate-300 hover:text-white ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Grid: Seat Map Canvas + Live Booking Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 glass-card p-4 sm:p-5 space-y-4">
          {/* Status Legend + Zoom Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <span className="w-3.5 h-3.5 rounded bg-emerald-500/35 border border-emerald-400" />
                Available
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <span className="w-3.5 h-3.5 rounded bg-brand-gradient border border-brand-fuchsia shadow-sm" />
                Selected
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <span className="w-3.5 h-3.5 rounded bg-amber-400/35 border border-amber-400" />
                Reserved (Held)
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <span className="w-3.5 h-3.5 rounded bg-rose-600/45 border border-rose-500" />
                Booked
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-3.5 h-3.5 rounded bg-slate-700/70 border border-slate-500/60" />
                Blocked
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => adjustZoom(-0.2)}
                aria-label="Zoom out seat map"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono text-slate-300 w-11 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => adjustZoom(0.2)}
                aria-label="Zoom in seat map"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetView}
                aria-label="Reset zoom and pan"
                className="min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 flex items-center gap-1 text-xs text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Interactive Pan & Zoom Viewport */}
          <div
            ref={viewportRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            className="relative h-[470px] sm:h-[580px] rounded-2xl bg-surface-950/90 border border-white/10 overflow-auto touch-none cursor-grab active:cursor-grabbing select-none"
          >
            {/* Mini-Map Overlay */}
            <div
              className="hidden sm:flex flex-col gap-1 sticky top-3 float-right mr-3 z-20 p-2 rounded-xl bg-surface-900/90 border border-white/15 w-28 pointer-events-none"
              aria-hidden="true"
            >
              <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-slate-400">
                <span>Mini-map</span>
                <Maximize2 className="w-2.5 h-2.5" />
              </div>
              <div className="relative h-14 rounded bg-surface-950 border border-white/10 flex flex-col items-center justify-center gap-1 p-1 overflow-hidden">
                <div className="w-12 h-1 rounded-full bg-brand-magenta/80" />
                <div className="w-14 h-2 rounded-sm bg-emerald-500/35" />
                <div className="w-16 h-2.5 rounded-sm bg-violet-500/35" />
                <div className="w-20 h-3 rounded-sm bg-cyan-500/35" />
                <div
                  className="absolute border border-white/75 rounded-sm transition-transform duration-75"
                  style={{
                    width: `${Math.min(100, Math.round(100 / zoom))}%`,
                    height: `${Math.min(100, Math.round(100 / zoom))}%`,
                    transform: `translate(${-pan.x / 10}px, ${-pan.y / 10}px)`,
                  }}
                />
              </div>
            </div>

            {/* Stage & Section Rows */}
            <div
              className="min-w-max min-h-full py-8 px-6 flex flex-col items-center justify-start transition-transform duration-75"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'top center',
              }}
            >
              {/* Curved Stage */}
              <div className="w-[78%] max-w-md mb-4 flex flex-col items-center shrink-0">
                <svg viewBox="0 0 360 44" className="w-full h-9 overflow-visible" aria-hidden="true">
                  <path
                    d="M 10 38 Q 180 -6 350 38"
                    fill="none"
                    stroke="url(#stageGrad)"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  <defs>
                    <linearGradient id="stageGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#8b5cf6" />
                      <stop offset="50%" stopColor="#ec4899" />
                      <stop offset="100%" stopColor="#8b5cf6" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="-mt-4 px-4 py-0.5 rounded-full bg-brand-violet/20 border border-brand-violet/40 text-[10px] font-display font-bold uppercase tracking-[0.26em] text-brand-fuchsia">
                  {venueData.stage_label || 'STAGE'}
                </span>
              </div>

              {/* Seat Rows grouped with section banners */}
              <div className="space-y-1.5">
                {rowsWithSections.map((row) => {
                  const sectionDimmed =
                    activeTierFilter !== 'ALL' &&
                    String(row.ticketTypeId) !== String(activeTierFilter);

                  return (
                    <div key={row.rowLabel} className="space-y-1">
                      {row.isSectionStart && (
                        <div className="flex items-center justify-center gap-2 pt-1.5 pb-0.5">
                          <span className="h-px w-8 bg-white/10" />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                            {row.section} · {formatINR(row.price)}
                          </span>
                          <span className="h-px w-8 bg-white/10" />
                        </div>
                      )}

                      <div
                        className={`flex items-center justify-center gap-1 sm:gap-1.5 transition-opacity ${
                          sectionDimmed ? 'opacity-25' : 'opacity-100'
                        }`}
                      >
                        <span className="w-5 text-[10px] font-bold text-slate-400 text-right mr-1">
                          {row.rowLabel}
                        </span>

                        {row.seats.map((seat) => {
                          const isSelected = selectedIds.includes(seat.id);
                          const isDimmed =
                            seat.price > maxPrice || (accessibleOnly && !seat.is_accessible);

                          let seatStyle =
                            'bg-emerald-500/20 border-emerald-400/75 text-emerald-100 hover:bg-emerald-500/40 hover:scale-105';
                          if (seat.status === 'booked') {
                            seatStyle =
                              'bg-rose-600/35 border-rose-500/60 text-rose-200/70 cursor-not-allowed';
                          } else if (seat.status === 'blocked') {
                            seatStyle =
                              'bg-slate-700/50 border-slate-600/50 text-slate-500 cursor-not-allowed';
                          } else if (seat.status === 'held' && !seat.is_held_by_me) {
                            seatStyle =
                              'bg-amber-400/25 border-amber-400/80 text-amber-200 cursor-not-allowed';
                          } else if (isSelected) {
                            seatStyle =
                              'bg-brand-gradient border-brand-fuchsia text-white font-extrabold shadow-glow-magenta animate-seat-pop';
                          }

                          const statusLabel = isSelected
                            ? 'selected'
                            : seat.is_held_by_me
                            ? 'held by you'
                            : seat.status;

                          return (
                            <div key={seat.id} className="flex items-center">
                              <button
                                type="button"
                                onClick={() => toggleSeat(seat)}
                                disabled={!isSeatSelectable(seat)}
                                aria-label={`Seat ${seat.seat_code}, ${seat.section} section, ${formatINR(
                                  seat.price
                                )}, ${statusLabel}${seat.is_accessible ? ', accessible' : ''}`}
                                aria-pressed={isSelected}
                                title={`${seat.seat_code} · ${seat.section} · ${formatINR(
                                  seat.price
                                )} (${statusLabel})`}
                                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-md border text-[10px] font-semibold flex items-center justify-center transition-all ${seatStyle} ${
                                  isDimmed && !isSelected ? 'opacity-25' : ''
                                }`}
                              >
                                {seat.status === 'booked' ? (
                                  '×'
                                ) : seat.status === 'blocked' ? (
                                  '—'
                                ) : seat.is_accessible ? (
                                  <Accessibility className="w-3 h-3" />
                                ) : (
                                  seat.seat_number
                                )}
                              </button>
                              {seat.is_aisle_after && (
                                <span className="w-2.5 sm:w-4" aria-hidden="true" />
                              )}
                            </div>
                          );
                        })}

                        <span className="w-5 text-[10px] font-bold text-slate-400 text-left ml-1">
                          {row.rowLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="absolute bottom-2.5 left-3 text-[11px] text-slate-400 pointer-events-none bg-surface-950/70 px-2 py-0.5 rounded">
              Drag to pan · Pinch or use + / − to zoom
            </div>
          </div>
        </div>

        {/* Desktop Right Live Booking Summary */}
        <aside className="hidden lg:block lg:col-span-4 glass-card p-5 sm:p-6 space-y-4 lg:sticky lg:top-24">
          {renderSummaryBody()}
        </aside>
      </div>

      {/* Mobile Sticky Bottom Checkout Bar + Expandable Summary Sheet */}
      <div className="lg:hidden fixed bottom-[54px] left-0 right-0 z-30 border-t border-white/15 bg-surface-950/95 backdrop-blur-xl px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              playClick();
              setMobileSheetOpen((prev) => !prev);
            }}
            className="text-left flex items-center gap-2 min-w-0"
          >
            <div>
              <div className="text-xs text-slate-400 flex items-center gap-1">
                <span>
                  {selectedSeats.length} {selectedSeats.length === 1 ? 'seat' : 'seats'}
                </span>
                {mobileSheetOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-brand-fuchsia" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-brand-fuchsia" />
                )}
              </div>
              <div className="font-extrabold text-lg text-white">
                {formatINR(totalOrder)}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={selectedSeats.length === 0 || holding}
            onClick={handleContinueToCheckout}
            className="btn-primary !px-5 text-xs shrink-0"
          >
            {holding ? 'Holding...' : 'Continue to Checkout'}
          </button>
        </div>
      </div>

      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Booking summary"
        >
          <div className="w-full max-h-[82vh] overflow-y-auto rounded-t-3xl bg-surface-900 border-t border-white/15 p-5 space-y-4 animate-fade-up">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-fuchsia">
                Selected Seats
              </span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close summary"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSummaryBody()}
          </div>
        </div>
      )}
    </div>
  );
}
