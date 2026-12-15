import os
import re
from sqlalchemy.orm import Session
from models.user import User
from security import hash_password

WEAK_ADMIN_PASSWORDS = {
    "admin1234",
    "admin123",
    "password",
    "password123",
    "12345678",
    "changeme",
    "evently123",
}


def validate_admin_password(password: str) -> None:
    if not password or len(password) < 10:
        raise ValueError("Admin password must be at least 10 characters long.")
    if password.strip().lower() in WEAK_ADMIN_PASSWORDS:
        raise ValueError("Refusing to provision an admin account with a common weak password.")
    has_letter = bool(re.search(r"[A-Za-z]", password))
    has_digit_or_sym = bool(re.search(r"[0-9!@#$%^&*(),.?\":{}|<>_\-+=]", password))
    if not (has_letter and has_digit_or_sym):
        raise ValueError("Admin password must include letters and at least one number or symbol.")


def provision_admin_user(
    db: Session,
    *,
    email: str,
    password: str,
    name: str = "Platform Administrator",
    update_existing: bool = False,
) -> tuple[User, str]:
    """
    Create (or optionally upgrade/rotate) an administrator account securely.
    Never exposes or hardcodes a default admin password.
    """
    clean_email = (email or "").strip().lower()
    if "@" not in clean_email or len(clean_email) < 5:
        raise ValueError("A valid administrator email address is required.")

    validate_admin_password(password)

    existing = db.query(User).filter(User.email == clean_email).first()
    if existing:
        if not update_existing:
            return existing, "exists"
        existing.name = (name or existing.name).strip()
        existing.role = "admin"
        existing.password_hash = hash_password(password)
        db.commit()
        db.refresh(existing)
        return existing, "updated"

    admin = User(
        name=(name or "Platform Administrator").strip(),
        email=clean_email,
        password_hash=hash_password(password),
        role="admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin, "created"


def ensure_env_admin(db: Session) -> User | None:
    """
    Provisions an admin from ADMIN_EMAIL + ADMIN_PASSWORD environment variables
    when configured (recommended for production deployments).
    """
    admin_email = os.getenv("ADMIN_EMAIL", "").strip().lower()
    admin_password = os.getenv("ADMIN_PASSWORD", "")
    admin_name = os.getenv("ADMIN_NAME", "Platform Administrator").strip()
    if not admin_email or not admin_password:
        return None
    admin, _ = provision_admin_user(
        db,
        email=admin_email,
        password=admin_password,
        name=admin_name,
        update_existing=False,
    )
    return admin
