import { Link } from 'react-router-dom';
import { Calendar, Flame, MapPin, Ticket } from 'lucide-react';
import EventPoster from './EventPoster';
import {
  formatShortDate,
  getAvailabilityStatus,
  getPriceRange,
} from '../utils/formatters';
import { useSound } from '../hooks/useSound';

/**
 * EventCard
 * ---------
 * Photographic portrait card (3:4 poster ratio) for Explore & Home grids.
 * Displays `poster_url` (with gradient+initials fallback), availability badges,
 * and INR price range.
 */
export default function EventCard({ event }) {
  const { playClick, playHover } = useSound();
  const availability = getAvailabilityStatus(event.ticket_types);
  const priceRange = getPriceRange(event.ticket_types);

  return (
    <Link
      to={`/events/${event.id}`}
      onClick={playClick}
      onMouseEnter={playHover}
      className="group glass-card-hover overflow-hidden flex flex-col focus-visible:ring-2 focus-visible:ring-brand-magenta bg-black/40"
    >
      <div className="relative aspect-[3/4] overflow-hidden bg-surface-900">
        <EventPoster
          event={event}
          className="transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-surface-950 via-surface-950/35 to-black/20" />

        {/* Top badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-black/65 backdrop-blur-md border border-white/15 text-slate-100">
            {event.category}
          </span>

          {availability.isSoldOut ? (
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-600/95 text-white shadow">
              Sold out
            </span>
          ) : availability.isLimited ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-400 text-surface-950 shadow">
              <Flame className="w-3.5 h-3.5" />
              {availability.label}
            </span>
          ) : null}
        </div>

        {/* Bottom city & date overlay */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-slate-100">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm">
            <MapPin className="w-3.5 h-3.5 text-brand-magenta" />
            {event.city}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-sm">
            <Calendar className="w-3.5 h-3.5 text-brand-violet" />
            {formatShortDate(event.event_date)}
          </span>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-base sm:text-lg text-white group-hover:text-brand-fuchsia transition-colors line-clamp-1">
            {event.title}
          </h3>
          <p className="text-sm text-slate-300 line-clamp-1 mt-0.5">{event.artist}</p>
          <p className="text-xs text-slate-400 line-clamp-1 mt-1">{event.venue}</p>
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
          <div>
            <span className="block text-[11px] uppercase tracking-wider text-slate-400">
              Tickets from
            </span>
            <span className="font-bold text-white text-sm sm:text-base">{priceRange}</span>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
              availability.isSoldOut
                ? 'bg-white/5 text-slate-400 border border-white/10'
                : 'bg-white/10 text-white border border-white/15 group-hover:bg-brand-magenta group-hover:border-transparent'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            {availability.isSoldOut ? 'View details' : 'Book'}
          </span>
        </div>
      </div>
    </Link>
  );
}
