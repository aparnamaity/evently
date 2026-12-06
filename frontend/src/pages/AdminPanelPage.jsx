import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  IndianRupee,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { getAdminOverview, moderateEvent } from '../api/organizer';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatEventDate, formatINR, getPriceRange } from '../utils/formatters';
import { EmptyState, ErrorState } from '../components/States';

export default function AdminPanelPage() {
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    recordStep('/admin', 'Admin Panel');
  }, [recordStep]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getAdminOverview();
      setOverview(data);
    } catch (err) {
      setError(err.message || 'Unable to load admin overview.');
      playError();
    } finally {
      setLoading(false);
    }
  }, [playError]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleModerate = async (eventId, status) => {
    playClick();
    setBusyId(eventId);
    try {
      await moderateEvent(eventId, status);
      if (status === 'approved') playSuccess();
      await loadOverview();
    } catch (err) {
      playError();
      setError(err.message || 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8 animate-pulse space-y-6">
        <div className="h-10 w-56 bg-white/10 rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 glass-card bg-white/10" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <ErrorState message={error} onRetry={loadOverview} />
      </div>
    );
  }

  const { stats, city_breakdown, pending_events, all_events } = overview;
  const maxCityCount = Math.max(1, ...city_breakdown.map((c) => c.count));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-20 space-y-8">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <ShieldCheck className="w-4 h-4" /> Platform Governance
        </span>
        <h1 className="font-display font-extrabold text-3xl text-white mt-1">Admin Panel</h1>
      </div>

      {/* Platform Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Platform GMV', value: formatINR(stats.platform_gmv), icon: IndianRupee },
          { label: 'Total Users', value: stats.total_users.toLocaleString('en-IN'), icon: Users },
          { label: 'Approved Events', value: stats.approved_count, icon: Sparkles },
          { label: 'Pending Review', value: stats.pending_count, icon: Calendar },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="glass-card p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{item.label}</span>
                <Icon className="w-4 h-4 text-brand-magenta" />
              </div>
              <div className="font-display font-extrabold text-2xl sm:text-3xl text-white">
                {item.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Pending Events Moderation Queue */}
      <section className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl text-white">
            Pending Event Approvals ({pending_events.length})
          </h2>
        </div>

        {pending_events.length === 0 ? (
          <EmptyState
            title="Queue is clear"
            description="All submitted events have been reviewed."
          />
        ) : (
          <div className="space-y-3">
            {pending_events.map((ev) => (
              <div
                key={ev.id}
                className="p-4 rounded-2xl bg-white/[0.04] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300">
                      Pending
                    </span>
                    <span className="text-xs text-slate-400">{ev.category}</span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-white">{ev.title}</h3>
                  <p className="text-xs text-slate-300">
                    {ev.artist} · <MapPin className="w-3 h-3 inline text-brand-magenta" />{' '}
                    {ev.venue}, {ev.city} · {formatEventDate(ev.event_date)} ·{' '}
                    {getPriceRange(ev.ticket_types)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === ev.id}
                    onClick={() => handleModerate(ev.id, 'approved')}
                    className="btn-primary !min-h-[42px] !px-4 text-xs"
                  >
                    <Check className="w-4 h-4" />
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busyId === ev.id}
                    onClick={() => handleModerate(ev.id, 'rejected')}
                    className="btn-secondary !min-h-[42px] !px-4 text-xs text-rose-300 border-rose-500/30 hover:bg-rose-500/20"
                  >
                    <X className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* City Distribution (CSS bars) + Full Events Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 glass-card p-6 space-y-4">
          <h2 className="font-display font-bold text-xl text-white">Events by City</h2>
          <div className="space-y-3.5">
            {city_breakdown.map((c) => {
              const pct = Math.round((c.count / maxCityCount) * 100);
              return (
                <div key={c.city} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-200 font-medium">{c.city}</span>
                    <span className="text-white font-bold">{c.count}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-gradient"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-7 glass-card p-6 space-y-4">
          <h2 className="font-display font-bold text-xl text-white">All Platform Events</h2>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {all_events.map((ev) => (
              <div
                key={ev.id}
                className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{ev.title}</div>
                  <div className="text-xs text-slate-400">
                    {ev.city} · {ev.category}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize shrink-0 ${
                    ev.status === 'approved'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : ev.status === 'rejected'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {ev.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
