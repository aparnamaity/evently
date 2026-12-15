/**
 * EventlyLogo
 * -----------
 * Custom SVG brand emblem representing a notched event ticket pass with an inner
 * live-stage play triangle, blending deep navy, violet, and magenta.
 */
export function EventlyMark({ className = 'w-9 h-9' }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="evently-mark-grad" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#101B3D" />
          <stop offset="42%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#evently-mark-grad)" />
      <rect
        x="2.75"
        y="2.75"
        width="34.5"
        height="34.5"
        rx="10.25"
        stroke="#ffffff"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />
      <path
        d="M10.5 13.5C10.5 12.1193 11.6193 11 13 11H27C28.3807 11 29.5 12.1193 29.5 13.5V16.6C28.15 16.95 27.15 18.18 27.15 19.65C27.15 21.12 28.15 22.35 29.5 22.7V26.5C29.5 27.8807 28.3807 29 27 29H13C11.6193 29 10.5 27.8807 10.5 26.5V22.7C11.85 22.35 12.85 21.12 12.85 19.65C12.85 18.18 11.85 16.95 10.5 16.6V13.5Z"
        fill="#ffffff"
        fillOpacity="0.96"
      />
      <path d="M16.6 15.8L24.6 20L16.6 24.2V15.8Z" fill="#172554" />
    </svg>
  );
}

export default function EventlyLogo({ size = 'md', showWordmark = true }) {
  const markSizes = {
    sm: 'w-8 h-8',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
  };
  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <EventlyMark className={`${markSizes[size] || markSizes.md} shadow-glow-magenta rounded-xl`} />
      {showWordmark && (
        <span className={`font-display font-extrabold tracking-tight text-white ${textSizes[size] || textSizes.md}`}>
          Event<span className="text-brand-magenta">ly</span>
        </span>
      )}
    </span>
  );
}
