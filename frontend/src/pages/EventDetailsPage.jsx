import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Armchair,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  Minus,
  Play,
  Plus,
  ShieldCheck,
  Ticket,
  User,
} from 'lucide-react';
import { resolveMediaUrl } from '../api/client';
import { getEventById } from '../api/events';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import {
  formatEventDate,
  formatEventTime,
  formatINR,
  getAvailabilityStatus,
  getPriceRange,
} from '../utils/formatters';
import EventPoster from '../components/EventPoster';
import TicketModal from '../components/TicketModal';
import { ErrorState } from '../components/States';

export default function EventDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { recordStep } = useJourney();
  const { playClick, playError } = useSound();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quantities, setQuantities] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);

  const loadEvent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getEventById(id);
      setEvent(data);
      recordStep(`/events/${id}`, data.title);
    } catch (err) {
      setError(err.message || 'Unable to load event details.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [id, playError, recordStep]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  const totalSelectedQuick = useMemo(
    () => Object.values(quantities).reduce((s, n) => s + (n || 0), 0),
    [quantities]
  );

  const updateQty = (tt, delta) => {
    playClick();
    setQuantities((prev) => {
      const current = prev[tt.id] || 0;
      const otherCount = Object.entries(prev).reduce(
        (sum, [k, v]) => (String(k) === String(tt.id) ? sum : sum + (v || 0)),
        0
      );
      const remainingOverall = Math.max(0, 6 - otherCount);
      const cap = Math.min(remainingOverall, tt.available_quantity || 0);
      return { ...prev, [tt.id]: Math.max(0, Math.min(cap, current + delta)) };
    });
  };

  const quickSummary = useMemo(() => {
    const items = (event?.ticket_types || [])
      .map((tt) => ({
        ticket_type_id: tt.id,
        name: tt.name,
        price: tt.price,
        quantity: quantities[tt.id] || 0,
      }))
      .filter((i) => i.quantity > 0);
    return {
      items,
      count: items.reduce((s, i) => s + i.quantity, 0),
      total: items.reduce((s, i) => s + i.price * i.quantity, 0),
    };
  }, [event, quantities]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-pulse space-y-6">
        <div className="h-72 rounded-3xl bg-white/10" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-64 rounded-2xl bg-white/10" />
          <div className="h-64 rounded-2xl bg-white/10" />
        </div>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <ErrorState
          title="Event unavailable"
          message={error || 'Event not found.'}
          onRetry={loadEvent}
        />
      </div>
    );
  }

  const availability = getAvailabilityStatus(event.ticket_types);
  const rawGallery = [
    ...(Array.isArray(event.gallery_urls) ? event.gallery_urls : []),
    event.poster_url,
  ].filter(Boolean);
  const dedupedImages = [];
  rawGallery.forEach((u) => {
    if (!dedupedImages.includes(u)) dedupedImages.push(u);
  });
  // Pad to 3 gallery images when only 1-2 defaults exist so gallery shows 3 images + 1 demo video
  for (const fallbackImg of ['/hero/hero.jpg', '/posters/soulful-melodies-live.jpg', '/posters/sufi-night-live.jpg']) {
    if (dedupedImages.length >= 3) break;
    if (!dedupedImages.includes(fallbackImg)) dedupedImages.push(fallbackImg);
  }
  const hasCustomUploaded = dedupedImages.some((u) => u.startsWith('/events/media/'));
  const finalImages = hasCustomUploaded ? dedupedImages : dedupedImages.slice(0, 3);
  const galleryItems = [
    ...finalImages.map((src, idx) => ({ type: 'image', src, label: `Photo ${idx + 1}` })),
    {
      type: 'video',
      src: '/media/demo-concert-preview.webm',
      poster: resolveMediaUrl(finalImages[0] || '/hero/hero.jpg'),
      label: 'Demo Preview',
    },
  ];
  const currentSlide = galleryItems[activeSlide] || galleryItems[0];
  const upcomingDates = event.dates || [
    {
      label: `${formatEventDate(event.event_date)} · ${formatEventTime(event.event_date)}`,
      venue: `${event.venue}, ${event.city}`,
      tag: availability.isSoldOut
        ? 'Sold out'
        : availability.isLimited
        ? 'Limited availability'
        : 'Available',
    },
  ];

  const handleQuickCheckout = () => {
    if (quickSummary.count === 0) {
      playError();
      setModalOpen(true);
      return;
    }
    playClick();
    navigate('/checkout', {
      state: { mode: 'quick', event, items: quickSummary.items },
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-28 lg:pb-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Poster + Gallery Carousel + Event Story + Upcoming Dates */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <div className="relative rounded-3xl overflow-hidden aspect-[16/9] border border-white/15 shadow-glass bg-navy-950">
              {currentSlide?.type === 'video' ? (
                <video
                  key={currentSlide.src}
                  src={currentSlide.src}
                  poster={currentSlide.poster}
                  controls
                  muted
                  playsInline
                  preload="metadata"
                  aria-label={`${event.title} demo concert preview video`}
                  className="w-full h-full object-cover bg-black"
                />
              ) : (
                <EventPoster
                  event={event}
                  srcOverride={currentSlide?.src}
                  size="lg"
                  fit="showcase"
                  eager
                />
              )}
              {currentSlide?.type !== 'video' && (
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface-950/90 via-transparent to-transparent" />
              )}
              <div className="absolute top-4 left-4 z-20 flex flex-col items-start gap-2 pointer-events-none">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-surface-950/85 backdrop-blur border border-white/15 text-white shadow">
                  {event.category}
                </span>
                {currentSlide?.type === 'video' && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-brand-magenta/90 backdrop-blur border border-white/20 text-white shadow">
                    Demo Preview
                  </span>
                )}
                {availability.isSoldOut ? (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-600 text-white shadow">
                    Sold out
                  </span>
                ) : availability.isLimited ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-amber-500 text-surface-950 shadow">
                    <Flame className="w-3.5 h-3.5" />
                    {availability.label}
                  </span>
                ) : null}
              </div>

              {/* Gallery prev/next arrows */}
              {galleryItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setActiveSlide(
                        (prev) => (prev - 1 + galleryItems.length) % galleryItems.length
                      );
                    }}
                    aria-label="Previous gallery item"
                    className="absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-full bg-black/55 hover:bg-black/80 border border-white/20 flex items-center justify-center text-white backdrop-blur-sm z-20"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setActiveSlide((prev) => (prev + 1) % galleryItems.length);
                    }}
                    aria-label="Next gallery item"
                    className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] rounded-full bg-black/55 hover:bg-black/80 border border-white/20 flex items-center justify-center text-white backdrop-blur-sm z-20"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {/* Gallery Thumbnail Strip (3 images + 1 Demo Preview video) */}
            {galleryItems.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
                {galleryItems.map((item, idx) => (
                  <button
                    key={`${item.type}-${item.src}-${idx}`}
                    type="button"
                    onClick={() => {
                      playClick();
                      setActiveSlide(idx);
                    }}
                    aria-label={
                      item.type === 'video'
                        ? 'Play demo concert video preview'
                        : `View gallery photo ${idx + 1}`
                    }
                    className={`relative w-20 aspect-[16/9] rounded-xl overflow-hidden shrink-0 border-2 transition-all ${
                      activeSlide === idx
                        ? 'border-brand-magenta shadow-glow-magenta scale-[1.02]'
                        : 'border-white/10 opacity-65 hover:opacity-100'
                    }`}
                  >
                    <EventPoster
                      event={event}
                      srcOverride={item.type === 'video' ? finalImages[0] : item.src}
                      size="sm"
                      alt={item.type === 'video' ? 'Demo concert preview video' : `${event.title} gallery view ${idx + 1}`}
                    />
                    {item.type === 'video' && (
                      <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-0.5">
                        <span className="w-6 h-6 rounded-full bg-brand-magenta text-white flex items-center justify-center shadow">
                          <Play className="w-3 h-3 fill-current ml-0.5" />
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-white">
                          Demo
                        </span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card p-6 sm:p-8 space-y-6">
            <div>
              <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-white">
                {event.title}
              </h1>
              <p className="text-lg text-brand-fuchsia font-semibold mt-1">{event.artist}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
                <Calendar className="w-5 h-5 text-brand-violet shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs text-slate-400 block">Date &amp; Time</span>
                  <span className="font-semibold text-white">
                    {formatEventDate(event.event_date)}
                  </span>
                  <span className="text-xs text-slate-300 block mt-0.5">
                    <Clock className="w-3 h-3 inline mr-1" />
                    {formatEventTime(event.event_date)} IST
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-start gap-3">
                <MapPin className="w-5 h-5 text-brand-magenta shrink-0 mt-0.5" />
                <div>
                  <span className="text-xs text-slate-400 block">Venue</span>
                  <span className="font-semibold text-white">{event.venue}</span>
                  <span className="text-xs text-slate-300 block mt-0.5">{event.city}, India</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="font-display font-bold text-lg text-white">About this experience</h2>
              <p className="text-slate-300 leading-relaxed text-sm sm:text-base">
                {event.description}
              </p>
            </div>

            {/* Upcoming Dates section (moved from previous home hero) */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-white">Upcoming Dates</h2>
                <span className="text-xs text-slate-400">Select a showtime</span>
              </div>
              <ul className="space-y-2.5">
                {upcomingDates.map((d, idx) => {
                  const isSoldOut = d.tag === 'Sold out';
                  const isLimited = d.tag === 'Limited availability';
                  return (
                    <li
                      key={idx}
                      className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">{d.label}</p>
                        <p className="text-xs text-slate-400">{d.venue}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            isSoldOut
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : isLimited
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}
                        >
                          {d.tag}
                        </span>
                        {!isSoldOut && (
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              setModalOpen(true);
                            }}
                            className="min-h-[38px] px-3.5 rounded-xl bg-brand-violet/25 hover:bg-brand-magenta text-xs font-semibold text-white transition-colors"
                          >
                            Buy
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="p-4 rounded-2xl bg-brand-violet/10 border border-brand-violet/25 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-brand-gradient flex items-center justify-center text-white">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs text-slate-400">Presented by</div>
                  <div className="font-semibold text-white">
                    {event.organizer_name || 'Evently Curated'}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="w-4 h-4" /> Verified Organizer
              </span>
            </div>
          </div>
        </div>

        {/* Right: Sticky Ticket Box with Two Paths (Quick Book & Choose Seats) */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          <div className="glass-card p-6 space-y-5 border-brand-violet/30">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs uppercase tracking-wider text-brand-magenta font-bold">
                  Select Tickets
                </span>
                <h2 className="font-display font-bold text-xl text-white">
                  {getPriceRange(event.ticket_types)}
                </h2>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
                Instant QR Pass
              </span>
            </div>

            {/* Ticket Category Steppers (Quick Book Path) */}
            <div className="space-y-3">
              {event.ticket_types.map((tt) => {
                const qty = quantities[tt.id] || 0;
                const soldOut = tt.available_quantity <= 0;
                return (
                  <div
                    key={tt.id}
                    className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{tt.name}</span>
                        {soldOut ? (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
                            Sold out
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {tt.available_quantity} left
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-bold text-brand-fuchsia">
                        {formatINR(tt.price)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={qty <= 0}
                        onClick={() => updateQty(tt, -1)}
                        aria-label={`Remove ${tt.name} ticket`}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center text-white"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-6 text-center font-bold text-white">{qty}</span>
                      <button
                        type="button"
                        disabled={
                          soldOut ||
                          qty >= tt.available_quantity ||
                          totalSelectedQuick >= 6
                        }
                        onClick={() => updateQty(tt, 1)}
                        aria-label={`Add ${tt.name} ticket`}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-brand-violet/30 hover:bg-brand-violet/50 disabled:opacity-30 flex items-center justify-center text-white"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Live total & Two Booking Paths */}
            <div className="pt-3 border-t border-white/10 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-300">
                  Quick Book Total ({quickSummary.count} tickets)
                </span>
                <span className="text-xl font-extrabold text-white">
                  {formatINR(quickSummary.total)}
                </span>
              </div>

              <button
                type="button"
                disabled={availability.isSoldOut}
                onClick={handleQuickCheckout}
                className="btn-primary w-full"
              >
                <Ticket className="w-4 h-4" />
                {quickSummary.count > 0 ? 'Quick Book · Check out' : 'Quick Book Tickets'}
              </button>

              <Link
                to={`/events/${event.id}/seats`}
                onClick={playClick}
                className={`btn-secondary w-full ${
                  availability.isSoldOut ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <Armchair className="w-4 h-4 text-brand-magenta" />
                Choose Seats on Venue Map
              </Link>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>100% authentic tickets · 15-min seat hold during checkout</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Sticky "Book tickets" bar */}
      <div className="lg:hidden fixed bottom-[54px] left-0 right-0 z-30 border-t border-white/15 bg-surface-950/95 backdrop-blur-xl px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] text-slate-400 block">From</span>
          <span className="font-bold text-white text-base">
            {getPriceRange(event.ticket_types)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to={`/events/${event.id}/seats`}
            onClick={playClick}
            className="btn-secondary !px-3.5 text-xs"
          >
            <Armchair className="w-4 h-4" />
            Seats
          </Link>
          <button
            type="button"
            disabled={availability.isSoldOut}
            onClick={() => {
              playClick();
              setModalOpen(true);
            }}
            className="btn-primary !px-4 text-xs"
          >
            <Ticket className="w-4 h-4" />
            Book tickets
          </button>
        </div>
      </div>

      <TicketModal event={event} open={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}
