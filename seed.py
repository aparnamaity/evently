import json
import os
import secrets
import sys
from datetime import datetime, timedelta
from sqlalchemy import or_
from database import Base, Sessionlocal, engine
from models import booking, event, seat, tickets, user  # noqa: F401
from models.booking import Booking, Payment
from models.event import Event, TicketType
from models.seat import VenueLayout, VenueSeat
from models.tickets import BookingTicket
from models.user import User
from security import hash_password
from services import seat_service
from services.admin_provisioning import ensure_env_admin
from services.db_init import ensure_sqlite_columns


def _future(days: int, hour: int = 19, minute: int = 30) -> datetime:
    base = datetime.now() + timedelta(days=days)
    return base.replace(hour=hour, minute=minute, second=0, microsecond=0)


SAMPLE_EVENTS = [
    {
        "title": "Arijit Singh: Soulful Melodies Live (Demo Concert)",
        "artist": "Inspired by Arijit Singh · Sample Orchestral Tribute",
        "category": "Concerts",
        "city": "Kolkata",
        "venue": "Salt Lake Stadium Arena",
        "days_ahead": 2,
        "hour": 19,
        "minute": 30,
        "description": (
            "Sample demo concert experience inspired by Arijit Singh's iconic live symphonies — "
            "grand string arrangements, acoustic ballads, and thousands of voices singing under the night sky. "
            "(Demo listing for platform preview; not an official tour affiliation.)"
        ),
        "poster_url": "/posters/soulful-melodies-live.jpg",
        "gallery_urls": [
            "/posters/soulful-melodies-live.jpg",
            "/hero/hero.jpg",
            "/posters/sufi-night-live.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 7999, 22),
            ("Premium", 4499, 28),
            ("Standard", 2499, 32),
            ("Economy", 1499, 32),
        ],
    },
    {
        "title": "Taylor Swift: The Eras Symphony (Demo Concert)",
        "artist": "Inspired by Taylor Swift · Sample Tribute Showcase",
        "category": "Concerts",
        "city": "Mumbai",
        "venue": "DY Patil Stadium Arena",
        "days_ahead": 10,
        "hour": 19,
        "minute": 0,
        "description": (
            "Sample demo concert inspired by Taylor Swift's Eras live tour — shimmering midnight visuals, "
            "acoustic surprise sets, LED light wristbands, and anthems across every musical chapter. "
            "(Demo listing for platform preview; not an official tour affiliation.)"
        ),
        "poster_url": "/posters/midnight-eras-symphony.jpg",
        "gallery_urls": [
            "/posters/midnight-eras-symphony.jpg",
            "/posters/moonlight-pop-arena.jpg",
            "/hero/hero.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 9999, 22),
            ("Premium", 5999, 28),
            ("Standard", 3499, 32),
            ("Economy", 1999, 32),
        ],
    },
    {
        "title": "Ariana Grande: Moonlight World Tour (Demo Concert)",
        "artist": "Inspired by Ariana Grande · Sample Arena Showcase",
        "category": "Concerts",
        "city": "Bengaluru",
        "venue": "Bangalore International Exhibition Arena",
        "days_ahead": 13,
        "hour": 20,
        "minute": 0,
        "description": (
            "Sample demo pop concert inspired by Ariana Grande's world arena tours — soaring vocals, "
            "crescent-moon staging, lavender volumetric lighting, and orchestral pop production. "
            "(Demo listing for platform preview; not an official tour affiliation.)"
        ),
        "poster_url": "/posters/moonlight-pop-arena.jpg",
        "gallery_urls": [
            "/posters/moonlight-pop-arena.jpg",
            "/posters/midnight-eras-symphony.jpg",
            "/hero/hero.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 8999, 22),
            ("Premium", 5499, 28),
            ("Standard", 2999, 32),
            ("Economy", 1799, 32),
        ],
    },
    {
        "title": "Ed Sheeran: Loop Pedal Live in Concert (Demo)",
        "artist": "Inspired by Ed Sheeran · Sample Stadium Showcase",
        "category": "Concerts",
        "city": "Delhi",
        "venue": "Mahalaxmi & JLN Center Stage",
        "days_ahead": 17,
        "hour": 19,
        "minute": 30,
        "description": (
            "Sample demo concert inspired by Ed Sheeran's 360-degree acoustic loop-pedal performances — "
            "just one guitar, live layered harmonies, and a stadium glowing with phone flashlights. "
            "(Demo listing for platform preview; not an official tour affiliation.)"
        ),
        "poster_url": "/posters/acoustic-loop-tour.jpg",
        "gallery_urls": [
            "/posters/acoustic-loop-tour.jpg",
            "/posters/indipop-unplugged.jpg",
            "/hero/hero.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 7499, 22),
            ("Premium", 4299, 28),
            ("Standard", 2299, 32),
            ("Economy", 1299, 32),
        ],
    },
    {
        "title": "Synapse: Campus Beats & College Fest",
        "artist": "Student Bands, DJs & Cultural Societies",
        "category": "Festivals",
        "city": "Delhi",
        "venue": "North Campus Amphitheatre Grounds",
        "days_ahead": 15,
        "hour": 16,
        "minute": 30,
        "description": (
            "Annual inter-college cultural and music festival featuring battle of the bands, "
            "street dance face-offs, hackathon finals, and a headline twilight pro-night."
        ),
        "poster_url": "/posters/campus-beats-fest.jpg",
        "gallery_urls": [
            "/posters/campus-beats-fest.jpg",
            "/posters/deccan-sound-fest.jpg",
            "/hero/hero.jpg",
        ],
        "featured": False,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 1499, 22),
            ("Premium", 899, 28),
            ("Standard", 499, 32),
            ("Economy", 299, 32),
        ],
    },
    {
        "title": "Luminous Canvas: Immersive Art Exhibition",
        "artist": "Collective Light & Digital Sculptors",
        "category": "Cultural",
        "city": "Mumbai",
        "venue": "Kala Ghoda Contemporary Pavilion",
        "days_ahead": 20,
        "hour": 11,
        "minute": 0,
        "description": (
            "Walk through interactive projection chambers, kinetic neon ribbons, and generative "
            "soundscapes curated by emerging South Asian media artists."
        ),
        "poster_url": "/posters/luminous-canvas-art.jpg",
        "gallery_urls": [
            "/posters/luminous-canvas-art.jpg",
            "/posters/analog-cyanotype-lab.jpg",
        ],
        "featured": False,
        "trending": False,
        "status": "approved",
        "tiers": [
            ("VIP", 1799, 20),
            ("Premium", 1199, 24),
            ("Standard", 699, 32),
        ],
    },
    {
        "title": "Sufi Night Live: Echoes of Maati",
        "artist": "Zoya & The Noor Ensemble",
        "category": "Concerts",
        "city": "Kolkata",
        "venue": "Netaji Indoor Stadium",
        "days_ahead": 14,
        "hour": 19,
        "minute": 30,
        "description": (
            "An intimate candlelit evening blending Qawwali, Rajasthani folk, and modern "
            "ambient strings under one roof. Experience acoustic mastery with custom spatial sound."
        ),
        "poster_url": "/posters/sufi-night-live.jpg",
        "gallery_urls": [
            "/posters/sufi-night-live.jpg",
            "/hero/hero.jpg",
            "/posters/howrah-twilight-jazz.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 3999, 22),
            ("Premium", 2199, 28),
            ("Standard", 1299, 32),
            ("Economy", 799, 32),
        ],
    },
    {
        "title": "Laugh Riot: Chai, Chaos & Punchlines",
        "artist": "Kabir Malhotra",
        "category": "Comedy",
        "city": "Mumbai",
        "venue": "NCPA Tata Theatre, Nariman Point",
        "days_ahead": 9,
        "hour": 20,
        "minute": 0,
        "description": (
            "90 minutes of razor-sharp observational stand-up about metro commutes, "
            "startup jargon, and big fat Indian weddings — live and uncensored."
        ),
        "poster_url": "/posters/chai-chaos-punchlines.jpg",
        "gallery_urls": [
            "/posters/chai-chaos-punchlines.jpg",
            "/hero/hero.jpg",
        ],
        "featured": False,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 1999, 22),
            ("Premium", 1299, 28),
            ("Standard", 799, 32),
            ("Economy", 499, 32),
        ],
    },
    {
        "title": "Winter Music & Indie Fest",
        "artist": "Various Indie Artists",
        "category": "Festivals",
        "city": "Delhi",
        "venue": "Jawaharlal Nehru Stadium Lawn",
        "days_ahead": 21,
        "hour": 16,
        "minute": 0,
        "description": (
            "Two open-air stages of indie rock, electronic fusion, artisanal coffee pop-ups, "
            "and a twilight craft bazaar curated by Delhi's finest collectives."
        ),
        "poster_url": "/posters/deccan-sound-fest.jpg",
        "gallery_urls": [
            "/posters/deccan-sound-fest.jpg",
            "/posters/indipop-unplugged.jpg",
            "/hero/hero.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 5499, 22),
            ("Premium", 3199, 28),
            ("Standard", 1799, 32),
            ("Economy", 1199, 32),
        ],
    },
    {
        "title": "Street Food & Spice Carnival",
        "artist": "Chef Ranveer & 40+ Street Kitchens",
        "category": "Food",
        "city": "Kolkata",
        "venue": "Science City Open Grounds",
        "days_ahead": 11,
        "hour": 12,
        "minute": 30,
        "description": (
            "A vibrant culinary night market bringing together iconic regional chaats, "
            "wood-fired biryanis, artisan desserts, and live acoustic folk sessions."
        ),
        "poster_url": "/posters/street-food-carnival.jpg",
        "gallery_urls": [
            "/posters/street-food-carnival.jpg",
            "/posters/deccan-sound-fest.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 2499, 22),
            ("Premium", 1499, 28),
            ("Standard", 899, 32),
            ("Economy", 499, 32),
        ],
    },
    {
        "title": "AI & Cloud Builders Summit",
        "artist": "Keynote Speakers & Engineering Leaders",
        "category": "Conference",
        "city": "Bengaluru",
        "venue": "Palace Grounds Convention Hall",
        "days_ahead": 26,
        "hour": 9,
        "minute": 30,
        "description": (
            "Full-day engineering summit exploring production AI agents, distributed cloud "
            "architectures, and live technical demos from India's top product teams."
        ),
        "poster_url": "/posters/ai-cloud-summit.jpg",
        "gallery_urls": [
            "/posters/ai-cloud-summit.jpg",
            "/hero/hero.jpg",
        ],
        "featured": False,
        "trending": False,
        "status": "approved",
        "tiers": [
            ("VIP", 4999, 22),
            ("Premium", 2999, 28),
            ("Standard", 1599, 32),
            ("Economy", 999, 32),
        ],
    },
    {
        "title": "Premier Cricket Night: T20 Floodlight Clash",
        "artist": "Bengal Strikers vs Mumbai Mavericks",
        "category": "Sports",
        "city": "Kolkata",
        "venue": "Eden Gardens Stadium",
        "days_ahead": 30,
        "hour": 19,
        "minute": 0,
        "description": (
            "High-stakes night T20 showdown under the Eden Gardens floodlights with live "
            "fan zones, halftime laser show, and hospitality pavilion seating."
        ),
        "poster_url": "/posters/premier-cricket-night.jpg",
        "gallery_urls": [
            "/posters/premier-cricket-night.jpg",
            "/hero/hero.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 6999, 22),
            ("Premium", 3499, 28),
            ("Standard", 1799, 32),
            ("Economy", 899, 32),
        ],
    },
    {
        "title": "Utsav: Cultural Heritage & Folk Arts Night",
        "artist": "Kala Sangam & Baul Ensemble",
        "category": "Cultural",
        "city": "Delhi",
        "venue": "Purana Qila Heritage Courtyard",
        "days_ahead": 18,
        "hour": 18,
        "minute": 30,
        "description": (
            "Celebrate India's classical Kathak, Odissi, and mystic Baul traditions "
            "against illuminated sandstone arches with curated craft exhibitions."
        ),
        "poster_url": "/posters/cultural-heritage-fest.jpg",
        "gallery_urls": [
            "/posters/cultural-heritage-fest.jpg",
            "/posters/classical-raag-synth.jpg",
            "/posters/sufi-night-live.jpg",
        ],
        "featured": True,
        "trending": False,
        "status": "approved",
        "tiers": [
            ("VIP", 3499, 22),
            ("Premium", 1999, 28),
            ("Standard", 1099, 32),
            ("Economy", 599, 32),
        ],
    },
    {
        "title": "Neon Monsoon Electronic Tour",
        "artist": "Aarav Sen (Kinetix)",
        "category": "Nightlife",
        "city": "Bengaluru",
        "venue": "Jayamahal Palace Grounds",
        "days_ahead": 16,
        "hour": 20,
        "minute": 30,
        "description": (
            "High-voltage synthwave, melodic techno, and reactive laser architecture "
            "in an open-air heritage courtyard."
        ),
        "poster_url": "/posters/neon-monsoon.jpg",
        "gallery_urls": [
            "/posters/neon-monsoon.jpg",
            "/posters/bollysynth-rooftop.jpg",
            "/hero/hero.jpg",
        ],
        "featured": True,
        "trending": True,
        "status": "approved",
        "tiers": [
            ("VIP", 5499, 22),
            ("Premium", 2999, 28),
            ("Standard", 1699, 32),
            ("Economy", 1199, 32),
        ],
    },
    {
        "title": "Howrah Twilight Jazz Collective",
        "artist": "Meera Chatterjee Quartet",
        "category": "Concerts",
        "city": "Kolkata",
        "venue": "Kala Mandir Auditorium",
        "days_ahead": 23,
        "hour": 18,
        "minute": 30,
        "description": (
            "Brass, upright bass, and sitar-infused jazz standards celebrating "
            "Kolkata's historic Park Street music heritage."
        ),
        "poster_url": "/posters/howrah-twilight-jazz.jpg",
        "gallery_urls": [
            "/posters/howrah-twilight-jazz.jpg",
            "/posters/sufi-night-live.jpg",
        ],
        "featured": False,
        "trending": False,
        "status": "approved",
        "tiers": [
            ("VIP", 2499, 22),
            ("Premium", 1499, 28),
            ("Standard", 899, 32),
            ("Economy", 599, 32),
        ],
    },
    {
        "title": "The Midnight Monsoon Play",
        "artist": "Natakghar Repertory",
        "category": "Theatre",
        "city": "Mumbai",
        "venue": "Prithvi Theatre, Juhu",
        "days_ahead": 19,
        "hour": 19,
        "minute": 0,
        "description": (
            "A gripping contemporary stage drama set inside a colonial bookstore during "
            "a cyclone, featuring live Foley sound design."
        ),
        "poster_url": "/posters/midnight-monsoon-play.jpg",
        "gallery_urls": [
            "/posters/midnight-monsoon-play.jpg",
            "/hero/hero.jpg",
        ],
        "featured": False,
        "trending": False,
        "status": "approved",
        "tiers": [
            ("VIP", 1499, 22),
            ("Premium", 999, 28),
            ("Standard", 599, 32),
            ("Economy", 399, 32),
        ],
    },
    {
        "title": "Analog Photography & Cyanotype Workshop",
        "artist": "Rhea Deshmukh Studio",
        "category": "Workshops",
        "city": "Mumbai",
        "venue": "Kala Ghoda Arts Loft",
        "days_ahead": 12,
        "hour": 11,
        "minute": 0,
        "description": (
            "Hands-on 3-hour analog film photography, darkroom exposure, and cyanotype blueprint workshop. "
            "All archival cotton paper, botanicals, and chemicals included."
        ),
        "poster_url": "/posters/analog-cyanotype-lab.jpg",
        "gallery_urls": [
            "/posters/analog-cyanotype-lab.jpg",
            "/posters/cultural-heritage-fest.jpg",
        ],
        "featured": False,
        "trending": False,
        "status": "approved",
        "tiers": [
            ("VIP", 2400, 12),
            ("Premium", 1850, 18),
            ("Standard", 1250, 24),
        ],
    },
    {
        "title": "BollySynth Midnight Rooftop",
        "artist": "DJ Kavya & Live Percussionists",
        "category": "Nightlife",
        "city": "Mumbai",
        "venue": "Lower Parel Skydeck",
        "days_ahead": 35,
        "hour": 21,
        "minute": 30,
        "description": (
            "Retro 90s grooves reimagined with live dholak, synth arpeggios, and "
            "panoramic Mumbai skyline views. Pending admin curation."
        ),
        "poster_url": "/posters/bollysynth-rooftop.jpg",
        "gallery_urls": [
            "/posters/bollysynth-rooftop.jpg",
            "/posters/neon-monsoon.jpg",
        ],
        "featured": False,
        "trending": False,
        "status": "pending",
        "tiers": [
            ("VIP", 3500, 22),
            ("Premium", 2200, 28),
            ("Standard", 1200, 32),
        ],
    },
    {
        "title": "IndiPop Unplugged: Monsoon Diaries",
        "artist": "Vikramaditya & Tara",
        "category": "Concerts",
        "city": "Bengaluru",
        "venue": "Manpho Convention Arena",
        "days_ahead": 28,
        "hour": 19,
        "minute": 30,
        "description": (
            "Full-band acoustic & electric arena showcase featuring chart-topping "
            "Hindi indie anthems and unreleased album previews."
        ),
        "poster_url": "/posters/indipop-unplugged.jpg",
        "gallery_urls": [
            "/posters/indipop-unplugged.jpg",
            "/hero/hero.jpg",
        ],
        "featured": True,
        "trending": False,
        "status": "approved",
        "tiers": [
            ("VIP", 4499, 22),
            ("Premium", 2499, 28),
            ("Standard", 1399, 32),
            ("Economy", 899, 32),
        ],
    },
]


