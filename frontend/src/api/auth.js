/**
 * api/auth.js
 * -----------
 * Authentication endpoints backed by FastAPI (/auth/login, /auth/signup, /auth/me).
 * Preserves mock mode support when VITE_USE_MOCK !== 'false'.
 */
import { request, USE_MOCK } from './client';
import { mockDelay, mockStore } from '../mock/store';
import {
  clearToken,
  getStoredMockUser,
  getToken,
  setStoredMockUser,
  setToken,
} from '../utils/tokenStorage';

export async function login({ email, password }) {
  if (USE_MOCK) {
    await mockDelay();
    if (!email || !password) {
      throw new Error('Please enter both email and password.');
    }
    const lower = email.toLowerCase();
    let role = 'customer';
    if (lower.includes('organizer') || lower.includes('org@')) role = 'organizer';
    if (lower.includes('admin')) role = 'admin';

    const user = {
      ...mockStore.usersByRole[role],
      email,
    };
    const fakeToken = `mock-jwt-${role}-${Date.now()}`;
    setToken(fakeToken);
    setStoredMockUser(user);
    return { access_token: fakeToken, token_type: 'bearer', user };
  }

  // FastAPI OAuth2PasswordRequestForm expects x-www-form-urlencoded `username` + `password`
  const cleanEmail = (email || '').trim();
  if (!cleanEmail || !password) {
    throw new Error('Please enter both email and password.');
  }
  clearToken();

  const formBody = new URLSearchParams();
  formBody.set('username', cleanEmail);
  formBody.set('password', password);

  const data = await request('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formBody,
  });
  if (data?.access_token) setToken(data.access_token);
  return data;
}

export async function adminLogin({ email, password }) {
  if (USE_MOCK) {
    await mockDelay();
    if (!email || !password) {
      throw new Error('Please enter both administrator email and password.');
    }
    const user = { ...mockStore.usersByRole.admin, email };
    const fakeToken = `mock-jwt-admin-${Date.now()}`;
    setToken(fakeToken);
    setStoredMockUser(user);
    return { access_token: fakeToken, token_type: 'bearer', user };
  }

  const cleanEmail = (email || '').trim();
  if (!cleanEmail || !password) {
    throw new Error('Please enter both administrator email and password.');
  }
  clearToken();

  const formBody = new URLSearchParams();
  formBody.set('username', cleanEmail);
  formBody.set('password', password);

  let data;
  try {
    data = await request('/auth/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody,
    });
  } catch (err) {
    // Backwards-compatible fallback when backend hasn't deployed /auth/admin/login yet:
    // authenticates against DB via /auth/login and strictly enforces admin role client + API side.
    if (err?.status === 404) {
      data = await request('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody,
      });
    } else {
      throw err;
    }
  }

  if (data?.user?.role !== 'admin') {
    clearToken();
    throw new Error('Administrator privileges are required to sign in to the Admin Portal.');
  }
  if (data?.access_token) setToken(data.access_token);
  return data;
}

export async function demoLogin(role = 'customer') {
  if (USE_MOCK) {
    const user = await switchMockRole(role);
    return { access_token: getToken(), token_type: 'bearer', user };
  }

  clearToken();
  const data = await request('/auth/demo-login', {
    method: 'POST',
    body: { role },
  });
  if (data?.access_token) setToken(data.access_token);
  return data;
}

export async function signup({ name, email, password, role = 'customer' }) {
  if (USE_MOCK) {
    await mockDelay();
    if (!name || !email || !password) {
      throw new Error('All fields are required to create an account.');
    }
    const user = {
      id: Date.now(),
      name,
      email,
      role,
    };
    const fakeToken = `mock-jwt-${role}-${Date.now()}`;
    setToken(fakeToken);
    setStoredMockUser(user);
    return { access_token: fakeToken, token_type: 'bearer', user };
  }

  const data = await request('/auth/signup', {
    method: 'POST',
    body: { name, email, password, role },
  });
  if (data?.access_token) setToken(data.access_token);
  return data;
}

export async function getMe() {
  if (USE_MOCK) {
    await mockDelay(200, 320);
    const token = getToken();
    if (!token) return null;
    const stored = getStoredMockUser();
    if (stored) return stored;
    return mockStore.usersByRole.customer;
  }

  return request('/auth/me');
}

export function logout() {
  clearToken();
}

/**
 * Mock-only helper so the user can test Customer / Organizer / Admin dashboards
 * directly from the navbar role switcher without logging out & back in.
 */
export async function switchMockRole(role) {
  await mockDelay(180, 260);
  const user = mockStore.usersByRole[role] || mockStore.usersByRole.customer;
  const fakeToken = `mock-jwt-${role}-${Date.now()}`;
  setToken(fakeToken);
  setStoredMockUser(user);
  return user;
}
