import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  Clock,
  CreditCard,
  Info,
  Lock,
  LogIn,
  Smartphone,
} from 'lucide-react';
import { createBooking } from '../api/bookings';
import { releaseEventSeats } from '../api/events';
import { useAuth } from '../context/AuthContext';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatEventDate, formatINR } from '../utils/formatters';
import EventPoster from '../components/EventPoster';
import { EmptyState } from '../components/States';

const STEPS = ['Seats', 'Details', 'Payment', 'Confirmed'];
const CHECKOUT_DRAFT_KEY = 'evently_checkout_draft';

export default function CheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();

  // Read state from navigation OR restore draft if user returned from /login
  const initialState = useMemo(() => {
    if (location.state?.event) return location.state;
    try {
      const raw = window.sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, [location.state]);

  const {
    mode = 'quick',
    event,
    seats = [],
    items = [],
    hold_token: holdToken = null,
    hold_expires_at: holdExpiresAt = null,
  } = initialState;

  const [stepIndex, setStepIndex] = useState(1);
  const [attendeeName, setAttendeeName] = useState(user?.name || '');
  const [attendeeEmail, setAttendeeEmail] = useState(user?.email || '');
  const [attendeePhone, setAttendeePhone] = useState('+91 98765 43210');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [upiId, setUpiId] = useState('ananya@okicici');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(() => {
    if (!holdExpiresAt) return 15 * 60;
    return Math.max(0, Math.floor((new Date(holdExpiresAt).getTime() - Date.now()) / 1000));
  });

  // Stable idempotency key per checkout session to prevent duplicate submissions
  const idempotencyKeyRef = useRef(
    `EVT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
  );

  useEffect(() => {
    recordStep('/checkout', 'Checkout');
  }, [recordStep]);

  useEffect(() => {
    if (user) {
      setAttendeeName((prev) => prev || user.name || '');
      setAttendeeEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  // Real-time countdown for backend seat hold
  useEffect(() => {
    if (mode !== 'seats' || !holdExpiresAt) return undefined;
    const update = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(holdExpiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [mode, holdExpiresAt]);

  const holdExpired = mode === 'seats' && Boolean(holdExpiresAt) && secondsLeft <= 0;

  const subtotal = useMemo(() => {
    if (mode === 'seats') {
      return seats.reduce((sum, s) => sum + (s.price || 0), 0);
    }
    return items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  }, [mode, seats, items]);

  const ticketCount = useMemo(() => {
    if (mode === 'seats') return seats.length;
    return items.reduce((sum, i) => sum + i.quantity, 0);
  }, [mode, seats, items]);

  const convenienceFee = Math.round(subtotal * 0.04);
  const grandTotal = subtotal + convenienceFee;

  if (!event || ticketCount === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <EmptyState
          title="Your checkout cart is empty"
          description="Pick an event and select seats or tickets first to continue to checkout."
          actionLabel="Explore Events"
          onAction={() => navigate('/explore')}
        />
      </div>
    );
  }

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleReleaseAndGoBack = async () => {
    playClick();
    if (mode === 'seats' && holdToken && user) {
      try {
        await releaseEventSeats(event.id, { hold_token: holdToken });
      } catch {
        // Ignore release errors when navigating back
      }
    }
    window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
    navigate(mode === 'seats' ? `/events/${event.id}/seats` : `/events/${event.id}`);
  };

  const handleSignInToContinue = () => {
    playClick();
    try {
      window.sessionStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(initialState));
    } catch {
      // Ignore storage failure
    }
    navigate('/login', {
      state: {
        from: '/checkout',
        reason: 'Please sign in to complete your booking and generate QR tickets.',
      },
    });
  };

  const handleDetailsSubmit = (e) => {
    e.preventDefault();
    if (!attendeeName.trim() || !attendeeEmail.trim()) {
      playError();
      setError('Please enter attendee name and email address.');
      return;
    }
    setError('');
    playClick();
    setStepIndex(2);
  };

  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (holdExpired) {
      playError();
      setError('Your seat hold has expired. Please return to the seat map to select seats again.');
      return;
    }
    if (!user) {
      handleSignInToContinue();
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const booking = await createBooking({
        event_id: event.id,
        user_id: user.id,
        attendee_name: attendeeName.trim(),
        attendee_email: attendeeEmail.trim(),
        attendee_phone: attendeePhone.trim(),
        payment_method: paymentMethod,
        idempotency_key: idempotencyKeyRef.current,
        hold_token: holdToken || undefined,
        seat_ids: mode === 'seats' ? seats.map((s) => s.id) : undefined,
        seats: mode === 'seats' ? seats : undefined,
        items: mode === 'quick' ? items : undefined,
      });
      window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
      setStepIndex(3);
      playSuccess();
      navigate(`/booking-confirmed/${booking.id}`, {
        state: { booking },
        replace: true,
      });
    } catch (err) {
      playError();
      setError(err.message || 'Booking failed. Please review your selection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-6">
      {/* Progress Stepper */}
      <nav aria-label="Checkout progress" className="glass-card p-4 sm:p-5">
        <ol className="grid grid-cols-4 gap-2">
          {STEPS.map((label, idx) => {
            const done = idx < stepIndex;
            const current = idx === stepIndex;
            return (
              <li key={label} className="flex items-center gap-2">
                <span
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    done
                      ? 'bg-emerald-500 text-surface-950'
                      : current
                      ? 'bg-brand-magenta text-white shadow-glow-magenta'
                      : 'bg-white/10 text-slate-400'
                  }`}
                >
                  {done ? <Check className="w-4 h-4" /> : idx + 1}
                </span>
                <span
                  className={`text-xs sm:text-sm font-semibold truncate ${
                    current || done ? 'text-white' : 'text-slate-400'
                  }`}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Seat Hold Timer Banner */}
      {mode === 'seats' && holdExpiresAt && (
        <div
          role="status"
          className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-sm ${
            holdExpired
              ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
              : 'bg-amber-500/15 border-amber-400/35 text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2">
            {holdExpired ? (
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
            ) : (
              <Clock className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            {holdExpired ? (
              <span>Your temporary seat reservation expired. Held seats were released.</span>
            ) : (
              <span>
                Selected seats are temporarily held for you:{' '}
                <strong className="font-mono text-white">{formatTimer(secondsLeft)}</strong>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleReleaseAndGoBack}
            className="text-xs font-semibold underline hover:text-white"
          >
            {holdExpired ? 'Re-select seats' : 'Release & change seats'}
          </button>
        </div>
      )}

      {/* Auth Gate Notice if not signed in */}
      {!user && (
        <div className="p-4 rounded-2xl bg-brand-violet/15 border border-brand-violet/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-slate-200">
            <strong className="text-white block">Sign in required to issue QR tickets</strong>
            Your cart is saved. Sign in or create an account to confirm this booking under your profile.
          </div>
          <button type="button" onClick={handleSignInToContinue} className="btn-primary shrink-0">
            <LogIn className="w-4 h-4" />
            Sign in to Continue
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 glass-card p-6 sm:p-8">
          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          {stepIndex === 1 && (
            <form onSubmit={handleDetailsSubmit} className="space-y-5">
              <div>
                <h1 className="font-display font-bold text-2xl text-white">Attendee Details</h1>
                <p className="text-sm text-slate-400 mt-1">
                  Your digital QR passes will be linked to your account and attendee details.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="att-name" className="text-xs font-semibold text-slate-300 block mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="att-name"
                    type="text"
                    required
                    value={attendeeName}
                    onChange={(e) => setAttendeeName(e.target.value)}
                    placeholder="Ananya Verma"
                    className="input-field"
                  />
                </div>

                <div>
                  <label htmlFor="att-email" className="text-xs font-semibold text-slate-300 block mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="att-email"
                    type="email"
                    required
                    value={attendeeEmail}
                    onChange={(e) => setAttendeeEmail(e.target.value)}
                    placeholder="ananya@evently.in"
                    className="input-field"
                  />
                </div>

                <div>
                  <label htmlFor="att-phone" className="text-xs font-semibold text-slate-300 block mb-1.5">
                    WhatsApp / Mobile Number
                  </label>
                  <input
                    id="att-phone"
                    type="tel"
                    required
                    value={attendeePhone}
                    onChange={(e) => setAttendeePhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="input-field"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleReleaseAndGoBack}
                  className="btn-secondary"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button type="submit" disabled={holdExpired} className="btn-primary">
                  Continue to Payment
                </button>
              </div>
            </form>
          )}

          {stepIndex === 2 && (
            <form onSubmit={handleConfirmPayment} className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="font-display font-bold text-2xl text-white">Test / Demo Payment</h1>
                  <p className="text-sm text-slate-400 mt-1">
                    No live payment gateway is configured — bookings are confirmed in demo mode with no real charge.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/20 border border-amber-400/40 text-amber-200 shrink-0">
                  Demo Mode
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-indigo-950/50 border border-indigo-400/25 flex items-start gap-2.5 text-xs text-slate-300">
                <Info className="w-4 h-4 text-brand-violet shrink-0 mt-0.5" />
                <span>
                  This step records a <strong className="text-white">demo transaction</strong> in the backend database and permanently reserves your selected seats/tickets. To process real money, integrate Razorpay or Stripe keys.
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'UPI', label: 'UPI (Demo)', icon: Smartphone },
                  { id: 'Card', label: 'Card (Demo)', icon: CreditCard },
                  { id: 'NetBanking', label: 'NetBanking', icon: Building2 },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        playClick();
                        setPaymentMethod(m.id);
                      }}
                      className={`min-h-[54px] p-3 rounded-xl border flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-brand-magenta/25 border-brand-magenta text-white'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              {paymentMethod === 'UPI' && (
                <div>
                  <label htmlFor="upi-id" className="text-xs font-semibold text-slate-300 block mb-1.5">
                    Demo UPI ID
                  </label>
                  <input
                    id="upi-id"
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="input-field"
                  />
                </div>
              )}

              {paymentMethod === 'Card' && (
                <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 text-xs text-slate-300">
                  Demo Test Card ending in <strong className="text-white">4242</strong> selected for test booking confirmation.
                </div>
              )}

              {paymentMethod === 'NetBanking' && (
                <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 text-xs text-slate-300">
                  Demo NetBanking test authorization selected.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setStepIndex(1);
                  }}
                  className="btn-secondary"
                >
                  <ArrowLeft className="w-4 h-4" /> Edit Details
                </button>
                <button
                  type="submit"
                  disabled={submitting || holdExpired}
                  className="btn-primary"
                >
                  <Lock className="w-4 h-4" />
                  {submitting
                    ? 'Confirming Booking...'
                    : `Complete Demo Payment (${formatINR(grandTotal)})`}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 glass-card p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-white">Order Summary</h2>
          <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center gap-3.5">
            <div className="w-14 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-surface-900">
              <EventPoster event={event} size="sm" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-white line-clamp-1">{event.title}</div>
              <div className="text-xs text-slate-400 mt-1 line-clamp-2">
                {formatEventDate(event.event_date)} · {event.venue}
              </div>
            </div>
          </div>

          <ul className="space-y-2 text-sm">
            {mode === 'seats'
              ? seats.map((s) => (
                  <li key={s.id} className="flex justify-between text-slate-200">
                    <span>
                      Seat {s.seat_code || s.id} ({s.section || s.tier_name || s.tierName})
                    </span>
                    <span className="font-semibold">{formatINR(s.price)}</span>
                  </li>
                ))
              : items.map((item) => (
                  <li key={item.ticket_type_id} className="flex justify-between text-slate-200">
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-semibold">
                      {formatINR(item.price * item.quantity)}
                    </span>
                  </li>
                ))}
          </ul>

          <div className="pt-3 border-t border-white/10 space-y-2 text-sm">
            <div className="flex justify-between text-slate-400">
              <span>Tickets Subtotal</span>
              <span>{formatINR(subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Convenience Fee (4%)</span>
              <span>{formatINR(convenienceFee)}</span>
            </div>
            <div className="flex justify-between text-white font-extrabold text-lg pt-2 border-t border-white/10">
              <span>Total Payable</span>
              <span className="text-brand-fuchsia">{formatINR(grandTotal)}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