def seed_database(reset: bool = False, seed_sample_bookings: bool = True):
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns()
    db = Sessionlocal()

    try:
        if reset:
            db.query(BookingTicket).delete()
            db.query(Payment).delete()
            db.query(VenueSeat).delete()
            db.query(VenueLayout).delete()
            db.query(Booking).delete()
            db.query(TicketType).delete()
            db.query(Event).delete()
            db.query(User).delete()
            db.commit()

        # Ensure demo users exist
        def ensure_user(name: str, email: str, password: str, role: str) -> User:
            u = db.query(User).filter(User.email == email).first()
            if not u:
                u = User(
                    name=name,
                    email=email,
                    password_hash=hash_password(password),
                    role=role,
                )
                db.add(u)
                db.flush()
            return u

        org = ensure_user("Demo Organizer", "org@demo.com", os.getenv("DEMO_ORGANIZER_PASSWORD", "organizer123"), "organizer")
        legacy_cust = db.query(User).filter(User.email == "ananya@evently.in").first()
        if legacy_cust and not db.query(User).filter(User.email == "aparna@evently.com").first():
            legacy_cust.name = "Aparna"
            legacy_cust.email = "aparna@evently.com"
            db.flush()
        customer = ensure_user("Aparna", "aparna@evently.com", os.getenv("DEMO_CUSTOMER_PASSWORD", "demo1234"), "customer")
        other_customer = ensure_user("Siddharth Rao", "siddharth@evently.in", os.getenv("DEMO_CUSTOMER_PASSWORD", "demo1234"), "customer")

        # Provision administrator only via explicit environment variables (ADMIN_EMAIL + ADMIN_PASSWORD);
        # keep admin out of default public demo seeding.
        try:
            ensure_env_admin(db)
        except ValueError:
            pass
        db.commit()

        # Remove leftover invalid test event ("https://posterurl") if present and unbooked
        bad_ev = db.query(Event).filter(Event.poster_url == "https://posterurl").first()
        if bad_ev:
            has_bookings = db.query(Booking).filter(Booking.event_id == bad_ev.id).count() > 0
            if not has_bookings:
                db.query(VenueSeat).filter(VenueSeat.event_id == bad_ev.id).delete()
                db.query(VenueLayout).filter(VenueLayout.event_id == bad_ev.id).delete()
                db.query(TicketType).filter(TicketType.event_id == bad_ev.id).delete()
                db.delete(bad_ev)
                db.commit()

        existing_events = db.query(Event).all()
        existing_by_title = {e.title.lower(): e for e in existing_events}

        # Upgrade any legacy seeded events that had missing poster_url, old artist name, or past dates
        legacy_title_map = {
            "aarav sen: indie nights (demo concert)": SAMPLE_EVENTS[0],
            "arijit singh: soulful melodies live (demo concert)": SAMPLE_EVENTS[0],
            "sufi night live": SAMPLE_EVENTS[0],
            "laugh riot": SAMPLE_EVENTS[1],
            "winter music fest": SAMPLE_EVENTS[2],
            "street food carnival": SAMPLE_EVENTS[3],
            "ai & cloud summit": SAMPLE_EVENTS[4],
            "premier cricket night": SAMPLE_EVENTS[5],
        }
        for ev in existing_events:
            spec = legacy_title_map.get(ev.title.lower())
            if spec:
                ev.title = spec["title"]
                ev.artist = spec["artist"]
                ev.category = spec["category"]
                ev.city = spec["city"]
                ev.venue = spec["venue"]
                ev.event_date = _future(spec["days_ahead"], spec["hour"], spec["minute"])
                ev.description = spec["description"]
                ev.poster_url = spec["poster_url"]
                ev.gallery_urls = json.dumps(spec["gallery_urls"])
                ev.featured = spec["featured"]
                ev.trending = spec["trending"]
                existing_by_title[ev.title.lower()] = ev
        db.commit()

        # Insert any missing curated sample events
        created_events = []
        for spec in SAMPLE_EVENTS:
            if spec["title"].lower() in existing_by_title:
                ev = existing_by_title[spec["title"].lower()]
            else:
                ev = Event(
                    organizer_id=org.id,
                    title=spec["title"],
                    artist=spec["artist"],
                    category=spec["category"],
                    city=spec["city"],
                    venue=spec["venue"],
                    event_date=_future(spec["days_ahead"], spec["hour"], spec["minute"]),
                    description=spec["description"],
                    poster_url=spec["poster_url"],
                    gallery_urls=json.dumps(spec["gallery_urls"]),
                    featured=spec["featured"],
                    trending=spec["trending"],
                    status=spec["status"],
                )
                db.add(ev)
                db.flush()
                for tier_name, price, qty in spec["tiers"]:
                    db.add(
                        TicketType(
                            event_id=ev.id,
                            name=tier_name,
                            price=price,
                            total_quantity=qty,
                            available_quantity=qty,
                        )
                    )
                db.commit()
                db.refresh(ev)
                created_events.append(ev)

            # Ensure venue layout exists for every event
            seat_service.generate_venue_layout_for_event(db, ev, pre_block_seats=True)

        # Create realistic sample bookings if no bookings exist yet so seats show booked/held states & My Tickets works
        if seed_sample_bookings and db.query(Booking).count() == 0:
            sufi_ev = db.query(Event).filter(Event.title == "Sufi Night Live: Echoes of Maati").first()
            comedy_ev = db.query(Event).filter(Event.title == "Laugh Riot: Chai, Chaos & Punchlines").first()

            if sufi_ev:
                prem_seats = (
                    db.query(VenueSeat)
                    .filter(
                        VenueSeat.event_id == sufi_ev.id,
                        VenueSeat.section == "Premium",
                        VenueSeat.status == "available",
                    )
                    .order_by(VenueSeat.row_label, VenueSeat.seat_number)
                    .limit(2)
                    .all()
                )
                if prem_seats:
                    subtotal = sum(s.price for s in prem_seats)
                    fee = round(subtotal * 0.04)
                    b1 = Booking(
                        user_id=customer.id,
                        event_id=sufi_ev.id,
                        quantity=len(prem_seats),
                        subtotal_amount=subtotal,
                        convenience_fee=fee,
                        total_amount=subtotal + fee,
                        status="confirmed",
                        booking_mode="seats",
                        attendee_name=customer.name,
                        attendee_email=customer.email,
                        attendee_phone="+91 98765 43210",
                        payment_method="UPI",
                    )
                    db.add(b1)
                    db.flush()
                    db.add(
                        Payment(
                            booking_id=b1.id,
                            amount=b1.total_amount,
                            status="success",
                            payment_method="UPI",
                            payment_mode="demo",
                            is_demo=True,
                            transaction_ref=f"DEMO-{secrets.token_hex(5).upper()}",
                        )
                    )
                    for idx, s in enumerate(prem_seats):
                        s.status = "booked"
                        s.booking_id = b1.id
                        tt = db.get(TicketType, s.ticket_type_id)
                        if tt and tt.available_quantity > 0:
                            tt.available_quantity -= 1
                        code = "EVT-5001-C7K9" if idx == 0 else f"EVT-{secrets.token_hex(4).upper()}"
                        db.add(
                            BookingTicket(
                                booking_id=b1.id,
                                ticket_type_id=s.ticket_type_id,
                                venue_seat_id=s.id,
                                seat_label=s.seat_code,
                                section_name=s.section,
                                row_label=s.row_label,
                                seat_number=s.seat_number,
                                price=s.price,
                                ticket_code=code,
                            )
                        )

                # Also mark 2 VIP seats booked by Siddharth and 2 seats temporarily held so legend colors are immediately showcased
                vip_seats = (
                    db.query(VenueSeat)
                    .filter(
                        VenueSeat.event_id == sufi_ev.id,
                        VenueSeat.section == "VIP",
                        VenueSeat.status == "available",
                    )
                    .order_by(VenueSeat.row_label, VenueSeat.seat_number)
                    .limit(4)
                    .all()
                )
                if len(vip_seats) >= 2:
                    b2_seats = vip_seats[:2]
                    sub2 = sum(s.price for s in b2_seats)
                    fee2 = round(sub2 * 0.04)
                    b2 = Booking(
                        user_id=other_customer.id,
                        event_id=sufi_ev.id,
                        quantity=len(b2_seats),
                        subtotal_amount=sub2,
                        convenience_fee=fee2,
                        total_amount=sub2 + fee2,
                        status="confirmed",
                        booking_mode="seats",
                        attendee_name=other_customer.name,
                        attendee_email=other_customer.email,
                        payment_method="Card",
                    )
                    db.add(b2)
                    db.flush()
                    db.add(
                        Payment(
                            booking_id=b2.id,
                            amount=b2.total_amount,
                            status="success",
                            payment_method="Card",
                            payment_mode="demo",
                            is_demo=True,
                            transaction_ref=f"DEMO-{secrets.token_hex(5).upper()}",
                        )
                    )
                    for s in b2_seats:
                        s.status = "booked"
                        s.booking_id = b2.id
                        tt = db.get(TicketType, s.ticket_type_id)
                        if tt and tt.available_quantity > 0:
                            tt.available_quantity -= 1
                        db.add(
                            BookingTicket(
                                booking_id=b2.id,
                                ticket_type_id=s.ticket_type_id,
                                venue_seat_id=s.id,
                                seat_label=s.seat_code,
                                section_name=s.section,
                                row_label=s.row_label,
                                seat_number=s.seat_number,
                                price=s.price,
                                ticket_code=f"EVT-{secrets.token_hex(4).upper()}",
                            )
                        )

            if comedy_ev:
                std_seats = (
                    db.query(VenueSeat)
                    .filter(
                        VenueSeat.event_id == comedy_ev.id,
                        VenueSeat.status == "available",
                    )
                    .limit(2)
                    .all()
                )
                for s in std_seats:
                    s.status = "booked"
                    tt = db.get(TicketType, s.ticket_type_id)
                    if tt and tt.available_quantity > 0:
                        tt.available_quantity -= 1

            db.commit()

        print("Database seeded and upgraded successfully.")
    finally:
        db.close()


