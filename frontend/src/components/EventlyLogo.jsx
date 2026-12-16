/**
 * EventlyLogo
 * -----------
 * Brand emblem using Evently's square gradient app icon (`/evently-gradient.png`)
 * alongside the Evently wordmark.
 */
export function EventlyMark({ className = 'w-9 h-9' }) {
  return (
    <img
      src="/evently-gradient.png"
      alt="Evently"
      draggable={false}
      className={`shrink-0 object-cover select-none ${className}`}
    />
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
