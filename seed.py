from datetime import datetime
from database import Sessionlocal, engine, Base
from models.user import User
from models.event import Event, TicketType
from security import hash_password

Base.metadata.create_all(bind=engine)
db = Sessionlocal()

if db.query(Event).count() == 0:
    org = User(name="Demo Organizer", email="org@demo.com",
            password_hash=hash_password("organizer123"), role="organizer")
    admin = User(name="Demo Admin", email="admin@demo.com",
            password_hash=hash_password("admin1234"), role="admin")
    db.add(org)
    db.add(admin)
    db.flush()

    samples = [
        ("Sufi Night Live", "Demo Artist 1", "Music", "Kolkata", "Netaji Indoor Stadium", datetime(2026, 12, 20, 19, 0)),
        ("Laugh Riot", "Demo Comedian", "Comedy", "Mumbai", "NCPA Auditorium", datetime(2026, 12, 15, 20, 0)),
        ("Winter Music Fest", "Various Artists", "Festival", "Delhi", "Jawaharlal Nehru Stadium", datetime(2026, 12, 28, 16, 0)),
        ("Street Food Carnival", None, "Food", "Kolkata", "Science City Grounds", datetime(2026, 12, 12, 12, 0)),
        ("AI & Cloud Summit", None, "Conference", "Bengaluru", "Palace Grounds", datetime(2027, 1, 10, 9, 30)),
        ("Premier Cricket Night", None, "Sports", "Kolkata", "Eden Gardens", datetime(2027, 1, 5, 18, 0)),
    ]

    for title, artist, cat, city, venue, when in samples:
        ev = Event(organizer_id=org.id, title=title, artist=artist,category=cat, city=city, venue=venue, event_date=when,description=f"{title} in {city}.", status="approved")

        db.add(ev)
        db.flush()
        for name, price, qty in [("General", 999, 100), ("Premium", 1999, 50), ("VIP", 3999, 20)]:
            db.add(TicketType(event_id=ev.id, name=name, price=price,
                              total_quantity=qty, available_quantity=qty))
    db.commit()
    print("Sample data added")
else:
    print("Data already exists")
db.close()