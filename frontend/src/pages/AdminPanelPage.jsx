import { useCallback, useEffect, useState } from 'react';
import {
  Armchair,
  Calendar,
  Check,
  IndianRupee,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { getAdminOverview, moderateEvent, updateUserRole } from '../api/organizer';
import { useAuth } from '../context/AuthContext';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { formatEventDate, formatINR, getPriceRange } from '../utils/formatters';
import EventPoster from '../components/EventPoster';
import { EmptyState, ErrorState } from '../components/States';

export default function AdminPanelPage() {
  const { user: currentUser } = useAuth();
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();

  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [roleBusyId, setRoleBusyId] = useState(null);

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

  const handleRoleChange = async (userId, nextRole) => {
    playClick();
    setRoleBusyId(userId);
    try {
      await updateUserRole(userId, nextRole);
      playSuccess();
      await loadOverview();
    } catch (err) {
      playError();
      setError(err.message || 'Could not update role.');
    } finally {
      setRoleBusyId(null);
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

  const {
    stats,
    city_breakdown = [],
    pending_events = [],
    all_events = [],
    seat_stats = {},
    recent_bookings = [],
    users = [],
  } = overview;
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
          { label: 'Total Users', value: (stats.total_users || 0).toLocaleString('en-IN'), icon: Users },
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

      {/* Live Venue Seat Inventory Summary */}
      {seat_stats && seat_stats.total > 0 && (
        <section className="glass-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Armchair className="w-5 h-5 text-brand-magenta" />
            <div>
              <h2 className="font-display font-bold text-base text-white">
                Platform Venue Seat Inventory
              </h2>
              <p className="text-xs text-slate-400">
                Live breakdown across all {stats.total_events} event venue layouts
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
              {seat_stats.available} Available
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-400/30">
              {seat_stats.held} Held
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-300 border border-rose-400/30">
              {seat_stats.booked} Booked
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-slate-600/25 text-slate-300 border border-slate-500/30">
              {seat_stats.blocked} Blocked
            </span>
          </div>
        </section>
      )}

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
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 aspect-[3/4] rounded-xl overflow-hidden border border-white/15 shrink-0 bg-surface-900">
                    <EventPoster event={ev} size="sm" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300">
                        Pending
                      </span>
                      <span className="text-xs text-slate-400">{ev.category}</span>
                    </div>
                    <h3 className="font-display font-bold text-lg text-white truncate">
                      {ev.title}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {ev.artist} · <MapPin className="w-3 h-3 inline text-brand-magenta" />{' '}
                      {ev.venue}, {ev.city} · {formatEventDate(ev.event_date)} ·{' '}
                      {getPriceRange(ev.ticket_types)}
                    </p>
                  </div>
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

      {/* City Distribution + All Platform Events */}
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
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 aspect-[3/4] rounded-lg overflow-hidden border border-white/10 shrink-0 bg-surface-900">
                    <EventPoster event={ev} size="sm" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{ev.title}</div>
                    <div className="text-xs text-slate-400">
                      {ev.city} · {ev.category}
                    </div>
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

      {/* Recent Bookings + User Role Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 glass-card p-6 space-y-4">
          <h2 className="font-display font-bold text-xl text-white">Recent Bookings &amp; Seats</h2>
          {recent_bookings.length === 0 ? (
            <p className="text-sm text-slate-400">No bookings recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase text-slate-400">
                    <th className="py-2.5 pr-3">Booking</th>
                    <th className="py-2.5 pr-3">Event</th>
                    <th className="py-2.5 pr-3">Seats</th>
                    <th className="py-2.5 pr-3">Amount</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {recent_bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-white">#{b.id}</div>
                        <div className="text-xs text-slate-400">{b.attendee_name}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-200 max-w-[170px] truncate">
                        {b.event_title}
                      </td>
                      <td className="py-2.5 pr-3 text-brand-fuchsia font-mono text-xs">
                        {b.seats?.length ? b.seats.join(', ') : `${b.ticket_count}x GA`}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-white">
                        {formatINR(b.total_amount)}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold capitalize ${
                            b.status === 'confirmed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 glass-card p-6 space-y-4">
          <h2 className="font-display font-bold text-xl text-white">User Role Management</h2>
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {users.map((u) => {
              const isSelf = currentUser && currentUser.id === u.id;
              return (
                <div
                  key={u.id}
                  className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-white truncate">{u.name}</div>
                    <div className="text-xs text-slate-400 truncate">{u.email}</div>
                  </div>
                  <select
                    value={u.role}
                    disabled={isSelf || roleBusyId === u.id}
                    onChange={(e) => handleRoleChange(u.id, e.target.value)}
                    aria-label={`Role for ${u.email}`}
                    className="input-field !w-auto !min-h-[36px] !py-1 text-xs capitalize"
                  >
                    <option value="customer" className="bg-surface-900">
                      customer
                    </option>
                    <option value="organizer" className="bg-surface-900">
                      organizer
                    </option>
                    <option value="admin" className="bg-surface-900">
                      admin
                    </option>
                  </select>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
