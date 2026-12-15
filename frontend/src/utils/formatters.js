/**
 * formatters.js
 * -------------
 * Shared formatting helpers for Indian Rupee (₹) currency, dates,
 * availability tags, and poster gradient placeholders.
 */

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(amount) {
  if (typeof amount !== 'number' || Number.isNaN(amount)) return '₹0';
  return inrFormatter.format(amount);
}

export function formatEventDate(isoString) {
  if (!isoString) return 'TBA';
  const d = new Date(isoString);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDate(isoString) {
  if (!isoString) return 'TBA';
  const d = new Date(isoString);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatEventTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  return d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function getPriceRange(ticketTypes = []) {
  if (!ticketTypes.length) return 'Free';
  const prices = ticketTypes.map((t) => t.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  if (min === max) return formatINR(min);
  return `${formatINR(min)} – ${formatINR(max)}`;
}

export function getTotalAvailable(ticketTypes = []) {
  return ticketTypes.reduce((sum, t) => sum + (t.available_quantity || 0), 0);
}

/**
 * Derives a human-readable availability badge from ticket_types[].
 * Keeps UI badges consistent across Home, Explore, and Event Details.
 */
export function getAvailabilityStatus(ticketTypes = []) {
  const total = getTotalAvailable(ticketTypes);
  if (total <= 0) {
    return { label: 'Sold out', tone: 'sold_out', isSoldOut: true, isLimited: false };
  }
  if (total <= 30) {
    return { label: 'Likely to sell out', tone: 'limited', isSoldOut: false, isLimited: true };
  }
  if (total <= 80) {
    return { label: 'Limited availability', tone: 'warning', isSoldOut: false, isLimited: true };
  }
  return { label: 'Available', tone: 'available', isSoldOut: false, isLimited: false };
}

/**
 * Extracts 1-2 uppercase initials for empty poster_url placeholders.
 */
export function getEventInitials(title = '') {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'EV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const POSTER_GRADIENTS = [
  'from-violet-700 via-fuchsia-700 to-rose-600',
  'from-indigo-800 via-purple-700 to-pink-600',
  'from-purple-900 via-violet-700 to-cyan-600',
  'from-rose-700 via-pink-700 to-indigo-800',
  'from-fuchsia-800 via-purple-800 to-indigo-900',
  'from-violet-800 via-indigo-700 to-fuchsia-600',
];

export function getPosterGradient(id = 1) {
  const idx = Math.abs(Number(id) || 0) % POSTER_GRADIENTS.length;
  return POSTER_GRADIENTS[idx];
}

const CATEGORY_POSTER_DEFAULTS = {
  concerts: '/posters/sufi-night-live.jpg',
  music: '/posters/sufi-night-live.jpg',
  concert: '/posters/sufi-night-live.jpg',
  comedy: '/posters/chai-chaos-punchlines.jpg',
  theatre: '/posters/midnight-monsoon-play.jpg',
  workshops: '/posters/analog-cyanotype-lab.jpg',
  nightlife: '/posters/neon-monsoon.jpg',
  festivals: '/posters/deccan-sound-fest.jpg',
  festival: '/posters/deccan-sound-fest.jpg',
  food: '/posters/street-food-carnival.jpg',
  cultural: '/posters/cultural-heritage-fest.jpg',
  conference: '/posters/ai-cloud-summit.jpg',
  sports: '/posters/premier-cricket-night.jpg',
};

export function getCategoryFallbackPoster(category = '') {
  const key = String(category || '').trim().toLowerCase();
  return CATEGORY_POSTER_DEFAULTS[key] || '/posters/sufi-night-live.jpg';
}

export const CURATED_POSTER_CHOICES = [
  { label: 'Pop Arena Tour (Moonlight)', url: '/posters/moonlight-pop-arena.jpg' },
  { label: 'Stadium Eras Symphony', url: '/posters/midnight-eras-symphony.jpg' },
  { label: 'Acoustic Loop Stadium', url: '/posters/acoustic-loop-tour.jpg' },
  { label: 'Bollywood Orchestral Live', url: '/posters/soulful-melodies-live.jpg' },
  { label: 'Concert / Sufi Live', url: '/posters/sufi-night-live.jpg' },
  { label: 'IndiPop Stage', url: '/posters/indipop-unplugged.jpg' },
  { label: 'Jazz & Acoustic', url: '/posters/howrah-twilight-jazz.jpg' },
  { label: 'Comedy Stand-Up', url: '/posters/chai-chaos-punchlines.jpg' },
  { label: 'Food & Street Carnival', url: '/posters/street-food-carnival.jpg' },
  { label: 'Cultural Heritage Fest', url: '/posters/cultural-heritage-fest.jpg' },
  { label: 'College Campus Fest', url: '/posters/campus-beats-fest.jpg' },
  { label: 'Immersive Art Exhibition', url: '/posters/luminous-canvas-art.jpg' },
  { label: 'Music & Indie Festival', url: '/posters/deccan-sound-fest.jpg' },
  { label: 'Nightlife / Electronic', url: '/posters/neon-monsoon.jpg' },
  { label: 'Theatre Drama', url: '/posters/midnight-monsoon-play.jpg' },
  { label: 'Art & Photo Workshop', url: '/posters/analog-cyanotype-lab.jpg' },
  { label: 'Tech Conference', url: '/posters/ai-cloud-summit.jpg' },
  { label: 'Night Cricket / Sports', url: '/posters/premier-cricket-night.jpg' },
];
