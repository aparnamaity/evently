import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Cpu,
  Landmark,
  Laugh,
  MapPin,
  Music,
  Palette,
  Play,
  Search,
  Sparkles,
  Theater,
  Ticket,
  TrendingUp,
  Trophy,
  Utensils,
  Zap,
} from 'lucide-react';
import { resolveMediaUrl } from '../api/client';
import { getEvents } from '../api/events';
import { CATEGORIES, CITIES } from '../mock/data';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatEventTime, formatShortDate } from '../utils/formatters';
import EventCard from '../components/EventCard';
import EventPoster from '../components/EventPoster';
import { EmptyState, ErrorState, EventCardSkeleton } from '../components/States';

const HERO_SHOWCASE_ITEMS = [
  { poster: '/posters/soulful-melodies-live.jpg', hero: '/hero/hero-arijit-singh.jpg' },
  { poster: '/posters/midnight-eras-symphony.jpg', hero: '/hero/hero-taylor-swift.jpg' },
  { poster: '/posters/moonlight-pop-arena.jpg', hero: '/hero/hero-ariana-grande.jpg' },
  { poster: '/posters/acoustic-loop-tour.jpg', hero: '/hero/hero-ed-sheeran.jpg' },
  { poster: '/posters/deccan-sound-fest.jpg', hero: '/hero/hero-winter-indie-fest.jpg' },
  { poster: '/posters/campus-beats-fest.jpg', hero: '/hero/hero-campus-beats.jpg' },
  { poster: '/posters/cultural-heritage-fest.jpg', hero: '/hero/hero-utsav-cultural.jpg' },
  { poster: '/posters/luminous-canvas-art.jpg', hero: '/hero/hero-luminous-art.jpg' },
  { poster: '/posters/analog-cyanotype-lab.jpg', hero: '/hero/hero-cyanotype-workshop.jpg' },
  { poster: '/posters/premier-cricket-night.jpg', hero: '/hero/hero-premier-cricket.jpg' },
];

const HERO_SHOWCASE_ORDER = new Map(HERO_SHOWCASE_ITEMS.map((item, idx) => [item.poster, idx]));
const HERO_BANNER_BY_POSTER = new Map(HERO_SHOWCASE_ITEMS.map((item) => [item.poster, item.hero]));
let pageLoadHeroSlot = null;

function getHeroRotationIndex(poolLength) {
  if (poolLength <= 1) return 0;
  if (pageLoadHeroSlot === null) {
    let next = 0;
    try {
      const prev = Number.parseInt(window.localStorage.getItem('evently_hero_rotation_idx') || '-1', 10);
      next = Number.isFinite(prev) ? (prev + 1) % poolLength : 0;
      window.localStorage.setItem('evently_hero_rotation_idx', String(next));
    } catch {
      next = 0;
    }
    pageLoadHeroSlot = next;
  }
  return pageLoadHeroSlot % poolLength;
}

const CATEGORY_META = {
  Concerts: { icon: Music, gradient: 'from-violet-600/25 to-fuchsia-600/20 border-violet-400/25' },
  Comedy: { icon: Laugh, gradient: 'from-amber-500/20 to-rose-500/20 border-amber-400/25' },
  Food: { icon: Utensils, gradient: 'from-orange-500/20 to-rose-500/20 border-orange-400/25' },
  Cultural: { icon: Landmark, gradient: 'from-fuchsia-600/25 to-amber-500/20 border-fuchsia-400/25' },
  Theatre: { icon: Theater, gradient: 'from-indigo-600/25 to-purple-600/20 border-indigo-400/25' },
  Workshops: { icon: Palette, gradient: 'from-cyan-500/20 to-violet-500/20 border-cyan-400/25' },
  Nightlife: { icon: Zap, gradient: 'from-pink-600/25 to-rose-600/20 border-pink-400/25' },
  Festivals: { icon: Sparkles, gradient: 'from-emerald-500/20 to-teal-500/20 border-emerald-400/25' },
  Sports: { icon: Trophy, gradient: 'from-emerald-500/25 to-cyan-500/20 border-emerald-400/30' },
  Conference: { icon: Cpu, gradient: 'from-blue-600/25 to-violet-600/20 border-blue-400/25' },
};

