import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authApi from '../api/auth';
import { USE_MOCK } from '../api/client';
import { getToken } from '../utils/tokenStorage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const token = getToken();
        if (token) {
          const me = await authApi.getMe();
          if (active) setUser(me);
        } else if (USE_MOCK) {
          // Auto-sign in as customer in mock mode so Ticket & Checkout previews feel seamless,
          // while still allowing logout or role-switching to Organizer / Admin.
          const demo = await authApi.switchMockRole('customer');
          if (active) setUser(demo);
        }
      } catch {
        authApi.logout();
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleExpired = () => {
      authApi.logout();
      try {
        window.sessionStorage.removeItem('evently_checkout_draft');
        window.sessionStorage.removeItem('evently_pending_seat_selection');
      } catch {
        // Ignore storage errors
      }
      setUser(null);
      navigate('/login', {
        replace: true,
        state: { reason: 'Session expired, please log in again.' },
      });
    };
    window.addEventListener('evently:session-expired', handleExpired);
    return () => window.removeEventListener('evently:session-expired', handleExpired);
  }, [navigate]);

  const login = useCallback(async (credentials) => {
    const res = await authApi.login(credentials);
    const me = res?.user || (await authApi.getMe());
    setUser(me);
    return me;
  }, []);

  const adminLogin = useCallback(async (credentials) => {
    const res = await authApi.adminLogin(credentials);
    const me = res?.user || (await authApi.getMe());
    setUser(me);
    return me;
  }, []);

  const signup = useCallback(async (payload) => {
    const res = await authApi.signup(payload);
    const me = res?.user || (await authApi.getMe());
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(() => {
    authApi.logout();
    try {
      window.sessionStorage.removeItem('evently_checkout_draft');
      window.sessionStorage.removeItem('evently_pending_seat_selection');
    } catch {
      // Ignore storage errors
    }
    setUser(null);
  }, []);

  const demoLogin = useCallback(async (role) => {
    const res = await authApi.demoLogin(role);
    const me = res?.user || (await authApi.getMe());
    setUser(me);
    return me;
  }, []);

  const switchRole = useCallback(async (role) => {
    if (!USE_MOCK) return null;
    const nextUser = await authApi.switchMockRole(role);
    setUser(nextUser);
    return nextUser;
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      adminLogin,
      signup,
      logout,
      demoLogin,
      switchRole,
      isMockMode: USE_MOCK,
    }),
    [user, loading, login, adminLogin, signup, logout, demoLogin, switchRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
