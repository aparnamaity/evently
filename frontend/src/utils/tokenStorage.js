/**
 * tokenStorage.js
 * ---------------
 * Single source of truth for storing and retrieving the auth token (and mock user session).
 * Keeping token persistence in ONE file makes it easy to swap localStorage for cookies or
 * memory storage later without touching any component or API module.
 */

const TOKEN_KEY = 'evently_auth_token';
const MOCK_USER_KEY = 'evently_mock_user';

export function getToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (!token) {
      window.localStorage.removeItem(TOKEN_KEY);
      return;
    }
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function clearToken() {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(MOCK_USER_KEY);
  } catch {
    // Ignore
  }
}

export function getStoredMockUser() {
  try {
    const raw = window.localStorage.getItem(MOCK_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredMockUser(user) {
  try {
    if (!user) {
      window.localStorage.removeItem(MOCK_USER_KEY);
      return;
    }
    window.localStorage.setItem(MOCK_USER_KEY, JSON.stringify(user));
  } catch {
    // Ignore
  }
}