def sync_featured_demo_event() -> None:
    """
    Ensure the signature featured Arijit Singh demo concert stays present,
    approved, featured, and upcoming even on pre-seeded databases.
    """
    spec = SAMPLE_EVENTS[0]
    db = Sessionlocal()
    try:
        ev = (
            db.query(Event)
            .filter(
                or_(
                    Event.title.ilike("%arijit singh%"),
                    Event.artist.ilike("%arijit singh%"),
                    Event.title.ilike("Aarav Sen: Indie Nights%"),
                )
            )
            .order_by(Event.id)
            .first()
        )
        min_upcoming = datetime.now() + timedelta(hours=12)
        if ev:
            ev.title = spec["title"]
            ev.artist = spec["artist"]
            ev.category = spec["category"]
            ev.city = spec["city"]
            ev.venue = spec["venue"]
            ev.description = spec["description"]
            ev.poster_url = spec["poster_url"]
            ev.gallery_urls = json.dumps(spec["gallery_urls"])
            ev.featured = True
            ev.trending = True
            ev.status = "approved"
            if not ev.event_date or ev.event_date < min_upcoming:
                ev.event_date = _future(spec["days_ahead"], spec["hour"], spec["minute"])
            db.commit()
            return

        org = db.query(User).filter(User.email == "org@demo.com").first()
        if not org:
            org = db.query(User).filter(User.role == "organizer").order_by(User.id).first()
        if not org:
            return

        ev = Event(
            organizer_id=org.id,
            title=spec["title"],
            artist=spec["artist"],
            category=spec["category"],
            city=spec["city"],
            venue=spec["venue"],
            event_date=_future(spec["days_ahead"], spec["hour"], spec["minute"]),
            description=spec["description"],
            poster_url=spec["poster_url"],
            gallery_urls=json.dumps(spec["gallery_urls"]),
            featured=True,
            trending=True,
            status="approved",
        )
        db.add(ev)
        db.flush()
        for tier_name, price, qty in spec["tiers"]:
            db.add(
                TicketType(
                    event_id=ev.id,
                    name=tier_name,
                    price=price,
                    total_quantity=qty,
                    available_quantity=qty,
                )
            )
        db.commit()
        db.refresh(ev)
        seat_service.generate_venue_layout_for_event(db, ev, pre_block_seats=True)
    finally:
        db.close()


if __name__ == "__main__":
    reset_flag = "--reset" in sys.argv
    seed_database(reset=reset_flag)
