/**
 * api/client.js
 * -------------
 * Central HTTP request helper used by all `src/api/*.js` modules.
 * - Reads base URL from VITE_API_URL (defaults to http://127.0.0.1:8000).
 * - Automatically attaches `Authorization: Bearer <token>` from tokenStorage.js.
 * - Normalizes FastAPI error responses (`detail` string or validation array).
 * - Exposes `USE_MOCK` flag controlled by `VITE_USE_MOCK`.
 */
import { clearToken, getToken } from '../utils/tokenStorage';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.trim().replace(/\/(?:docs|openapi\.json)\/?$|\/+$/i, '') ||
  'http://127.0.0.1:8000';

export function resolveMediaUrl(url) {
  const clean = (url || '').trim();
  if (!clean) return '';
  if (clean.startsWith('/events/media/')) {
    return `${API_BASE_URL}${clean}`;
  }
  return clean;
}

// Default to mock mode only if VITE_USE_MOCK !== 'false' AND no VITE_API_URL was provided
const rawUseMock = import.meta.env.VITE_USE_MOCK;
export const USE_MOCK =
  rawUseMock !== undefined ? rawUseMock !== 'false' : !import.meta.env.VITE_API_URL;

// Cold-start / slow-server observer for free-tier hosting (Render sleep wake-up)
const wakeListeners = new Set();
let activeSlowCount = 0;

function emitWakeState() {
  const waking = activeSlowCount > 0;
  wakeListeners.forEach((cb) => {
    try {
      cb(waking);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeServerWake(cb) {
  wakeListeners.add(cb);
  cb(activeSlowCount > 0);
  return () => wakeListeners.delete(cb);
}

export class ApiError extends Error {
  constructor(message, status = 500, payload = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

export async function request(path, options = {}) {
  const { method = 'GET', body, headers = {}, params } = options;

  let url = `${API_BASE_URL}${path}`;
  if (params && typeof params === 'object') {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '' && value !== 'All Cities') {
        search.append(key, String(value));
      }
    });
    const qs = search.toString();
    if (qs) url += `?${qs}`;
  }

  const token = getToken();
  const isFormEncoded =
    body instanceof URLSearchParams ||
    (headers['Content-Type'] && headers['Content-Type'].includes('application/x-www-form-urlencoded'));
  const finalHeaders = {
    ...(body instanceof FormData || isFormEncoded
      ? {}
      : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  let serializedBody = body;
  if (body !== undefined && !(body instanceof FormData) && !(body instanceof URLSearchParams)) {
    serializedBody = isFormEncoded ? String(body) : JSON.stringify(body);
  }

  let markedSlow = false;
  const markSlow = () => {
    if (!markedSlow) {
      markedSlow = true;
      activeSlowCount += 1;
      emitWakeState();
    }
  };
  const slowTimer = window.setTimeout(markSlow, 3200);

  const attemptFetch = async () => {
    try {
      return await fetch(url, {
        method,
        headers: finalHeaders,
        body: serializedBody,
      });
    } catch (err) {
      return { networkError: err };
    }
  };

  let response;
  try {
    response = await attemptFetch();

    // Retry once on cold-start network failure or 502/503/504 upstream wake-up
    const isColdStatus =
      response && !response.networkError && [502, 503, 504].includes(response.status);
    if ((response && response.networkError) || isColdStatus) {
      markSlow();
      await new Promise((r) => window.setTimeout(r, 1800));
      response = await attemptFetch();
    }
  } finally {
    window.clearTimeout(slowTimer);
    if (markedSlow) {
      activeSlowCount = Math.max(0, activeSlowCount - 1);
      emitWakeState();
    }
  }

  if (response?.networkError) {
    throw new ApiError(
      'Unable to reach the Evently server. Free hosting may still be waking up — please wait a moment and try again.',
      0,
      response.networkError
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const isAuthAttempt = path === '/auth/login' || path === '/auth/admin/login';
    if (response.status === 401 && !isAuthAttempt) {
      clearToken();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('evently:session-expired'));
      }
      throw new ApiError('Session expired, please log in again.', 401, data);
    }

    const detail =
      (data && typeof data === 'object' && (data.detail || data.message)) ||
      (typeof data === 'string' && data) ||
      `Request failed with status ${response.status}`;

    const message = Array.isArray(detail)
      ? detail.map((d) => d.msg || JSON.stringify(d)).join(', ')
      : String(detail);

    throw new ApiError(message, response.status, data);
  }

  return data;
}