export default function HomePage() {
  const navigate = useNavigate();
  const { recordStep } = useJourney();
  const { playClick, playHover, playError } = useSound();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('All Cities');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Subtle parallax/zoom on hero image while scrolling (disabled when prefers-reduced-motion)
  const [scrollY, setScrollY] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    recordStep('/', 'Home');
  }, [recordStep]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    const onChange = (e) => setReducedMotion(e.matches);
    media.addEventListener('change', onChange);

    const onScroll = () => {
      if (!media.matches) {
        setScrollY(Math.min(400, window.scrollY));
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      media.removeEventListener('change', onChange);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getEvents();
      setEvents(data || []);
    } catch (err) {
      setError(err.message || 'Unable to fetch events.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [playError]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    playClick();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (selectedCity && selectedCity !== 'All Cities') params.set('city', selectedCity);
    navigate(`/explore${params.toString() ? `?${params.toString()}` : ''}`);
  };

  // Hero showcase rotates on every open/reopen across the curated high-res event posters
  const sortedUpcoming = [...events].sort(
    (a, b) => new Date(a.event_date) - new Date(b.event_date)
  );
  const heroPool = sortedUpcoming
    .filter((e) => HERO_SHOWCASE_ORDER.has(e.poster_url))
    .sort((a, b) => HERO_SHOWCASE_ORDER.get(a.poster_url) - HERO_SHOWCASE_ORDER.get(b.poster_url));
  const rotationPool = heroPool.length > 0 ? heroPool : sortedUpcoming;
  const heroIndex = rotationPool.length > 0 ? getHeroRotationIndex(rotationPool.length) : 0;
  const heroEvent = rotationPool[heroIndex];
  const heroBgSrc =
    HERO_BANNER_BY_POSTER.get(heroEvent?.poster_url) ||
    resolveMediaUrl(heroEvent?.poster_url) ||
    HERO_SHOWCASE_ITEMS[0].hero;

  useEffect(() => {
    setHeroImgFailed(false);
  }, [heroBgSrc]);

  const heroCards =
    rotationPool.length > 0
      ? [
          ...rotationPool.slice(heroIndex, heroIndex + 4),
          ...rotationPool.slice(0, Math.max(0, heroIndex + 4 - rotationPool.length)),
        ].slice(0, 4)
      : [];

  const trendingList = events.filter((e) => e.trending);
  const trendingEvents = (trendingList.length > 0 ? trendingList : sortedUpcoming).slice(0, 3);
  const featuredConcerts = events
    .filter((e) => e.category === 'Concerts' || e.featured)
    .slice(0, 3);

  const heroParallaxStyle = reducedMotion
    ? undefined
    : {
        transform: `translate3d(0, ${scrollY * 0.14}px, 0) scale(${1.04 + scrollY * 0.00025})`,
      };

  return (
    <div className="space-y-12 sm:space-y-16 pb-12 overflow-x-hidden">
      {/* FULL-WIDTH PHOTOGRAPHIC HERO */}
      <section className="relative">
        <div className="relative w-full min-h-[540px] sm:min-h-[640px] lg:min-h-[700px] overflow-hidden bg-surface-950 flex items-end">
          {/* Dynamic high-resolution showcase image matching the active featured concert/event */}
          {!heroImgFailed ? (
            <img
              src={heroBgSrc}
              alt={heroEvent ? `${heroEvent.title} live stage` : 'Evently live concert stage'}
              onError={() => setHeroImgFailed(true)}
              loading="eager"
              decoding="async"
              style={heroParallaxStyle}
              className="absolute inset-0 w-full h-full object-cover object-center will-change-transform transition-transform duration-100"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-surface-900 via-purple-950 to-surface-950" />
          )}

          {/* Dark gradient overlay + subtle violet tint for crisp readability */}
          <div className="absolute inset-0 bg-gradient-to-t from-surface-950 via-black/45 to-black/60" />
          <div className="absolute inset-0 bg-gradient-to-r from-surface-950/90 via-brand-purple/20 to-transparent" />

          {/* Bottom-Left Hero Editorial Content */}
          <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-32 sm:pb-40">
            {loading ? (
              <div className="max-w-xl space-y-4 animate-pulse">
                <div className="h-5 w-24 rounded-full bg-white/15" />
                <div className="h-12 w-3/4 rounded-xl bg-white/15" />
                <div className="h-5 w-48 rounded bg-white/15" />
              </div>
            ) : error ? (
              <div className="max-w-lg">
                <ErrorState title="Could not load featured events" message={error} onRetry={loadEvents} />
              </div>
            ) : heroEvent ? (
              <div className="max-w-2xl space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold uppercase tracking-[0.18em] text-brand-fuchsia">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-magenta" />
                  Featured
                </div>

                <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl tracking-tight text-white leading-[1.06] drop-shadow-lg">
                  {heroEvent.title}
                </h1>

                <p className="text-base sm:text-xl text-slate-200 font-medium">
                  {heroEvent.artist} · <span className="text-slate-300">{heroEvent.city}</span>
                </p>

                {/* Play-style round "View event" button + Date/Time beside it */}
                <div className="pt-3 flex flex-wrap items-center gap-4">
                  <Link
                    to={`/events/${heroEvent.id}`}
                    onClick={playClick}
                    className="group inline-flex items-center gap-3.5 focus-visible:ring-2 focus-visible:ring-brand-magenta rounded-full pr-4"
                  >
                    <span className="w-14 h-14 rounded-full bg-white text-surface-950 flex items-center justify-center shadow-glow-magenta transition-transform duration-200 group-hover:scale-105">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                    <span className="text-left">
                      <span className="block text-sm sm:text-base font-bold text-white group-hover:text-brand-fuchsia transition-colors">
                        View event
                      </span>
                      <span className="block text-xs sm:text-sm text-slate-300">
                        {formatShortDate(heroEvent.event_date)} · {formatEventTime(heroEvent.event_date)}
                      </span>
                    </span>
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* OVERLAPPING 4 PORTRAIT POSTER CARDS + HUGE FAINT WATERMARK WORD */}
        <div className="relative z-20 -mt-20 sm:-mt-28 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Huge very faint background word clipped at bottom */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none overflow-hidden h-24 sm:h-36 -mb-16 sm:-mb-24 flex justify-center"
          >
            <span className="font-display font-extrabold text-[8.5rem] sm:text-[14rem] lg:text-[17rem] leading-none tracking-tighter text-white/[0.04]">
              Music
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="aspect-[3/4] rounded-2xl bg-white/10 animate-pulse" />
              ))}
            </div>
          ) : heroCards.length > 0 ? (
            <div className="flex md:grid md:grid-cols-4 gap-4 sm:gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar pb-4 md:pb-0 -mx-4 px-4 md:mx-0 md:px-0">
              {heroCards.map((ev, index) => (
                <Link
                  key={ev.id}
                  to={`/events/${ev.id}`}
                  onClick={playClick}
                  onMouseEnter={playHover}
                  className="group relative w-[72vw] sm:w-[44vw] md:w-auto shrink-0 snap-start aspect-[3/4] rounded-2xl overflow-hidden border border-white/15 bg-surface-900 shadow-glass transition-all duration-300 hover:-translate-y-2 hover:border-brand-violet/50 hover:shadow-glow focus-visible:-translate-y-2"
                >
                  <EventPoster
                    event={ev}
                    eager
                    className="transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/15" />

                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex flex-col justify-end gap-2">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-brand-fuchsia">
                      {formatShortDate(ev.event_date)} · {ev.city}
                    </span>
                    <h2 className="font-display font-bold text-base sm:text-lg text-white leading-snug line-clamp-2">
                      {ev.title}
                    </h2>

                    {/* Consistent "Book Ticket" button: hidden until hover/focus on desktop, always accessible on touch */}
                    <div className="pt-1 card-book-reveal">
                      <span className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-white text-surface-950 font-bold text-xs shadow-lg group-hover:bg-brand-magenta group-hover:text-white transition-colors">
                        <Ticket className="w-3.5 h-3.5" />
                        Book Ticket
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : null}

          {/* Centered "See Full Schedule ->" button below the 4 cards */}
          <div className="mt-8 flex justify-center">
            <Link
              to="/explore"
              onClick={playClick}
              className="inline-flex items-center gap-2 min-h-[46px] px-7 py-2.5 rounded-full border border-white/25 bg-white/[0.04] hover:bg-white/10 hover:border-brand-violet text-sm font-semibold text-white transition-colors"
            >
              See Full Schedule
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* SEARCH BAR + CITY SELECTOR */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <form
          onSubmit={handleHeroSearch}
          className="glass-card bg-black/45 p-3 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search artists, concerts, venues, comedy..."
              aria-label="Search events"
              className="input-field pl-11 bg-surface-950/90"
            />
          </div>

          <div className="relative md:w-52">
            <MapPin className="w-4 h-4 text-brand-magenta absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={selectedCity}
              onChange={(e) => {
                playClick();
                setSelectedCity(e.target.value);
              }}
              aria-label="Select city"
              className="input-field pl-10 appearance-none cursor-pointer bg-surface-950/90"
            >
              {CITIES.map((c) => (
                <option key={c} value={c} className="bg-surface-900 text-white">
                  {c}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className="btn-primary md:w-auto">
            Find Events
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </section>

      {/* CATEGORY TILES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-2xl text-white">Browse by Category</h2>
          <Link
            to="/explore"
            onClick={playClick}
            className="text-sm font-semibold text-brand-violet hover:text-brand-magenta inline-flex items-center gap-1"
          >
            Explore all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat] || CATEGORY_META.Concerts;
            const Icon = meta.icon;
            return (
              <Link
                key={cat}
                to={`/explore?category=${encodeURIComponent(cat)}`}
                onClick={playClick}
                className={`min-h-[104px] p-4 rounded-2xl bg-gradient-to-br ${meta.gradient} bg-black/40 border backdrop-blur-md flex flex-col justify-between transition-transform hover:-translate-y-0.5`}
              >
                <span className="w-10 h-10 rounded-xl bg-black/35 flex items-center justify-center text-white">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="font-display font-bold text-white text-sm sm:text-base mt-3">
                  {cat}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* TRENDING EVENTS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-6 h-6 text-brand-magenta" />
            <h2 className="font-display font-bold text-2xl text-white">Trending Now</h2>
          </div>
          <Link
            to="/explore?sort=popular"
            onClick={playClick}
            className="text-sm font-semibold text-brand-violet hover:text-brand-magenta inline-flex items-center gap-1"
          >
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <EventCardSkeleton key={i} />
            ))}
          </div>
        ) : trendingEvents.length === 0 ? (
          <EmptyState
            title="No trending events right now"
            description="Explore the full calendar for upcoming concerts and comedy."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {trendingEvents.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
        )}
      </section>

      {/* FEATURED CONCERTS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Music className="w-6 h-6 text-brand-violet" />
            <h2 className="font-display font-bold text-2xl text-white">Featured Concerts</h2>
          </div>
          <Link
            to="/explore?category=Concerts"
            onClick={playClick}
            className="text-sm font-semibold text-brand-violet hover:text-brand-magenta inline-flex items-center gap-1"
          >
            All concerts <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => (
              <EventCardSkeleton key={i} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {featuredConcerts.map((ev) => (
              <EventCard key={ev.id} event={ev} />
            ))}
          </div>
        )}
      </section>

      {/* BECOME AN ORGANIZER CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl p-8 sm:p-12 bg-gradient-to-r from-black/75 via-surface-900/90 to-brand-purple/25 border border-white/15">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-brand-fuchsia">
              <Sparkles className="w-3.5 h-3.5" /> Evently Studio
            </span>
            <h2 className="font-display font-extrabold text-2xl sm:text-4xl text-white">
              Host your next concert, comedy night, or workshop
            </h2>
            <p className="text-slate-300 text-sm sm:text-base">
              Publish events in minutes, manage tiered ₹ pricing, verify QR tickets at the door,
              and monitor live sales from your organizer studio.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link to="/organizer" onClick={playClick} className="btn-primary">
                Become an Organizer
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/explore" onClick={playClick} className="btn-secondary">
                Explore Live Events
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
