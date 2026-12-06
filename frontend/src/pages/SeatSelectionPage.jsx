import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Accessibility,
  ArrowLeft,
  Clock,
  Maximize2,
  RotateCcw,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getEventById } from '../api/events';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatINR } from '../utils/formatters';
import { generateSeatLayout, TIER_COLORS } from '../utils/seatLayout';
import EventPoster from '../components/EventPoster';
import { ErrorState } from '../components/States';

const MAX_SEATS = 6;
const HOLD_SECONDS = 15 * 60; // 15-minute frontend hold countdown

export default function SeatSelectionPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { recordStep } = useJourney();
  const { playClick, playSeatSelect, playError } = useSound();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Selected seats + feedback toast
  const [selectedIds, setSelectedIds] = useState([]);
  const [notice, setNotice] = useState('');

  // Quantity & price-range filters + Best Available helper
  const [desiredQty, setDesiredQty] = useState(2);
  const [maxPrice, setMaxPrice] = useState(10000);
  const [accessibleOnly, setAccessibleOnly] = useState(false);

  // 15-minute hold timer (starts when first seat is selected)
  const [secondsLeft, setSecondsLeft] = useState(HOLD_SECONDS);

  // Pan & Zoom state (supports mouse drag, wheel zoom, and mobile pinch-zoom)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const viewportRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });
  const pinchRef = useRef({ active: false, startDist: 0, startZoom: 1 });

  const loadEvent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getEventById(id);
      setEvent(data);
      const prices = (data.ticket_types || []).map((t) => t.price);
      if (prices.length) setMaxPrice(Math.max(...prices));
      recordStep(`/events/${id}/seats`, 'Seats');
    } catch (err) {
      setError(err.message || 'Could not load venue map.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [id, playError, recordStep]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  const layout = useMemo(() => generateSeatLayout(event), [event]);

  const allSeats = useMemo(
    () => layout.rows.flatMap((r) => r.seats),
    [layout]
  );

  const selectedSeats = useMemo(
    () => allSeats.filter((s) => selectedIds.includes(s.id)),
    [allSeats, selectedIds]
  );

  // Countdown timer when >= 1 seat is held in user's order
  useEffect(() => {
    if (selectedIds.length === 0) {
      setSecondsLeft(HOLD_SECONDS);
      return undefined;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setSelectedIds([]);
          setNotice('Your 15-minute seat hold expired. Please select seats again.');
          return HOLD_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedIds.length]);

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const toggleSeat = (seat) => {
    // Ignore click if user just dragged to pan the map
    if (dragRef.current.moved) return;
    if (seat.status === 'booked' || seat.status === 'held') {
      playError();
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

  // "Best available" algorithm: picks top-scoring contiguous or nearest seats matching filter
  const handleBestAvailable = () => {
    playClick();
    setNotice('');
    const eligible = allSeats.filter(
      (s) =>
        s.status === 'available' &&
        s.price <= maxPrice &&
        (!accessibleOnly || s.isAccessible)
    );

    if (eligible.length < desiredQty) {
      playError();
      setNotice(
        `Only ${eligible.length} matching seats available under ${formatINR(maxPrice)}.`
      );
      return;
    }

    // Prefer contiguous seats in the same row first
    let chosen = null;
    for (const row of layout.rows) {
      const rowEligible = row.seats.filter(
        (s) =>
          s.status === 'available' &&
          s.price <= maxPrice &&
          (!accessibleOnly || s.isAccessible)
      );
      for (let i = 0; i <= rowEligible.length - desiredQty; i += 1) {
        const slice = rowEligible.slice(i, i + desiredQty);
        const isContiguous = slice.every(
          (seat, idx) => idx === 0 || seat.number === slice[idx - 1].number + 1
        );
        if (isContiguous) {
          const score = slice.reduce((sum, s) => sum + s.qualityScore, 0);
          if (!chosen || score > chosen.score) {
            chosen = { seats: slice, score };
          }
        }
      }
    }

    const picked = chosen
      ? chosen.seats
      : [...eligible].sort((a, b) => b.qualityScore - a.qualityScore).slice(0, desiredQty);

    setSelectedIds(picked.map((s) => s.id));
    playSeatSelect(true);
    setNotice(`Selected ${picked.length} best available seats: ${picked.map((s) => s.id).join(', ')}`);
  };

  // Zoom controls
  const adjustZoom = (delta) => {
    playClick();
    setZoom((z) => Math.min(2.2, Math.max(0.75, Number((z + delta).toFixed(2)))));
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
        x: Math.max(-220, Math.min(220, dragRef.current.origX + dx)),
        y: Math.max(-180, Math.min(180, dragRef.current.origY + dy)),
      });
    }
  };

  const onPointerUp = () => {
    dragRef.current.active = false;
    window.setTimeout(() => {
      dragRef.current.moved = false;
    }, 30);
  };

  // Two-finger touch pinch-zoom for phones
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
        setZoom(Math.min(2.2, Math.max(0.75, Number((pinchRef.current.startZoom * scale).toFixed(2)))));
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
    const prices = (event?.ticket_types || []).map((t) => t.price);
    if (!prices.length) return { min: 500, max: 6000 };
    return { min: Math.min(...prices), max: Math.max(...prices) };
  }, [event]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10 animate-pulse space-y-6">
        <div className="h-10 w-64 bg-white/10 rounded-xl" />
        <div className="h-[460px] bg-white/10 rounded-3xl" />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <ErrorState message={error || 'Event not found'} onRetry={loadEvent} />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20 space-y-6">
      {/* Header with Event Poster Thumbnail */}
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
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
              Choose Your Seats — {event.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              {event.venue} · {event.city} · Max {MAX_SEATS} seats per order
            </p>
          </div>
        </div>

        {/* Hold countdown pill */}
        <div
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl border text-sm font-semibold self-start ${
            selectedIds.length > 0
              ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
              : 'bg-white/5 border-white/10 text-slate-300'
          }`}
          aria-live="polite"
        >
          <Clock className="w-4 h-4 text-amber-400" />
          {selectedIds.length > 0 ? (
            <span>Seat hold: {formatTimer(secondsLeft)}</span>
          ) : (
            <span>15:00 hold starts on selection</span>
          )}
        </div>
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

          <div className="flex items-center gap-3 min-w-[210px]">
            <label htmlFor="price-cap" className="text-xs font-semibold text-slate-300 whitespace-nowrap">
              Max Price: <strong className="text-brand-fuchsia">{formatINR(maxPrice)}</strong>
            </label>
            <input
              id="price-cap"
              type="range"
              min={priceBounds.min}
              max={priceBounds.max}
              step={100}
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

        <button type="button" onClick={handleBestAvailable} className="btn-primary !min-h-[42px] text-sm">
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

      {/* Main Grid: Seat Map Canvas + Your Order Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Seat Map */}
        <div className="lg:col-span-8 glass-card p-4 sm:p-5 space-y-4">
          {/* Legend & Zoom Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {Object.entries(TIER_COLORS).map(([tier, cfg]) => (
                <span key={tier} className="inline-flex items-center gap-1.5 text-slate-200">
                  <span className={`w-3 h-3 rounded-sm ${cfg.dot}`} />
                  {cfg.label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <span className="w-3 h-3 rounded-sm bg-emerald-500" />
                Selected
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-3 h-3 rounded-sm bg-amber-500/70" />
                Held
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <span className="w-3 h-3 rounded-sm bg-seat-booked" />
                Booked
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

          {/* Pan & Pinch-Zoom Viewport */}
          <div
            ref={viewportRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            className="relative h-[420px] sm:h-[490px] rounded-2xl bg-surface-950/90 border border-white/10 overflow-hidden touch-none cursor-grab active:cursor-grabbing select-none"
          >
            {/* Mini-Map Overlay (top-right) */}
            <div
              className="hidden sm:flex flex-col gap-1 absolute top-3 right-3 z-20 p-2 rounded-xl bg-surface-900/90 border border-white/15 w-28 pointer-events-none"
              aria-hidden="true"
            >
              <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-slate-400">
                <span>Mini-map</span>
                <Maximize2 className="w-2.5 h-2.5" />
              </div>
              <div className="relative h-14 rounded bg-surface-950 border border-white/10 flex flex-col items-center justify-center gap-1 p-1 overflow-hidden">
                <div className="w-12 h-1 rounded-full bg-brand-magenta/80" />
                <div className="w-14 h-2 rounded-sm bg-rose-500/40" />
                <div className="w-16 h-2.5 rounded-sm bg-violet-500/40" />
                <div className="w-20 h-3 rounded-sm bg-cyan-500/40" />
                {/* Viewport box */}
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

            {/* Transformable Venue Stage + Rows */}
            <div
              className="w-full h-full flex flex-col items-center justify-center transition-transform duration-75"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
            >
              {/* Curved Stage at Top */}
              <div className="w-[78%] max-w-md mb-6 flex flex-col items-center">
                <svg viewBox="0 0 360 44" className="w-full h-10 overflow-visible" aria-hidden="true">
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
                <span className="-mt-4 text-[11px] font-display font-bold uppercase tracking-[0.28em] text-brand-fuchsia">
                  Stage
                </span>
              </div>

              {/* Seat Rows */}
              <div className="space-y-2 px-4">
                {layout.rows.map((row) => (
                  <div
                    key={row.rowLabel}
                    className="flex items-center justify-center gap-1.5"
                    style={{ transform: `translateY(${row.curveOffset * 0.4}px)` }}
                  >
                    <span className="w-5 text-[11px] font-bold text-slate-400 text-right mr-1">
                      {row.rowLabel}
                    </span>

                    {row.seats.map((seat) => {
                      const isSelected = selectedIds.includes(seat.id);
                      const isDimmed =
                        seat.price > maxPrice || (accessibleOnly && !seat.isAccessible);

                      let seatStyle = TIER_COLORS[seat.tierName]?.ring || '';
                      if (seat.status === 'booked') {
                        seatStyle =
                          'bg-seat-booked border-white/5 text-slate-600 cursor-not-allowed';
                      } else if (seat.status === 'held') {
                        seatStyle =
                          'bg-amber-500/25 border-amber-400/60 text-amber-200 cursor-not-allowed';
                      } else if (isSelected) {
                        seatStyle =
                          'bg-emerald-500 border-emerald-300 text-surface-950 font-extrabold shadow-glow animate-seat-pop';
                      }

                      return (
                        <div key={seat.id} className="flex items-center">
                          <button
                            type="button"
                            onClick={() => toggleSeat(seat)}
                            disabled={seat.status === 'booked' || seat.status === 'held'}
                            aria-label={`Seat ${seat.id}, ${seat.tierName}, ${formatINR(
                              seat.price
                            )}, ${isSelected ? 'selected' : seat.status}${
                              seat.isAccessible ? ', wheelchair accessible' : ''
                            }`}
                            aria-pressed={isSelected}
                            title={`${seat.id} · ${seat.tierName} · ${formatINR(seat.price)}${
                              seat.isAccessible ? ' (Accessible)' : ''
                            }`}
                            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg border text-[10px] font-semibold flex items-center justify-center transition-all ${seatStyle} ${
                              isDimmed && !isSelected ? 'opacity-25' : ''
                            }`}
                          >
                            {seat.isAccessible ? (
                              <Accessibility className="w-3.5 h-3.5" />
                            ) : (
                              seat.number
                            )}
                          </button>
                          {seat.isAisleAfter && <span className="w-3 sm:w-5" aria-hidden="true" />}
                        </div>
                      );
                    })}

                    <span className="w-5 text-[11px] font-bold text-slate-400 text-left ml-1">
                      {row.rowLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="absolute bottom-2.5 left-3 text-[11px] text-slate-400 pointer-events-none">
              Drag to pan · Pinch or use + / − to zoom
            </div>
          </div>
        </div>

        {/* Right / Bottom "Your order" panel */}
        <aside className="lg:col-span-4 glass-card p-5 sm:p-6 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="font-display font-bold text-xl text-white">Your Order</h2>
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
            <div className="py-8 text-center space-y-2">
              <p className="text-sm text-slate-300">Tap any available seat on the map</p>
              <p className="text-xs text-slate-500">
                Or click &ldquo;Best Available&rdquo; to auto-pick top seats.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {selectedSeats.map((seat) => (
                <li
                  key={seat.id}
                  className="p-3 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-white text-sm flex items-center gap-2">
                      Seat {seat.id}
                      {seat.isAccessible && (
                        <Accessibility className="w-3.5 h-3.5 text-cyan-300" />
                      )}
                    </div>
                    <div className="text-xs text-slate-400">{seat.tierName} Section</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-brand-fuchsia text-sm">
                      {formatINR(seat.price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSeat(seat)}
                      aria-label={`Remove seat ${seat.id}`}
                      className="min-h-[36px] min-w-[36px] rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="pt-4 border-t border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-300">Subtotal</span>
              <span className="text-2xl font-extrabold text-white">{formatINR(totalOrder)}</span>
            </div>

            <button
              type="button"
              disabled={selectedSeats.length === 0}
              onClick={() => {
                playClick();
                navigate('/checkout', {
                  state: {
                    mode: 'seats',
                    event,
                    seats: selectedSeats,
                  },
                });
              }}
              className="btn-primary w-full"
            >
              Checkout ({selectedSeats.length} {selectedSeats.length === 1 ? 'seat' : 'seats'})
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
