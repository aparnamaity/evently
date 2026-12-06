# Connecting Evently Frontend to FastAPI

The frontend is built with a **connection-ready API layer** inside `src/api/`. Every page and component calls functions from `src/api/*` instead of calling `fetch()` directly.

## 1. Switching from Mock Mode to FastAPI

Open `frontend/.env`:

```env
VITE_USE_MOCK=false
VITE_API_URL=http://127.0.0.1:8000
```

Restart `npm run dev` after editing `.env`.
Every real backend call inside `src/api/` is marked with a `// TODO(CONNECT):` comment showing the exact route it hits.

---

## 2. API Function & Endpoint Map

| API Function | File | Method & Endpoint | Backend Status |
| :--- | :--- | :--- | :--- |
| `getEvents(filters)` | `src/api/events.js` | `GET /events` (`q`, `city`, `category`, `date_from`, `date_to`) | Exists (Phase 1–2) |
| `getEventById(id)` | `src/api/events.js` | `GET /events/{id}` | Exists (Phase 1–2) |
| `getEventTickets(id)` | `src/api/events.js` | `GET /events/{id}/tickets` | Exists (Phase 1–2) |
| `createEvent(payload)` | `src/api/events.js` | `POST /events` | Exists (Phase 1–2) |
| `signup(payload)` | `src/api/auth.js` | `POST /auth/signup` | Planned later |
| `login(credentials)` | `src/api/auth.js` | `POST /auth/login` | Planned later |
| `getMe()` | `src/api/auth.js` | `GET /auth/me` | Planned later |
| `createBooking(payload)` | `src/api/bookings.js` | `POST /bookings` | Planned later |
| `getMyBookings()` | `src/api/bookings.js` | `GET /bookings/my` | Planned later |
| `getBookingById(id)` | `src/api/bookings.js` | `GET /bookings/{id}` | Planned later |
| `cancelBooking(id)` | `src/api/bookings.js` | `DELETE /bookings/{id}` | Planned later |
| `getOrganizerDashboard()` | `src/api/organizer.js` | `GET /organizer/dashboard` | Planned later |
| `verifyTicketCode(code, markUsed)` | `src/api/organizer.js` | `POST /organizer/verify-ticket` | Planned later |
| `getAdminOverview()` | `src/api/organizer.js` | `GET /admin/dashboard` | Planned later |
| `moderateEvent(id, status)` | `src/api/organizer.js` | `PATCH /admin/events/{id}` | Planned later |

> **Tip:** While Phase 3+ endpoints are still under development, you can keep `VITE_USE_MOCK=true` or selectively bypass `USE_MOCK` inside `src/api/events.js` so `GET /events` hits FastAPI while auth/bookings remain mocked!

---

## 3. Enabling CORS in FastAPI (`main.py`)

Because Vite runs on `http://localhost:5173` and FastAPI runs on `http://127.0.0.1:8000`, browsers will block cross-origin requests unless you add `CORSMiddleware` to `main.py`:

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Evently")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

---

## 4. Token & Auth Flow Notes

- `src/utils/tokenStorage.js` is the **only** file that reads/writes the JWT token in `localStorage`.
- `src/api/client.js` automatically reads that token and attaches `Authorization: Bearer <token>` on every request.
- Make sure your FastAPI `POST /auth/login` and `POST /auth/signup` endpoints return `{ "access_token": "...", "token_type": "bearer", "user": { ... } }` (or `GET /auth/me` returns the user object with `id`, `name`, `email`, `role`).
