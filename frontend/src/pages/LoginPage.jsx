import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import { EventlyMark } from '../components/EventlyLogo';
import PasswordInput from '../components/PasswordInput';

const DEMO_ROLES = [
  { role: 'customer', label: 'Customer' },
  { role: 'organizer', label: 'Organizer' },
  { role: 'admin', label: 'Admin' },
];

export default function LoginPage() {
  const { login, demoLogin, isMockMode } = useAuth();
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    recordStep('/login', 'Login');
  }, [recordStep]);

  const destination = location.state?.from || '/';
  const reason = location.state?.reason || '';
  const showDemoButtons =
    import.meta.env.DEV ||
    isMockMode ||
    import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

  const redirectAfterAuth = (user) => {
    if (location.state?.from) {
      navigate(destination, { replace: true });
    } else if (user?.role === 'organizer') {
      navigate('/organizer', { replace: true });
    } else if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
    } else {
      navigate(destination, { replace: true });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const user = await login({ email, password });
      playSuccess();
      redirectAfterAuth(user);
    } catch (err) {
      playError();
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (role) => {
    playClick();
    setSubmitting(true);
    setError('');
    try {
      const user = await demoLogin(role);
      playSuccess();
      redirectAfterAuth(user);
    } catch (err) {
      playError();
      setError(err.message || `Demo ${role} login failed.`);
    } finally {
      setSubmitting(false);
    }
  };

  const isMissingAccountError =
    error.toLowerCase().includes('no account') || error.toLowerCase().includes('sign up');

  return (
    <div className="max-w-md mx-auto px-4 py-12 pb-20">
      <div className="glass-card p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <EventlyMark className="w-12 h-12 shadow-glow-magenta rounded-2xl" />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-white">Welcome back</h1>
          <p className="text-sm text-slate-400">Sign in to access your QR tickets &amp; studio</p>
        </div>

        {reason && (
          <div className="p-3 rounded-xl bg-brand-violet/20 border border-brand-violet/40 text-xs text-slate-100">
            {reason}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 space-y-1.5"
          >
            <p>{error}</p>
            {isMissingAccountError && (
              <Link
                to="/signup"
                onClick={playClick}
                className="inline-block text-brand-fuchsia font-semibold hover:underline"
              >
                Create a new account &rarr;
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Password
            </label>
            <PasswordInput
              id="login-password"
              name="password"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            <LogIn className="w-4 h-4" />
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        {showDemoButtons && (
          <div className="pt-4 border-t border-white/10 space-y-2.5">
            <p className="text-xs text-center text-slate-400">
              Development Demo Access — Instant sign-in as:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ROLES.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickDemo(item.role)}
                  className="min-h-[40px] rounded-xl bg-white/5 hover:bg-brand-violet/25 border border-white/10 text-xs font-semibold text-white transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="text-center text-xs text-slate-400 space-y-1.5">
          <p>
            New to Evently?{' '}
            <Link to="/signup" onClick={playClick} className="text-brand-fuchsia font-semibold hover:underline">
              Create an account
            </Link>
          </p>
          <p>
            Platform administrator?{' '}
            <Link to="/admin/login" onClick={playClick} className="text-emerald-300 font-semibold hover:underline">
              Admin Portal Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
