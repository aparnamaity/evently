import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Ticket,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { subscribeServerWake } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../hooks/useSound';
import EventlyLogo from './EventlyLogo';
import { JourneyBreadcrumb, ScrollProgressLine } from './JourneyBar';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { muted, toggleMute, playClick } = useSound();
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === '/';

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [wakingServer, setWakingServer] = useState(false);

  useEffect(() => subscribeServerWake(setWakingServer), []);

  // Track scroll position so the Home navbar starts transparent over the hero and turns solid on scroll
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const isTransparent = isHome && !scrolled && !mobileMenuOpen;

  const navLinkClass = ({ isActive }) =>
    `min-h-[40px] px-3 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-1.5 transition-colors ${
      isActive
        ? 'bg-white/15 text-white border border-white/25 backdrop-blur-sm'
        : isTransparent
        ? 'text-white/85 hover:text-white hover:bg-white/10'
        : 'text-slate-300 hover:text-white hover:bg-white/10'
    }`;

  return (
    <header className={isHome ? 'fixed top-0 left-0 right-0 z-40' : 'sticky top-0 z-40'}>
      <ScrollProgressLine />

      <div
        className={`relative transition-all duration-300 ${
          isTransparent
            ? 'bg-gradient-to-b from-[#0B132B]/80 via-black/35 to-transparent border-b border-transparent'
            : 'bg-gradient-to-r from-[#090514]/95 via-[#101B3D]/90 to-[#100a24]/95 backdrop-blur-xl border-b border-white/10 shadow-glass'
        }`}
      >
        <div
          aria-label="Demo disclaimer"
          className="pointer-events-none select-none absolute top-0.5 left-1/2 -translate-x-1/2 text-[10px] tracking-wide text-white/40 whitespace-nowrap"
        >
          Demo version. Sample data, no real payments.
        </div>

        {wakingServer && (
          <div
            role="status"
            className="pointer-events-none absolute top-14 right-4 z-50 px-3 py-1 rounded-full bg-surface-900/90 border border-amber-400/30 text-[11px] text-amber-200 inline-flex items-center gap-1.5 shadow-lg backdrop-blur-md"
          >
            <Loader2 className="w-3 h-3 animate-spin" />
            Waking up the server, please wait...
          </div>
        )}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Logo */}
          <Link
            to="/"
            onClick={playClick}
            className="flex items-center shrink-0 group focus-visible:ring-2 focus-visible:ring-brand-magenta rounded-xl"
          >
            <EventlyLogo size="md" />
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
            <NavLink to="/" end onClick={playClick} className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/explore" onClick={playClick} className={navLinkClass}>
              Explore
            </NavLink>
            <NavLink to="/tickets" onClick={playClick} className={navLinkClass}>
              <Ticket className="w-4 h-4" />
              My Tickets
            </NavLink>
            {user?.role === 'organizer' && (
              <NavLink to="/organizer" onClick={playClick} className={navLinkClass}>
                <LayoutDashboard className="w-4 h-4 text-brand-magenta" />
                Organizer
              </NavLink>
            )}
          </nav>

          {/* Right Controls: Sound Toggle + Profile/Auth + Mobile Menu */}
          <div className="flex items-center gap-2">

            {/* Sound Mute / Unmute */}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute UI sounds' : 'Mute UI sounds'}
              title={muted ? 'Unmute UI sounds' : 'Mute UI sounds'}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 border border-white/15 hover:bg-white/20 backdrop-blur-md flex items-center justify-center text-slate-100 transition-colors"
            >
              {muted ? (
                <VolumeX className="w-5 h-5 text-slate-300" />
              ) : (
                <Volume2 className="w-5 h-5 text-brand-violet" />
              )}
            </button>

            {/* User / Auth CTA */}
            {user ? (
              <div className="hidden sm:flex items-center gap-2">
                <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 backdrop-blur-md flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <div className="leading-tight">
                    <div className="text-xs font-semibold text-white max-w-[110px] truncate">
                      {user.name}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-brand-fuchsia">
                      {user.role}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    logout();
                    navigate('/login');
                  }}
                  aria-label="Log out"
                  title="Log out"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 border border-white/15 hover:bg-rose-500/20 hover:border-rose-400/40 backdrop-blur-md flex items-center justify-center text-slate-100 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={playClick}
                className="hidden sm:inline-flex btn-primary !min-h-[40px] !px-4 text-sm"
              >
                <LogIn className="w-4 h-4" />
                Sign in
              </Link>
            )}

            {/* Mobile Hamburger Menu Button */}
            <button
              type="button"
              onClick={() => {
                playClick();
                setMobileMenuOpen((prev) => !prev);
              }}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden min-h-[44px] min-w-[44px] rounded-xl bg-white/10 border border-white/15 backdrop-blur-md flex items-center justify-center text-white"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Collapsible Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-surface-950/95 backdrop-blur-xl px-4 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/"
                onClick={playClick}
                className="min-h-[44px] px-3 rounded-xl bg-white/5 text-sm font-medium text-white flex items-center"
              >
                Home
              </Link>
              <Link
                to="/explore"
                onClick={playClick}
                className="min-h-[44px] px-3 rounded-xl bg-white/5 text-sm font-medium text-white flex items-center"
              >
                Explore
              </Link>
              <Link
                to="/tickets"
                onClick={playClick}
                className="min-h-[44px] px-3 rounded-xl bg-white/5 text-sm font-medium text-white flex items-center gap-1.5"
              >
                <Ticket className="w-4 h-4 text-brand-violet" /> My Tickets
              </Link>
              {user?.role === 'organizer' && (
                <Link
                  to="/organizer"
                  onClick={playClick}
                  className="min-h-[44px] px-3 rounded-xl bg-white/5 text-sm font-medium text-white flex items-center gap-1.5"
                >
                  <LayoutDashboard className="w-4 h-4 text-brand-magenta" /> Organizer
                </Link>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Clickable session breadcrumb trail */}
      <JourneyBreadcrumb transparent={isTransparent} />
    </header>
  );
}
