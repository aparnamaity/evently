import { useEffect, useRef, useState } from 'react';
import { resolveMediaUrl } from '../api/client';
import {
  getCategoryFallbackPoster,
  getEventInitials,
  getPosterGradient,
} from '../utils/formatters';

/**
 * EventPoster
 * -----------
 * Renders the event's `poster_url` (or `srcOverride`) with:
 * - Zero-flicker detection for already-cached images (`imgRef.current.complete`)
 * - Smooth shimmer skeleton while loading
 * - `fit="cover"` (default 3:4 portrait cards) or `fit="showcase"` (ambient blurred backdrop + sharp centered poster for 16:9 gallery banners so portrait posters never stretch or crop awkwardly)
 * - Category-matched local fallback image + gradient/initials ultimate fallback
 */
export default function EventPoster({
  event,
  srcOverride,
  alt,
  className = '',
  size = 'md',
  eager = false,
  fit = 'cover',
}) {
  const title = event?.title || 'Evently';
  const primarySrc = resolveMediaUrl(srcOverride || event?.poster_url || '');
  const categoryFallback = getCategoryFallbackPoster(event?.category);
  const initialSrc = primarySrc || categoryFallback;

  const imgRef = useRef(null);
  const [currentSrc, setCurrentSrc] = useState(initialSrc);
  const [loaded, setLoaded] = useState(false);
  const [failedAll, setFailedAll] = useState(!initialSrc);

  useEffect(() => {
    setCurrentSrc(initialSrc);
    setFailedAll(!initialSrc);
    // Avoid flicker if browser already cached the image synchronously
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0 && el.getAttribute('src') === initialSrc) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [initialSrc]);

  const handleImgError = () => {
    if (currentSrc !== categoryFallback && categoryFallback) {
      setCurrentSrc(categoryFallback);
      setLoaded(false);
      return;
    }
    setFailedAll(true);
  };

  const initials = getEventInitials(title);
  const gradient = getPosterGradient(event?.id);

  if (currentSrc && !failedAll) {
    const isShowcase = fit === 'showcase';
    return (
      <div className="relative w-full h-full overflow-hidden bg-navy-950">
        {!loaded && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-navy-900 via-surface-850 to-surface-950 animate-pulse"
          />
        )}

        {isShowcase && (
          <img
            src={currentSrc}
            alt=""
            aria-hidden="true"
            className={`absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-55 transition-opacity duration-300 ${
              loaded ? 'opacity-55' : 'opacity-0'
            }`}
          />
        )}

        <img
          ref={imgRef}
          src={currentSrc}
          alt={alt || `${title}${event?.artist ? ` — ${event.artist}` : ''} event poster`}
          onLoad={() => setLoaded(true)}
          onError={handleImgError}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className={
            isShowcase
              ? `relative z-10 w-full h-full object-contain transition-opacity duration-300 ${
                  loaded ? 'opacity-100' : 'opacity-0'
                } ${className}`
              : `w-full h-full object-cover object-[50%_22%] transition-opacity duration-300 ${
                  loaded ? 'opacity-100' : 'opacity-0'
                } ${className}`
          }
        />
      </div>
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
