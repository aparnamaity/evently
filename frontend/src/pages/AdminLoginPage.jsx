import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { EventlyMark } from '../components/EventlyLogo';
import PasswordInput from '../components/PasswordInput';

export default function AdminLoginPage() {
  const { adminLogin, demoLogin, isMockMode, user } = useAuth();
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const showDemoAdminButton =
    import.meta.env.DEV ||
    isMockMode ||
    import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

  useEffect(() => {
    recordStep('/admin/login', 'Admin Portal');
  }, [recordStep]);

  useEffect(() => {
    if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await adminLogin({ email, password });
      playSuccess();
      navigate('/admin', { replace: true });
    } catch (err) {
      playError();
      setError(err.message || 'Administrator sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoAdminLogin = async () => {
    playClick();
    setSubmitting(true);
    setError('');
    try {
      await demoLogin('admin');
      playSuccess();
      navigate('/admin', { replace: true });
    } catch (err) {
      playError();
      setError(err.message || 'Demo administrator sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 pb-20">
      <div className="glass-card p-6 sm:p-8 space-y-6 border-emerald-400/20">
        <div className="text-center space-y-2.5">
          <div className="flex justify-center">
            <EventlyMark className="w-12 h-12 shadow-glow-magenta rounded-2xl" />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" /> Administrator Portal
          </span>
          <h1 className="font-display font-extrabold text-2xl text-white">
            Admin Sign In
          </h1>
          <p className="text-xs sm:text-sm text-slate-400">
            Restricted to authorized Evently administrators for event moderation and platform governance.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Administrator Email
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="admin@yourdomain.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Password
            </label>
            <PasswordInput
              id="admin-password"
              name="password"
              required
              autoComplete="current-password"
              placeholder="Enter administrator password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            <Lock className="w-4 h-4" />
            {submitting ? 'Verifying credentials...' : 'Sign in to Admin Dashboard'}
          </button>
        </form>

        {showDemoAdminButton && (
          <div className="pt-3 border-t border-white/10 space-y-2">
            <p className="text-[11px] text-center text-slate-400">
              Demonstration Access — instant sign-in with seeded Admin role:
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={handleDemoAdminLogin}
              className="btn-secondary w-full !min-h-[42px] text-xs font-semibold border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/15"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              Demo Admin Sign-In
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-white/10 text-center space-y-1.5 text-xs text-slate-400">
          <p>Admin accounts are provisioned securely by platform operators and cannot be self-registered.</p>
          <p>
            Customer or Organizer?{' '}
            <Link to="/login" onClick={playClick} className="text-brand-fuchsia font-semibold hover:underline">
              Standard Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
