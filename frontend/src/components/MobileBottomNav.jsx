import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Compass,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  ShieldCheck,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../hooks/useSound';

/**
 * MobileBottomNav
 * ---------------
 * Sticky bottom navigation bar on mobile (< md) with 44px+ touch targets:
 * Home, Explore, Tickets, Profile (opens role switcher & dashboard links sheet).
 */
export default function MobileBottomNav() {
  const { user, logout, switchRole, isMockMode } = useAuth();
  const { playClick } = useSound();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);

  const tabClass = ({ isActive }) =>
    `flex-1 min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
      isActive ? 'text-brand-magenta' : 'text-slate-400 hover:text-slate-100'
    }`;

  const handleRoleSwitch = async (role) => {
    playClick();
    await switchRole(role);
    setProfileOpen(false);
    if (role === 'organizer') navigate('/organizer');
    else if (role === 'admin') navigate('/admin');
  };

  return (
    <>
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-surface-950/95 backdrop-blur-xl pb-safe"
      >
        <div className="flex items-center justify-around px-2 py-1">
          <NavLink to="/" end onClick={playClick} className={tabClass}>
            <Home className="w-5 h-5" />
            <span>Home</span>
          </NavLink>
          <NavLink to="/explore" onClick={playClick} className={tabClass}>
            <Compass className="w-5 h-5" />
            <span>Explore</span>
          </NavLink>
          <NavLink to="/tickets" onClick={playClick} className={tabClass}>
            <Ticket className="w-5 h-5" />
            <span>Tickets</span>
          </NavLink>
          <button
            type="button"
            onClick={() => {
              playClick();
              setProfileOpen(true);
            }}
            className="flex-1 min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-400 hover:text-slate-100"
          >
            <User className="w-5 h-5" />
            <span>Profile</span>
          </button>
        </div>
      </nav>

      {/* Mobile Profile & Role-Switcher Bottom Sheet */}
      {profileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end"
          role="dialog"
          aria-modal="true"
          aria-label="Profile and role settings"
        >
          <div className="w-full rounded-t-3xl bg-surface-900 border-t border-white/15 p-5 space-y-5 animate-fade-up">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-white">
                  {user ? user.name : 'Welcome to Evently'}
                </h2>
                <p className="text-xs text-slate-400">
                  {user ? `${user.email} · ${user.role}` : 'Sign in to manage bookings'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClick();
                  setProfileOpen(false);
                }}
                aria-label="Close profile drawer"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isMockMode && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Switch Mock Role
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {['customer', 'organizer', 'admin'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleRoleSwitch(r)}
                      className={`min-h-[44px] rounded-xl text-xs font-semibold capitalize border transition-colors ${
                        user?.role === r
                          ? 'bg-brand-magenta text-white border-transparent'
                          : 'bg-white/5 text-slate-200 border-white/10'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              {user?.role === 'organizer' && (
                <Link
                  to="/organizer"
                  onClick={() => {
                    playClick();
                    setProfileOpen(false);
                  }}
                  className="btn-secondary w-full justify-start"
                >
                  <LayoutDashboard className="w-4 h-4 text-brand-magenta" />
                  Organizer Dashboard
                </Link>
              )}
              {user?.role === 'admin' && (
                <Link
                  to="/admin"
                  onClick={() => {
                    playClick();
                    setProfileOpen(false);
                  }}
                  className="btn-secondary w-full justify-start"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Admin Panel
                </Link>
              )}

              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    logout();
                    setProfileOpen(false);
                    navigate('/login');
                  }}
                  className="btn-secondary w-full text-rose-300 border-rose-500/30"
                >
                  <LogOut className="w-4 h-4" />
                  Log out
                </button>
              ) : (
                <Link
                  to="/login"
                  onClick={() => {
                    playClick();
                    setProfileOpen(false);
                  }}
                  className="btn-primary w-full"
                >
                  <LogIn className="w-4 h-4" />
                  Sign in / Sign up
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
