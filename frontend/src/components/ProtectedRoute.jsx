import { Link, Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/**
 * ProtectedRoute
 * --------------
 * Guards routes by authentication and optional role whitelist (`allowedRoles`).
 * If logged in with a different role, shows a helpful role-mismatch notice
 * (and in mock mode lets the user switch roles immediately).
 */
export default function ProtectedRoute({ children, allowedRoles, redirectTo = '/login' }) {
  const { user, loading, switchRole, isMockMode } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="glass-card p-8 animate-pulse space-y-4">
          <div className="h-6 w-48 bg-white/10 rounded" />
          <div className="h-4 w-72 bg-white/10 rounded" />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={redirectTo} state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const targetRole = allowedRoles[0];
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="glass-card p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="font-display font-bold text-2xl text-white">
            Restricted to {allowedRoles.join(' / ')}
          </h1>
          <p className="text-sm text-slate-300">
            You are currently signed in as <strong className="text-white">{user.role}</strong>.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {isMockMode && (
              <button
                type="button"
                onClick={() => switchRole(targetRole)}
                className="btn-primary capitalize"
              >
                Switch to {targetRole}
              </button>
            )}
            {targetRole === 'admin' && (
              <Link to="/admin/login" className="btn-primary">
                Go to Admin Sign In
              </Link>
            )}
            <Link to="/" className="btn-secondary">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
