import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSound } from '../hooks/useSound';
import { JourneyBreadcrumb, ScrollProgressLine } from './JourneyBar';

const ROLES = ['customer', 'organizer', 'admin'];

export default function Navbar() {
  const { user, logout, switchRole, isMockMode } = useAuth();
  const { muted, toggleMute, playClick } = useSound();
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === '/';

  const [switching, setSwitching] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  const handleRoleChange = async (role) => {
    playClick();
    setSwitching(true);
    try {
      await switchRole(role);
      setMobileMenuOpen(false);
      if (role === 'organizer') navigate('/organizer');
      else if (role === 'admin') navigate('/admin');
    } finally {
      setSwitching(false);
    }
  };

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
        className={`transition-all duration-300 ${
          isTransparent
            ? 'bg-gradient-to-b from-black/75 via-black/35 to-transparent border-b border-transparent'
            : 'bg-surface-950/90 backdrop-blur-xl border-b border-white/10 shadow-glass'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Logo */}
          <Link
            to="/"
            onClick={playClick}
            className="flex items-center gap-2.5 shrink-0 group focus-visible:ring-2 focus-visible:ring-brand-magenta rounded-xl"
          >
            <span className="w-9 h-9 rounded-xl bg-brand-gradient flex items-center justify-center shadow-glow-magenta">
              <Sparkles className="w-5 h-5 text-white" />
            </span>
            <span className="font-display font-extrabold text-xl tracking-tight text-white">
              Event<span className="text-brand-magenta">ly</span>
            </span>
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
            {user?.role === 'admin' && (
              <NavLink to="/admin" onClick={playClick} className={navLinkClass}>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Admin
              </NavLink>
            )}
          </nav>

          {/* Right Controls: Mock Role Switcher + Sound Toggle + Profile/Auth + Mobile Menu */}
          <div className="flex items-center gap-2">
            {isMockMode && (
              <div
                className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-white/10 border border-white/15 backdrop-blur-md"
                role="group"
                aria-label="Mock role switcher"
              >
                <span className="text-[11px] uppercase tracking-wider text-slate-300 px-2">
                  Role:
                </span>
                {ROLES.map((r) => {
                  const active = user?.role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      disabled={switching}
                      onClick={() => handleRoleChange(r)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize transition-colors ${
                        active
                          ? 'bg-brand-magenta text-white shadow'
                          : 'text-slate-200 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            )}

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
              {user?.role === 'admin' && (
                <Link
                  to="/admin"
                  onClick={playClick}
                  className="min-h-[44px] px-3 rounded-xl bg-white/5 text-sm font-medium text-white flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> Admin
                </Link>
              )}
            </div>

            {isMockMode && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] uppercase tracking-wider text-slate-400 block">
                  Switch Role
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {ROLES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleRoleChange(r)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold capitalize border ${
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
          </div>
        )}
      </div>

      {/* Clickable session breadcrumb trail */}
      <JourneyBreadcrumb transparent={isTransparent} />
    </header>
  );
}
