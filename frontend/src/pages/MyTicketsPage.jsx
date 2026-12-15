import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Ticket,
  XCircle,
} from 'lucide-react';
import { cancelBooking, getMyBookings } from '../api/bookings';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatEventDate, formatINR } from '../utils/formatters';
import { downloadTicketPass } from '../utils/downloadTicket';
import EventPoster from '../components/EventPoster';
import { EmptyState, ErrorState } from '../components/States';

function getTicketStatusBadge(bookingStatus, isUsed) {
  if (bookingStatus === 'cancelled') {
    return {
      label: 'Cancelled',
      classes: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
    };
  }
  if (isUsed) {
    return {
      label: 'Used',
      classes: 'bg-slate-500/25 text-slate-300 border-slate-400/30',
    };
  }
  return {
    label: 'Confirmed',
    classes: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  };
}

export default function MyTicketsPage() {
  const navigate = useNavigate();
  const { recordStep } = useJourney();
  const { playClick, playError } = useSound();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const qrRefs = useRef({});

  useEffect(() => {
    recordStep('/tickets', 'My Tickets');
  }, [recordStep]);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getMyBookings();
      setBookings(data || []);
    } catch (err) {
      setError(err.message || 'Unable to fetch your tickets.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [playError]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancel = async (bookingId) => {
    playClick();
    setCancellingId(bookingId);
    setStatusNote('');
    try {
      await cancelBooking(bookingId);
      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: 'cancelled' } : b))
      );
      setConfirmCancelId(null);
      setStatusNote(`Booking #${bookingId} cancelled and seats released.`);
    } catch (err) {
      playError();
      setError(err.message || 'Could not cancel booking.');
    } finally {
      setCancellingId(null);
    }
  };

  // Flatten all tickets with booking metadata for stat cards & ticket grid
  const flatTickets = useMemo(() => {
    return bookings.flatMap((b) =>
      (b.tickets || []).map((t) => ({
        ...t,
        event_title: b.event_title,
        artist: b.artist,
        city: b.city,
        venue: b.venue,
        event_date: b.event_date,
        booking_status: b.status,
      }))
    );
  }, [bookings]);

  const stats = useMemo(() => {
    const booked = flatTickets.filter((t) => t.booking_status !== 'cancelled').length;
    const checkedIn = flatTickets.filter(
      (t) => t.booking_status === 'confirmed' && t.is_used
    ).length;
    const pending = flatTickets.filter(
      (t) => t.booking_status === 'confirmed' && !t.is_used
    ).length;
    return { booked, checkedIn, pending };
  }, [flatTickets]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-8">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-brand-magenta">
          Digital Wallet
        </span>
        <h1 className="font-display font-extrabold text-3xl text-white mt-1">My Tickets</h1>
      </div>

      {statusNote && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-sm text-emerald-200"
        >
          {statusNote}
        </div>
      )}

      {/* Stat Cards: Booked / Checked In / Pending */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card p-5 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 uppercase tracking-wider">Booked</span>
            <div className="font-display font-extrabold text-3xl text-white mt-1">
              {stats.booked}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-brand-violet/20 border border-brand-violet/30 flex items-center justify-center text-brand-violet">
            <Ticket className="w-6 h-6" />
          </div>
        </div>

        <div className="glass-card p-5 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 uppercase tracking-wider">Checked In</span>
            <div className="font-display font-extrabold text-3xl text-emerald-300 mt-1">
              {stats.checkedIn}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        <div className="glass-card p-5 flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-400 uppercase tracking-wider">Pending Entry</span>
            <div className="font-display font-extrabold text-3xl text-brand-fuchsia mt-1">
              {stats.pending}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-brand-magenta/20 border border-brand-magenta/30 flex items-center justify-center text-brand-magenta">
            <Clock className="w-6 h-6" />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card h-56 bg-white/10" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={loadBookings} />
      ) : flatTickets.length === 0 ? (
        <EmptyState
          title="No tickets yet"
          description="Once you book a show, your QR passes and seat numbers will appear right here."
          actionLabel="Explore Events"
          onAction={() => navigate('/explore')}
        />
      ) : (
        <div className="space-y-6">
          {bookings.map((booking) => (
            <section key={booking.id} className="glass-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-surface-900">
                    <EventPoster
                      event={{
                        id: booking.event_id,
                        title: booking.event_title,
                        artist: booking.artist,
                        poster_url: booking.poster_url,
                      }}
                      size="sm"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono text-white font-semibold">
                        Booking #{booking.id}
                      </span>
                      <span>·</span>
                      <span>{formatINR(booking.total_amount)}</span>
                      <span>·</span>
                      <span className="capitalize">{booking.status}</span>
                    </div>
                    <h2 className="font-display font-bold text-xl text-white mt-1 truncate">
                      {booking.event_title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 mt-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-brand-violet" />
                        {formatEventDate(booking.event_date)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-brand-magenta" />
                        {booking.venue}, {booking.city}
                      </span>
                    </div>
                  </div>
                </div>

                {booking.status === 'confirmed' && (
                  <div className="flex items-center gap-2 self-start sm:self-center">
                    {confirmCancelId === booking.id ? (
                      <>
                        <button
                          type="button"
                          disabled={cancellingId === booking.id}
                          onClick={() => handleCancel(booking.id)}
                          className="btn-secondary !min-h-[38px] !px-3 text-xs bg-rose-500/25 text-rose-100 border-rose-400/50"
                        >
                          {cancellingId === booking.id ? 'Cancelling...' : 'Confirm Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="btn-secondary !min-h-[38px] !px-3 text-xs"
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setConfirmCancelId(booking.id);
                        }}
                        className="btn-secondary !min-h-[40px] text-xs text-rose-300 border-rose-500/30 hover:bg-rose-500/20"
                      >
                        <XCircle className="w-4 h-4" />
                        Cancel Booking
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(booking.tickets || []).map((t) => {
                  const badge = getTicketStatusBadge(booking.status, t.is_used);
                  return (
                    <article
                      key={t.id}
                      className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                        <div className="font-semibold text-white">
                          {t.ticket_type_name} · Seat {t.seat_label}
                        </div>
                        <div className="font-mono text-xs text-brand-fuchsia break-all">
                          {t.ticket_code}
                        </div>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              playClick();
                              downloadTicketPass(qrRefs.current[t.id], t, booking.event_title);
                            }}
                            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download QR
                          </button>
                        </div>
                      </div>

                      <div
                        ref={(el) => {
                          qrRefs.current[t.id] = el;
                        }}
                        className={`p-2 rounded-xl bg-white shrink-0 ${
                          booking.status === 'cancelled' ? 'opacity-40 grayscale' : ''
                        }`}
                      >
                        <QRCodeSVG
                          value={JSON.stringify({
                            booking_id: booking.id,
                            ticket_code: t.ticket_code,
                          })}
                          size={84}
                          level="M"
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
