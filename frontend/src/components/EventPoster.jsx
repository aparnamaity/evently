import { useEffect, useState } from 'react';
import { getEventInitials, getPosterGradient } from '../utils/formatters';

/**
 * EventPoster
 * -----------
 * Renders the event's `poster_url` (or an optional `srcOverride` for gallery views).
 * If `poster_url` is empty OR the local image fails to load, it gracefully falls back
 * to a dark-purple/magenta gradient placeholder featuring the event initials.
 */
export default function EventPoster({
  event,
  srcOverride,
  alt,
  className = '',
  size = 'md',
  eager = false,
}) {
  const title = event?.title || 'Evently';
  const imageSrc = srcOverride || event?.poster_url || '';
  const [imgError, setImgError] = useState(false);

  // Reset error flag whenever the image URL changes
  useEffect(() => {
    setImgError(false);
  }, [imageSrc]);

  const initials = getEventInitials(title);
  const gradient = getPosterGradient(event?.id);

  if (imageSrc && !imgError) {
    return (
      <img
        src={imageSrc}
        alt={alt || `${title} — ${event?.artist || 'Evently'} event poster`}
        onError={() => setImgError(true)}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className={`object-cover w-full h-full ${className}`}
      />
    );
  }

  const textSize =
    size === 'lg' ? 'text-5xl sm:text-6xl' : size === 'sm' ? 'text-xl' : 'text-3xl sm:text-4xl';

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br ${gradient} flex items-center justify-center select-none ${className}`}
      role="img"
      aria-label={alt || `${title} poster placeholder`}
    >
      {/* Subtle geometric glow orbs */}
      <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-white/15 blur-2xl" />
      <div className="absolute -bottom-10 -left-10 w-36 h-36 rounded-full bg-black/30 blur-2xl" />
      <div
        className="absolute inset-0 opacity-15"
        style={{
          backgroundImage:
            'radial-gradient(circle at 2px 2px, rgba(255,255,255,0.6) 1px, transparent 0)',
          backgroundSize: '18px 18px',
        }}
      />
      <div className="relative z-10 flex flex-col items-center gap-1 text-center px-3">
        <span className={`font-display font-extrabold tracking-tight text-white drop-shadow ${textSize}`}>
          {initials}
        </span>
        {size !== 'sm' && event?.category && (
          <span className="text-[11px] uppercase tracking-[0.2em] text-white/80 font-semibold">
            {event.category}
          </span>
        )}
      </div>
    </div>
  );
}
