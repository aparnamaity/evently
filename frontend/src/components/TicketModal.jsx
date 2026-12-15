import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus, Ticket, X } from 'lucide-react';
import { formatINR } from '../utils/formatters';
import { useSound } from '../hooks/useSound';

/**
 * TicketModal
 * -----------
 * Quick-book ticket quantity popup:
 * Shows ticket types (General / Premium / VIP), +/- steppers, live total in ₹,
 * and navigates directly to Checkout with the selected ticket items.
 */
export default function TicketModal({ event, open, onClose }) {
  const navigate = useNavigate();
  const { playClick, playError } = useSound();
  const [quantities, setQuantities] = useState({});

  const ticketTypes = event?.ticket_types || [];

  const totalSelectedCount = useMemo(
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
      const maxAllowed = Math.min(remainingOverall, tt.available_quantity || 0);
      const next = Math.max(0, Math.min(maxAllowed, current + delta));
      return { ...prev, [tt.id]: next };
    });
  };

  const summary = useMemo(() => {
    const items = ticketTypes
      .map((tt) => ({
        ticket_type_id: tt.id,
        name: tt.name,
        price: tt.price,
        quantity: quantities[tt.id] || 0,
      }))
      .filter((item) => item.quantity > 0);

    const totalCount = items.reduce((s, i) => s + i.quantity, 0);
    const totalPrice = items.reduce((s, i) => s + i.price * i.quantity, 0);
    return { items, totalCount, totalPrice };
  }, [ticketTypes, quantities]);

  if (!open || !event) return null;

  const handleCheckout = () => {
    if (summary.totalCount === 0) {
      playError();
      return;
    }
    playClick();
    onClose();
    navigate('/checkout', {
      state: {
        mode: 'quick',
        event,
        items: summary.items,
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-modal-title"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-surface-900 border border-white/15 shadow-glass overflow-hidden animate-fade-up">
        <div className="p-5 border-b border-white/10 flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-brand-magenta">
              Quick Book Tickets
            </span>
            <h2 id="ticket-modal-title" className="font-display font-bold text-xl text-white mt-0.5">
              {event.title}
            </h2>
            <p className="text-xs text-slate-400 mt-1">{event.venue}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              playClick();
              onClose();
            }}
            aria-label="Close ticket popup"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[55vh] overflow-y-auto">
          {ticketTypes.map((tt) => {
            const qty = quantities[tt.id] || 0;
            const soldOut = tt.available_quantity <= 0;

            return (
              <div
                key={tt.id}
                className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-3"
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
                  <div className="text-base font-bold text-brand-fuchsia mt-0.5">
                    {formatINR(tt.price)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={qty <= 0}
                    onClick={() => updateQty(tt, -1)}
                    aria-label={`Decrease ${tt.name} quantity`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center text-white"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-7 text-center font-bold text-white" aria-live="polite">
                    {qty}
                  </span>
                  <button
                    type="button"
                    disabled={
                      soldOut ||
                      qty >= tt.available_quantity ||
                      totalSelectedCount >= 6
                    }
                    onClick={() => updateQty(tt, 1)}
                    aria-label={`Increase ${tt.name} quantity`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-brand-violet/30 hover:bg-brand-violet/50 disabled:opacity-30 flex items-center justify-center text-white"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="p-5 border-t border-white/10 bg-surface-950/70 flex items-center justify-between gap-4">
          <div>
            <span className="text-xs text-slate-400 block">
              {summary.totalCount} {summary.totalCount === 1 ? 'ticket' : 'tickets'} selected
            </span>
            <span className="text-xl font-extrabold text-white">
              {formatINR(summary.totalPrice)}
            </span>
          </div>
          <button
            type="button"
            disabled={summary.totalCount === 0}
            onClick={handleCheckout}
            className="btn-primary"
          >
            <Ticket className="w-4 h-4" />
            Check out
          </button>
        </div>
      </div>
    </div>
  );
}
