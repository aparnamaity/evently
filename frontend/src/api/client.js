/**
 * api/client.js
 * -------------
 * Central HTTP request helper used by all `src/api/*.js` modules.
 * - Reads base URL from VITE_API_URL (defaults to http://127.0.0.1:8000).
 * - Automatically attaches `Authorization: Bearer <token>` from tokenStorage.js.
 * - Normalizes FastAPI error responses (`detail` string or validation array).
 * - Exposes `USE_MOCK` flag controlled by `VITE_USE_MOCK`.
 */
import { getToken } from '../utils/tokenStorage';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.trim().replace(/\/(?:docs|openapi\.json)\/?$|\/+$/i, '') ||
  'http://127.0.0.1:8000';

// Default to mock mode only if VITE_USE_MOCK !== 'false' AND no VITE_API_URL was provided
const rawUseMock = import.meta.env.VITE_USE_MOCK;
export const USE_MOCK =
  rawUseMock !== undefined ? rawUseMock !== 'false' : !import.meta.env.VITE_API_URL;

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

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: finalHeaders,
      body: serializedBody,
    });
  } catch (networkErr) {
    throw new ApiError(
      'Unable to reach the Evently server. Check that FastAPI is running and CORS is enabled.',
      0,
      networkErr
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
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
