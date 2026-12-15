<div align="center">
  <img src="frontend/public/icon-192.png" alt="Evently Logo" width="84" height="84" />
</div>

# 🎟️ Evently: Live Event Discovery & Ticket Booking Platform

![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=000000)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-D71F00?style=for-the-badge&logo=sqlalchemy&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-Installable-7C3AED?style=for-the-badge&logo=pwa&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-EC4899?style=for-the-badge)

## 🌐 Live Demo

Explore curated live events, book tickets with interactive seat selection, and try out the digital QR passes directly in your browser.

👉 **[Visit Evently](https://evently-frontend-vert.vercel.app)**

**Evently** is a full-stack event discovery, interactive venue seat selection, and digital ticket-booking web application built with **React**, **Vite**, **Tailwind CSS**, **Python**, **FastAPI**, and **SQLAlchemy**. Designed around a deep navy, violet, and magenta dark-mode aesthetic, Evently supports three role-isolated experiences—**Customer**, **Organizer**, and **Administrator**—with real-time seat locking, dynamic ticket tiers, digital event passes with scannable QR verification codes, and mobile PWA installability.

---

## 🎯 Project Overview

Evently bridges the end-to-end lifecycle of live events across music concerts, stand-up comedy, cultural & food festivals, theatre, sports, conferences, and workshops:

- **Customers** discover curated events, filter by city/category/date/keyword, book via **Quick Book** or an **Interactive Venue Seat Map**, complete demo checkout, and access printable/downloadable QR-coded passes in **My Tickets**.
- **Organizers** create and edit events with custom ticket tiers & inventory (automatically synchronized to venue seating layouts), monitor revenue and bookings, and verify/check in attendee QR ticket codes.
- **Administrators** review and approve/reject pending events, inspect complete read-only organizer data (events, seat layouts, inventory, bookings, QR tickets, check-in status), and manage user roles—while being strictly blocked in both UI and FastAPI endpoints from creating or modifying organizer events.

---

## ✨ Key Features

### 🎫 Customer Functionality
- **Event Discovery & Filtering**: Browse curated home spotlights, search across event title/artist/city/venue/category/description, and filter by city, category, and date range.
- **Two Independent Booking Flows**:
  - **Quick Book**: Select ticket quantities by tier directly from the Event Details page.
  - **Interactive Venue Seat Map** (`/events/:id/seats`): Visually pick specific seats across dynamic sections with zoom controls, live summary panel, and instant price calculation.
- **Temporary Seat Holds & Expiry**: Selected seats are atomically held in the database for **15 minutes** (`HOLD_DURATION_SECONDS = 900`) and automatically released if expired or cancelled during checkout.
- **Digital Passes & QR Codes**: Every confirmed booking generates per-ticket digital passes (`DigitalTicketPass`) featuring unique `EVT-...` verification codes, `QRCodeSVG` rendering, print/download support, and persistent history in **My Tickets**.
- **Demo Payment Transparency**: Checkout clearly labels demo/test payment processing (`UPI`, `Card`, `Wallet`) without pretending to process live gateway charges.

### 🎤 Organizer Functionality
- **Organizer Studio** (`/organizer`): View personal event metrics, ticket sales breakdowns, and attendee lists.
- **Dynamic Event & Tier Creation**: Configure custom ticket tier names (e.g., `VIP`, `Premium`, `Standard`, `General`), pricing, and exact seat quantities—stored as the single source of truth across customer seat maps, organizer views, and admin inspection.
- **Event Editing & Cancellation**: Update event details or cancel owned events safely.
- **QR Ticket Check-In Verification**: Validate customer ticket codes (`POST /organizer/verify`) to check in attendees cleanly and prevent duplicate entry.

### 🛡️ Admin Functionality
- **Pending Approval Queue**: Inspect full details of pending events—poster, gallery, schedule, organizer info, configured ticket tiers, inventory, and read-only seat maps—before **Approving** or **Rejecting**.
- **Read-Only Platform Oversight** (`/admin`): Dedicated tabs for **Overview & Approvals**, **Events & Seat Maps**, **Bookings & Tickets**, **Attendee Check-In**, and **Users & Organizers**.
- **User Role Management**: Promote or adjust user roles while enforcing strict separation of duties (admins cannot create, edit, delete, or verify check-ins on organizer events).

### 📱 Progressive Web App (PWA) Support
- Includes `manifest.webmanifest`, service worker (`sw.js`) for static asset caching, mobile viewport/theme tags (`#101B3D` / `#070915`), and crisp `192x192` & `512x512` Evently app icons so users can install Evently directly from supported mobile and desktop browsers.

---

## 🎟️ Booking Workflow

```text
Explore Events ─▶ Event Details ─┬─▶ Quick Book (Select Tier Qty) ────────────┐
                                 └─▶ Choose Seats on Venue Map (15-min Hold) ┴─▶ Checkout ─▶ Demo Payment ─▶ Booking Confirmation & Digital QR Passes ─▶ My Tickets
```

1. **Discover**: Filter approved events on `/` or `/explore`.
2. **Choose Mode**: Pick ticket quantities directly (`Quick Book`) or open `/events/:id/seats` (`Choose Seats`).
3. **Seat Locking**: Selecting seats acquires an atomic backend hold (`POST /events/{id}/seats/hold`) tied to the authenticated user and hold token (`HLD-...`).
4. **Checkout & Idempotency**: Submitting checkout (`POST /bookings`) validates stock/holds atomically in a single transaction, enforces an `idempotency_key` to prevent duplicate charges on double-submit, marks seats `booked`, and issues `BookingTicket` rows with unique `EVT-...` codes.
5. **Pass & Entry**: Tickets display on `/booking-confirmed/:bookingId` and `/tickets`; organizers verify QR codes via `/organizer`.

---

## 🪑 Seat Selection & Ticket Categories

- **Organizer-Driven Sections**: Every event generates a `VenueLayout` and `VenueSeat` grid dynamically from the exact ticket tiers created by the organizer (`VIP`, `Premium`, `Standard`, `Economy`, `General`, or custom tier names) ordered from highest-tier front sections backward.
- **Status Legend**:
  - **Available** (green) — selectable
  - **Selected** (purple/magenta) — currently chosen by active user
  - **Held** (yellow/amber) — temporarily reserved during another user's active checkout window
  - **Booked** (red) — permanently purchased
  - **Blocked** (grey) — unavailable
- **Concurrency Protection**: Backend `seat_service.py` and `booking_service.py` perform conditional atomic database updates (`WHERE status = 'available'` or matching active user hold) to prevent overbooking and race conditions.

---

## 📁 Project Folder Structure

```text
Evently/
├── .env.example                 # Example backend environment variables
├── .gitignore                   # Ignores venv, local DB files, .env secrets, and build artifacts
├── LICENSE                      # MIT License (Copyright (c) 2026 Aparna Maity)
├── README.md                    # Project documentation
├── database.py                  # SQLAlchemy engine & session factory (PostgreSQL + SQLite fallback)
├── deps.py                      # FastAPI auth dependencies & role guards
├── main.py                      # FastAPI entry point, CORS setup, /health check, auto-seeding lifespan
├── render.yaml                  # Render Web Service deployment blueprint
├── requirements.txt             # Python backend dependencies
├── schemas.py                   # Pydantic v2 request & response schemas
├── security.py                  # Bcrypt password hashing & JWT token utilities
├── seed.py                      # Demo accounts, curated sample events, seat layouts & bookings seeder
├── vercel.json                  # Root Vercel build & SPA rewrite config
├── models/                      # SQLAlchemy ORM models
│   ├── booking.py               # Booking & Payment models
│   ├── event.py                 # Event & TicketType models
│   ├── seat.py                  # VenueLayout & VenueSeat models
│   ├── tickets.py               # BookingTicket QR code records
│   └── user.py                  # User accounts & roles (customer / organizer / admin)
├── routes/                      # FastAPI API routers
│   ├── admin.py                 # Admin oversight, event approvals, role updates
│   ├── auth.py                  # Signup, login, demo-login, /auth/me
│   ├── bookings.py              # Booking creation, listing, cancellation
│   ├── events.py                # Event catalog, seat layout, seat hold/release, organizer CRUD
│   └── organizer.py             # Organizer dashboard, ticket sales, QR check-in verification
├── services/                    # Business logic & transactional services
│   ├── booking_service.py       # Atomic quick/seat booking, idempotency, cancellation
│   ├── db_init.py               # Default category posters & SQLite column helper
│   ├── event_service.py         # Organizer ownership validation & event removal
│   ├── seat_service.py          # Venue layout generation, hold creation, expiry release
│   └── ticket_service.py        # QR ticket code check-in verification
└── frontend/                    # React + Vite + Tailwind CSS client
    ├── .env.example             # Example frontend environment variables
    ├── index.html               # HTML shell, PWA metadata, fonts & icons
    ├── package.json             # Frontend scripts & dependencies
    ├── tailwind.config.js       # Custom Evently palette & styling config
    ├── vercel.json              # Vercel SPA routing & PWA header config
    ├── vite.config.js           # Vite build configuration
    ├── public/                  # Static assets (posters/, hero/, favicon.svg, icon-192.png, icon-512.png, manifest.webmanifest, sw.js)
    └── src/
        ├── App.jsx              # Route definitions & role-protected routes
        ├── main.jsx             # React root mount & service worker registration
        ├── api/                 # Typed fetch wrappers (client.js, auth.js, events.js, bookings.js, organizer.js)
        ├── components/          # Reusable UI (DigitalTicketPass, EventCard, EventPoster, Navbar, Footer, MobileBottomNav, etc.)
        ├── context/             # AuthContext, JourneyContext, SoundContext
        ├── pages/               # Application pages (Home, Explore, EventDetails, SeatSelection, Checkout, BookingConfirmation, MyTickets, Login, Signup, OrganizerDashboard, AdminPanel)
        └── utils/               # Formatters, ticket download helper, seat layout generator, token storage
```

---

## 💻 Local Installation & Setup

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** and **npm**
- **Git**

### 1. Clone the Repository

```bash
git clone https://github.com/aparnamaity/evently.git
cd evently
```

### 2. Backend Setup (FastAPI)

Create and activate a virtual environment:

```bash
# Windows (PowerShell)
python -m venv venv
.\venv\Scripts\activate

# macOS / Linux
python3 -m venv venv
source venv/bin/activate
```

Install Python dependencies:

```bash
pip install -r requirements.txt
```

*(Optional)* Configure environment variables by copying `.env.example` to `.env` (defaults to local `sqlite:///./evently.db` if omitted):

```bash
cp .env.example .env
```

*(Optional)* Manually reset & seed sample events, venue seat layouts, and demo users (`seed.py` also auto-seeds on first boot when the database is empty):

```bash
python seed.py
```

Start the FastAPI development server:

```bash
uvicorn main:app --reload --port 8000
```

- API Base URL: `http://127.0.0.1:8000`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

### 3. Frontend Setup (React + Vite)

Open a new terminal in `frontend/`:

```bash
cd frontend
npm install
cp .env.example .env
```

Edit `frontend/.env` for local development:

```env
VITE_API_URL=http://127.0.0.1:8000
VITE_USE_MOCK=false
VITE_ENABLE_DEMO_LOGIN=true
```

Start the Vite development server:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## ⚙️ Environment Variables

### Backend (`.env` / Render)

| Variable | Description | Example |
| --- | --- | --- |
| `ENV` | Runtime mode (`development` or `production`) | `production` |
| `DATABASE_URL` | PostgreSQL connection string in production (defaults to SQLite locally) | `postgresql://user:pass@host/db?sslmode=require` |
| `SECRET_KEY` | Random cryptographic secret for signing JWT tokens | `<generated-secret>` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT lifetime in minutes | `120` |
| `ENABLE_DEMO_AUTH` | Enables one-click role demo login endpoint (`/auth/demo-login`) | `true` |
| `AUTO_SEED_IF_EMPTY` | Seeds initial sample events & demo accounts if DB is empty | `true` |
| `FRONTEND_URL` | Primary Vercel frontend URL allowed by CORS | `https://evently-app.vercel.app` |
| `CORS_ORIGINS` | Comma-separated allowed origins | `https://evently-app.vercel.app` |
| `CORS_ORIGIN_REGEX` | Optional regex for Vercel preview URLs | `^https://.*\.vercel\.app$` |

### Frontend (`frontend/.env` / Vercel)

| Variable | Description | Example |
| --- | --- | --- |
| `VITE_API_URL` | Deployed FastAPI backend base URL (no trailing slash) | `https://evently-api.onrender.com` |
| `VITE_USE_MOCK` | Must be `"false"` in production to use the live FastAPI API | `false` |
| `VITE_ENABLE_DEMO_LOGIN` | Displays Customer / Organizer / Admin demo buttons on `/login` | `true` |

---

## 🗄️ API & Database Architecture

### Database Persistence
- **Local Development**: Uses SQLite (`sqlite:///./evently.db`) with WAL mode and foreign key constraints.
- **Production**: Configured via `DATABASE_URL` to connect to persistent managed **PostgreSQL** (such as **Neon** free tier or **Render PostgreSQL**) with SQLAlchemy connection pooling (`pool_pre_ping=True`, `pool_recycle=300`).
- Wait-free initial bootstrap: On startup, `main.py` creates missing tables and runs `seed_database()` once if `users` and `events` are both empty.

### Core API Endpoints

| Group | Endpoints | Description |
| --- | --- | --- |
| **Health** | `GET /`, `GET /health` | Service status & database connectivity check |
| **Auth** | `POST /auth/signup`, `POST /auth/login`, `POST /auth/demo-login`, `GET /auth/me` | JWT authentication & role profiles |
| **Events & Seats** | `GET /events`, `GET /events/{id}`, `GET /events/{id}/tickets`, `GET /events/{id}/seats`, `POST /events/{id}/seats/hold`, `POST /events/{id}/seats/release` | Discovery, tier inventory, atomic seat holding |
| **Bookings** | `POST /bookings`, `GET /bookings/me`, `POST /bookings/{id}/cancel` | Transactional quick/seat bookings & ticket passes |
| **Organizer** | `POST /events`, `PUT /events/{id}`, `DELETE /events/{id}`, `GET /organizer/dashboard`, `POST /organizer/verify` | Event management, analytics & QR check-in |
| **Admin** | `GET /admin/dashboard`, `GET /admin/events/{id}`, `PATCH /admin/events/{id}`, `PATCH /admin/users/{id}/role` | Read-only platform oversight, event approvals, role updates |

---

## 🚀 Deployment Architecture

- **Frontend (Vercel):** Connected to the `frontend/` Vite project using `vercel.json` SPA rewrites (`/(.*) -> /index.html`) so deep links and page refreshes never 404.
- **Backend (Render):** Deployed via `render.yaml` (`pip install -r requirements.txt` -> `uvicorn main:app --host 0.0.0.0 --port $PORT`) with `/health` monitoring.
- **Database (Persistent PostgreSQL):** Connected via `DATABASE_URL` (recommended: **Neon** permanent free-tier PostgreSQL) so accounts, organizer events, approvals, seat bookings, and QR passes persist across restarts and redeploys.
- **Installable PWA:** Visitors on Android Chrome, iOS Safari, or desktop Chromium browsers can install Evently to their home screen / app dock directly from the browser (`Add to Home Screen` / `Install Evently`).

---

## 🔮 Future Improvements

- Integration with live payment gateways (Razorpay / Stripe) alongside demo checkout mode
- Email notifications & downloadable PDF pass attachments for confirmed bookings
- Waiting list alerts when sold-out sections receive cancellations
- Organizer promotional discount codes and analytics exports

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

Copyright (c) 2026 **Aparna Maity** ([github.com/aparnamaity](https://github.com/aparnamaity))
