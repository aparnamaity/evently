import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useJourney } from '../context/JourneyContext';
import { useSound } from '../hooks/useSound';
import PasswordInput from '../components/PasswordInput';

export default function SignupPage() {
  const { signup } = useAuth();
  const { recordStep } = useJourney();
  const { playClick, playSuccess, playError } = useSound();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    recordStep('/signup', 'Sign Up');
  }, [recordStep]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await signup({ name, email, password, role });
      playSuccess();
      navigate(role === 'organizer' ? '/organizer' : '/');
    } catch (err) {
      playError();
      setError(err.message || 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 pb-20">
      <div className="glass-card p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-1">
          <h1 className="font-display font-extrabold text-2xl text-white">Create Account</h1>
          <p className="text-sm text-slate-400">Join Evently to book or host live events</p>
        </div>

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
            <label htmlFor="signup-name" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Full Name
            </label>
            <input
              id="signup-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Mehta"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aarav@example.in"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="text-xs font-semibold text-slate-300 block mb-1.5">
              Password
            </label>
            <PasswordInput
              id="signup-password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </div>

          <div>
            <span className="text-xs font-semibold text-slate-300 block mb-1.5">Account Type</span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'customer', label: 'Event Goer' },
                { id: 'organizer', label: 'Organizer' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    playClick();
                    setRole(opt.id);
                  }}
                  className={`min-h-[44px] rounded-xl text-xs font-semibold border transition-colors ${
                    role === opt.id
                      ? 'bg-brand-magenta text-white border-transparent'
                      : 'bg-white/5 text-slate-300 border-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            <UserPlus className="w-4 h-4" />
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link to="/login" onClick={playClick} className="text-brand-fuchsia font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
