import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';

const DEMO_ACCOUNTS = [
  { role: 'customer', label: 'Customer', email: 'ananya@evently.in', pass: 'demo1234' },
  { role: 'organizer', label: 'Organizer', email: 'org@demo.com', pass: 'organizer123' },
  { role: 'admin', label: 'Admin', email: 'admin@demo.com', pass: 'admin1234' },
];

export default function LoginPage() {
  const { login, switchRole, isMockMode } = useAuth();
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('ananya@evently.in');
  const [password, setPassword] = useState('demo1234');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    recordStep('/login', 'Login');
  }, [recordStep]);

  const destination = location.state?.from || '/';
  const reason = location.state?.reason || '';

  const performLogin = async (targetEmail, targetPassword) => {
    setSubmitting(true);
    setError('');
    try {
      const user = await login({ email: targetEmail, password: targetPassword });
      playSuccess();
      if (location.state?.from) {
        navigate(destination, { replace: true });
      } else if (user?.role === 'organizer') {
        navigate('/organizer', { replace: true });
      } else if (user?.role === 'admin') {
        navigate('/admin', { replace: true });
      } else {
        navigate(destination, { replace: true });
      }
    } catch (err) {
      playError();
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  const handleQuickDemo = async (acc) => {
    playClick();
    setEmail(acc.email);
    setPassword(acc.pass);
    if (isMockMode) {
      await switchRole(acc.role);
      if (acc.role === 'organizer') navigate('/organizer');
      else if (acc.role === 'admin') navigate('/admin');
      else navigate(destination);
      return;
    }
    await performLogin(acc.email, acc.pass);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 pb-20">
      <div className="glass-card p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-brand-gradient flex items-center justify-center shadow-glow-magenta">
            <Sparkles className="w-6 h-6 text-white" />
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
            className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field"
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            <LogIn className="w-4 h-4" />
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="pt-4 border-t border-white/10 space-y-2.5">
          <p className="text-xs text-center text-slate-400">
            Demo Accounts — Instant sign-in as:
          </p>
          <div className="grid grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.role}
                type="button"
                disabled={submitting}
                onClick={() => handleQuickDemo(acc)}
                className="min-h-[40px] rounded-xl bg-white/5 hover:bg-brand-violet/25 border border-white/10 text-xs font-semibold text-white transition-colors"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-center text-xs text-slate-400">
          New to Evently?{' '}
          <Link to="/signup" onClick={playClick} className="text-brand-fuchsia font-semibold hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
