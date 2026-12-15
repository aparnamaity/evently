import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Calendar, Check, CheckCircle2, Download, MapPin, Ticket } from 'lucide-react';
import { getBookingById } from '../api/bookings';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatEventDate, formatINR } from '../utils/formatters';
import { downloadTicketPass } from '../utils/downloadTicket';
import EventPoster from '../components/EventPoster';
import { ErrorState } from '../components/States';

const STEPS = ['Seats', 'Details', 'Payment', 'Confirmed'];

export default function BookingConfirmationPage() {
  const { bookingId } = useParams();
  const location = useLocation();
  const { recordStep } = useJourney();
  const { playClick, playError } = useSound();

  const [booking, setBooking] = useState(location.state?.booking || null);
  const [loading, setLoading] = useState(!location.state?.booking);
  const [error, setError] = useState('');
  const qrRefs = useRef({});

  const loadBooking = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getBookingById(bookingId);
      setBooking(data);
    } catch (err) {
      setError(err.message || 'Unable to load booking confirmation.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [bookingId, playError]);

  useEffect(() => {
    recordStep(`/booking-confirmed/${bookingId}`, 'Confirmed');
    if (!booking) {
      loadBooking();
    }
  }, [booking, bookingId, loadBooking, recordStep]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 animate-pulse space-y-5">
        <div className="h-16 rounded-2xl bg-white/10" />
        <div className="h-72 rounded-3xl bg-white/10" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <ErrorState message={error || 'Booking not found'} onRetry={loadBooking} />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-8">
      {/* Stepper all done */}
      <nav aria-label="Checkout progress" className="glass-card p-4">
        <ol className="grid grid-cols-4 gap-2">
          {STEPS.map((label) => (
            <li key={label} className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-emerald-500 text-surface-950 flex items-center justify-center text-xs font-bold shrink-0">
                <Check className="w-4 h-4" />
              </span>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">{label}</span>
            </li>
          ))}
        </ol>
      </nav>

      {/* Confirmation Hero */}
      <div className="glass-card p-6 sm:p-8 text-center space-y-3 border-emerald-400/30 bg-emerald-950/10">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <div className="flex items-center justify-center gap-2">
          <h1 className="font-display font-extrabold text-3xl text-white">Booking Confirmed!</h1>
          {booking.is_demo_payment !== false && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 border border-amber-400/35 text-amber-200">
              Demo Payment
            </span>
          )}
        </div>
        <p className="text-sm text-slate-300">
          Booking ID <strong className="text-white">#{booking.id}</strong> · Total paid{' '}
          <strong className="text-brand-fuchsia">{formatINR(booking.total_amount)}</strong>
          {booking.transaction_ref && (
            <>
              {' '}
              · Ref <code className="text-xs text-slate-200">{booking.transaction_ref}</code>
            </>
          )}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm text-slate-300 pt-1">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-brand-violet" />
            {formatEventDate(booking.event_date || booking.event?.event_date)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-brand-magenta" />
            {booking.venue || booking.event?.venue}, {booking.city || booking.event?.city}
          </span>
        </div>
      </div>

      {/* Digital QR Ticket Passes */}
      <div className="space-y-4">
        <h2 className="font-display font-bold text-xl text-white">Your Digital Tickets</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {(booking.tickets || []).map((t) => (
            <article
              key={t.id}
              className="glass-card p-5 flex flex-col justify-between gap-4 border-brand-violet/30"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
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
                  <div className="space-y-1 min-w-0">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300">
                      Confirmed
                    </span>
                    <h3 className="font-display font-bold text-lg text-white truncate">
                      {booking.event_title}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {t.ticket_type_name} · Seat <strong className="text-white">{t.seat_label}</strong>
                    </p>
                    <p className="font-mono text-xs text-brand-fuchsia pt-1">{t.ticket_code}</p>
                  </div>
                </div>

                <div
                  ref={(el) => {
                    qrRefs.current[t.id] = el;
                  }}
                  className="p-2.5 rounded-2xl bg-white shrink-0"
                >
                  <QRCodeSVG
                    value={JSON.stringify({
                      booking_id: booking.id,
                      ticket_code: t.ticket_code,
                      event: booking.event_title,
                    })}
                    size={96}
                    level="M"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  playClick();
                  downloadTicketPass(qrRefs.current[t.id], t, booking.event_title);
                }}
                className="btn-secondary w-full text-xs"
              >
                <Download className="w-4 h-4" />
                Download Ticket Pass
              </button>
            </article>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link to="/tickets" onClick={playClick} className="btn-primary">
          <Ticket className="w-4 h-4" />
          Go to My Tickets
        </Link>
        <Link to="/explore" onClick={playClick} className="btn-secondary">
          Discover More Events
        </Link>
      </div>
    </div>
  );
}
