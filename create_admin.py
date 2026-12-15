"""
Secure Administrator Provisioning CLI
-----------------------------------
Create or rotate an Evently administrator account without storing credentials in code.

Usage:
  python create_admin.py --email admin@yourdomain.com --name "Evently Admin"
  (Prompts securely for password if --password is omitted)
"""
import argparse
import getpass
import sys
from database import Base, Sessionlocal, engine
from models import booking, event, seat, tickets, user  # noqa: F401
from services.admin_provisioning import provision_admin_user
from services.db_init import ensure_sqlite_columns


def main() -> int:
    parser = argparse.ArgumentParser(description="Provision an Evently administrator account.")
    parser.add_argument("--email", required=True, help="Administrator email address")
    parser.add_argument("--name", default="Platform Administrator", help="Administrator display name")
    parser.add_argument("--password", help="Administrator password (optional; interactive prompt if omitted)")
    parser.add_argument(
        "--update",
        action="store_true",
        help="Promote an existing user to admin and rotate their password if the email already exists",
    )
    args = parser.parse_args()

    password = args.password
    if not password:
        password = getpass.getpass("Enter administrator password (min 10 chars): ")
        confirm = getpass.getpass("Confirm administrator password: ")
        if password != confirm:
            print("Error: Passwords do not match.", file=sys.stderr)
            return 1

    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns()

    db = Sessionlocal()
    try:
        admin, outcome = provision_admin_user(
            db,
            email=args.email,
            password=password,
            name=args.name,
            update_existing=args.update,
        )
        print(f"Administrator account {outcome}: {admin.email} (role={admin.role})")
        return 0
    except ValueError as exc:
        print(f"Validation error: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
