import json
from sqlalchemy import text
from sqlalchemy.orm import Session
from database import engine

# Category -> curated local poster mapping used as safe defaults
CATEGORY_POSTER_DEFAULTS = {
    "concerts": "/posters/sufi-night-live.jpg",
    "music": "/posters/sufi-night-live.jpg",
    "concert": "/posters/sufi-night-live.jpg",
    "comedy": "/posters/chai-chaos-punchlines.jpg",
    "theatre": "/posters/midnight-monsoon-play.jpg",
    "workshops": "/posters/analog-cyanotype-lab.jpg",
    "nightlife": "/posters/neon-monsoon.jpg",
    "festivals": "/posters/deccan-sound-fest.jpg",
    "festival": "/posters/deccan-sound-fest.jpg",
    "food": "/posters/street-food-carnival.jpg",
    "cultural": "/posters/cultural-heritage-fest.jpg",
    "conference": "/posters/ai-cloud-summit.jpg",
    "sports": "/posters/premier-cricket-night.jpg",
}


def default_poster_for_category(category: str | None) -> str:
    if not category:
        return "/posters/sufi-night-live.jpg"
    return CATEGORY_POSTER_DEFAULTS.get(category.strip().lower(), "/posters/sufi-night-live.jpg")


def default_gallery_for_event(poster_url: str, category: str | None) -> list[str]:
    cat_default = default_poster_for_category(category)
    pool = [
        poster_url or cat_default,
        "/hero/hero.jpg",
        cat_default,
    ]
    # Deduplicate while preserving order
    seen = set()
    out = []
    for url in pool:
        if url and url not in seen:
            seen.add(url)
            out.append(url)
    return out


def ensure_database_schema():
    """Safely add newly introduced columns on both SQLite and PostgreSQL without data loss."""
    migrations = {
        "events": [
            ("gallery_urls", "TEXT DEFAULT '[]'"),
            ("featured", "BOOLEAN DEFAULT 0"),
            ("trending", "BOOLEAN DEFAULT 0"),
            ("rejection_reason", "TEXT"),
        ],
        "bookings": [
            ("subtotal_amount", "INTEGER DEFAULT 0"),
            ("convenience_fee", "INTEGER DEFAULT 0"),
            ("quantity", "INTEGER DEFAULT 1"),
            ("booking_mode", "VARCHAR DEFAULT 'quick'"),
            ("attendee_name", "VARCHAR"),
            ("attendee_email", "VARCHAR"),
            ("attendee_phone", "VARCHAR"),
            ("payment_method", "VARCHAR DEFAULT 'UPI'"),
            ("idempotency_key", "VARCHAR"),
        ],
        "payments": [
            ("payment_method", "VARCHAR DEFAULT 'UPI'"),
            ("payment_mode", "VARCHAR DEFAULT 'demo'"),
            ("is_demo", "BOOLEAN DEFAULT 1"),
        ],
        "booking_tickets": [
            ("venue_seat_id", "INTEGER"),
            ("seat_label", "VARCHAR"),
            ("section_name", "VARCHAR"),
            ("row_label", "VARCHAR"),
            ("seat_number", "INTEGER"),
            ("price", "INTEGER DEFAULT 0"),
        ],
    }

    dialect = engine.dialect.name
    if dialect == "sqlite":
        with engine.begin() as conn:
            for table, cols in migrations.items():
                existing = {
                    row[1]
                    for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
                }
                for col_name, col_def in cols:
                    if col_name not in existing:
                        conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}"))
    elif dialect == "postgresql":
        pg_migrations = {
            "events": [
                ("gallery_urls", "TEXT DEFAULT '[]'"),
                ("featured", "BOOLEAN DEFAULT FALSE"),
                ("trending", "BOOLEAN DEFAULT FALSE"),
                ("rejection_reason", "TEXT"),
            ],
            "bookings": [
                ("subtotal_amount", "INTEGER DEFAULT 0"),
                ("convenience_fee", "INTEGER DEFAULT 0"),
                ("quantity", "INTEGER DEFAULT 1"),
                ("booking_mode", "VARCHAR DEFAULT 'quick'"),
                ("attendee_name", "VARCHAR"),
                ("attendee_email", "VARCHAR"),
                ("attendee_phone", "VARCHAR"),
                ("payment_method", "VARCHAR DEFAULT 'UPI'"),
                ("idempotency_key", "VARCHAR"),
            ],
            "payments": [
                ("payment_method", "VARCHAR DEFAULT 'UPI'"),
                ("payment_mode", "VARCHAR DEFAULT 'demo'"),
                ("is_demo", "BOOLEAN DEFAULT TRUE"),
            ],
            "booking_tickets": [
                ("venue_seat_id", "INTEGER"),
                ("seat_label", "VARCHAR"),
                ("section_name", "VARCHAR"),
                ("row_label", "VARCHAR"),
                ("seat_number", "INTEGER"),
                ("price", "INTEGER DEFAULT 0"),
            ],
        }
        with engine.begin() as conn:
            for table, cols in pg_migrations.items():
                for col_name, col_def in cols:
                    conn.execute(
                        text(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col_name} {col_def}")
                    )


def ensure_sqlite_columns():
    """Backwards-compatible alias that safely migrates both SQLite and PostgreSQL columns."""
    ensure_database_schema()
