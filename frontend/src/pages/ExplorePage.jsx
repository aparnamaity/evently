import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { getEvents } from '../api/events';
import { CATEGORIES, CITIES } from '../mock/data';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { getTotalAvailable } from '../utils/formatters';
import EventCard from '../components/EventCard';
import { EmptyState, ErrorState, EventCardSkeleton } from '../components/States';

const SORT_OPTIONS = [
  { value: 'popular', label: 'Popularity (Trending)' },
  { value: 'date_asc', label: 'Date: Soonest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
];

export default function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { recordStep } = useJourney();
  const { playClick, playError } = useSound();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [city, setCity] = useState(searchParams.get('city') || 'All Cities');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [dateFrom, setDateFrom] = useState(searchParams.get('date_from') || '');
  const [dateTo, setDateTo] = useState(searchParams.get('date_to') || '');
  const [sortBy, setSortBy] = useState(searchParams.get('sort') || 'popular');
  const [hideSoldOut, setHideSoldOut] = useState(false);

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    recordStep('/explore', 'Explore');
  }, [recordStep]);

  // Sync state when URL search params change externally (e.g. clicking Footer city/category links)
  useEffect(() => {
    const paramQ = searchParams.get('q') || '';
    const paramCity = searchParams.get('city') || 'All Cities';
    const paramCat = searchParams.get('category') || 'All';
    const paramFrom = searchParams.get('date_from') || '';
    const paramTo = searchParams.get('date_to') || '';
    const paramSort = searchParams.get('sort') || 'popular';
    setQ((prev) => (prev !== paramQ ? paramQ : prev));
    setCity((prev) => (prev !== paramCity ? paramCity : prev));
    setCategory((prev) => (prev !== paramCat ? paramCat : prev));
    setDateFrom((prev) => (prev !== paramFrom ? paramFrom : prev));
    setDateTo((prev) => (prev !== paramTo ? paramTo : prev));
    setSortBy((prev) => (prev !== paramSort ? paramSort : prev));
  }, [searchParams]);

  const fetchFiltered = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getEvents({
        q,
        city,
        category,
        date_from: dateFrom,
        date_to: dateTo,
      });
      setEvents(data || []);
    } catch (err) {
      setError(err.message || 'Failed to load events.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [q, city, category, dateFrom, dateTo, playError]);

  useEffect(() => {
    fetchFiltered();
  }, [fetchFiltered]);

  // Keep URL search params synced so filters are shareable
  useEffect(() => {
    const next = new URLSearchParams();
    if (q) next.set('q', q);
    if (city && city !== 'All Cities') next.set('city', city);
    if (category && category !== 'All') next.set('category', category);
    if (dateFrom) next.set('date_from', dateFrom);
    if (dateTo) next.set('date_to', dateTo);
    if (sortBy && sortBy !== 'popular') next.set('sort', sortBy);
    setSearchParams(next, { replace: true });
  }, [q, city, category, dateFrom, dateTo, sortBy, setSearchParams]);

  const sortedEvents = useMemo(() => {
    let list = [...events];
    if (hideSoldOut) {
      list = list.filter((ev) => getTotalAvailable(ev.ticket_types) > 0);
    }

    const minPrice = (ev) =>
      ev.ticket_types?.length ? Math.min(...ev.ticket_types.map((t) => t.price)) : 0;

    list.sort((a, b) => {
      if (sortBy === 'price_asc') return minPrice(a) - minPrice(b);
      if (sortBy === 'price_desc') return minPrice(b) - minPrice(a);
      if (sortBy === 'date_asc') return new Date(a.event_date) - new Date(b.event_date);
      // Popular: trending first, then earliest date
      return Number(Boolean(b.trending)) - Number(Boolean(a.trending));
    });

    return list;
  }, [events, hideSoldOut, sortBy]);

  const resetFilters = () => {
    playClick();
    setQ('');
    setCity('All Cities');
    setCategory('All');
    setDateFrom('');
    setDateTo('');
    setSortBy('popular');
    setHideSoldOut(false);
  };

  const FilterControls = () => (
    <div className="space-y-5">
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2">
          Event Type
        </label>
        <div className="flex flex-wrap gap-2">
          {['All', ...CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                playClick();
                setCategory(cat);
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                category === cat
                  ? 'bg-brand-magenta text-white border-transparent shadow'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label
          htmlFor="filter-city"
          className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2"
        >
          City
        </label>
        <div className="relative">
          <MapPin className="w-4 h-4 text-brand-magenta absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            id="filter-city"
            value={city}
            onChange={(e) => {
              playClick();
              setCity(e.target.value);
            }}
            className="input-field pl-9"
          >
            {CITIES.map((c) => (
              <option key={c} value={c} className="bg-surface-900">
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <div>
          <label
            htmlFor="filter-date-from"
            className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-1.5"
          >
            From Date
          </label>
          <input
            id="filter-date-from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="input-field text-sm"
          />
        </div>
        <div>
          <label
            htmlFor="filter-date-to"
            className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-1.5"
          >
            To Date
          </label>
          <input
            id="filter-date-to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="input-field text-sm"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="filter-sort"
          className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2"
        >
          Sort By
        </label>
        <select
          id="filter-sort"
          value={sortBy}
          onChange={(e) => {
            playClick();
            setSortBy(e.target.value);
          }}
          className="input-field text-sm"
        >
          {SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value} className="bg-surface-900">
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10 cursor-pointer min-h-[44px]">
        <span className="text-sm text-slate-200">Hide sold-out events</span>
        <input
          type="checkbox"
          checked={hideSoldOut}
          onChange={(e) => {
            playClick();
            setHideSoldOut(e.target.checked);
          }}
          className="w-5 h-5 accent-pink-500 rounded"
        />
      </label>

      <button type="button" onClick={resetFilters} className="btn-secondary w-full text-sm">
        Reset all filters
      </button>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header + Top Filter Bar */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-magenta">
              <Sparkles className="w-3.5 h-3.5" /> Discover India Live
            </span>
            <h1 className="font-display font-extrabold text-3xl text-white mt-1">
              Explore Events
            </h1>
          </div>
          <p className="text-sm text-slate-400">
            Showing <strong className="text-white">{sortedEvents.length}</strong> events
          </p>
        </div>

        {/* Search + Quick Filter Bar */}
        <div className="glass-card p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search event, artist, city or venue..."
              aria-label="Search events"
              className="input-field pl-10"
            />
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile Filter Drawer Trigger */}
            <button
              type="button"
              onClick={() => {
                playClick();
                setMobileDrawerOpen(true);
              }}
              className="lg:hidden btn-secondary flex-1 sm:flex-initial"
            >
              <SlidersHorizontal className="w-4 h-4 text-brand-magenta" />
              Filters
            </button>

            <div className="hidden sm:block">
              <select
                value={sortBy}
                onChange={(e) => {
                  playClick();
                  setSortBy(e.target.value);
                }}
                aria-label="Sort events"
                className="input-field text-sm"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-surface-900">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content: Desktop Sidebar + Results Grid */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-72 shrink-0 glass-card p-5 sticky top-24">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-brand-magenta" />
              Filters
            </h2>
            <Calendar className="w-4 h-4 text-slate-400" />
          </div>
          <FilterControls />
        </aside>

        {/* Results */}
        <main className="flex-1 w-full">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <EventCardSkeleton key={i} />
              ))}
            </div>
          ) : error ? (
            <ErrorState message={error} onRetry={fetchFiltered} />
          ) : sortedEvents.length === 0 ? (
            <EmptyState
              title="No matching events"
              description="Try clearing your date or city filter to see all upcoming shows across India."
              actionLabel="Reset filters"
              onAction={resetFilters}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {sortedEvents.map((ev) => (
                <EventCard key={ev.id} event={ev} />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom-Sheet Filter Drawer */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Filter events"
        >
          <div className="w-full max-h-[85vh] overflow-y-auto rounded-t-3xl bg-surface-900 border-t border-white/15 p-5 space-y-5 animate-fade-up">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-white">Filter Events</h2>
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setMobileDrawerOpen(false);
                }}
                aria-label="Close filters"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <FilterControls />
            <button
              type="button"
              onClick={() => {
                playClick();
                setMobileDrawerOpen(false);
              }}
              className="btn-primary w-full"
            >
              Show {sortedEvents.length} events
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
