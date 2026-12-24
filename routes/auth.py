import os
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from database import get_db
from deps import get_current_user
from models.user import User
from security import create_access_token, hash_password, verify_password
from services.admin_provisioning import ensure_env_admin
import schemas

router = APIRouter(prefix="/auth", tags=["Auth"])

DEMO_ROLE_EMAILS = {
    "customer": "aparna@evently.com",
    "organizer": "org@demo.com",
    "admin": "admin@demo.com",
}


@router.post("/signup", response_model=schemas.TokenOut, status_code=201)
def signup(data: schemas.SignupIn, db: Session = Depends(get_db)):
    email = data.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Never allow self-registration as admin
    safe_role = data.role if data.role in ("customer", "organizer") else "customer"
    user = User(
        name=data.name.strip(),
        email=email,
        password_hash=hash_password(data.password),
        role=safe_role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role)
    return schemas.TokenOut(access_token=token, user=schemas.UserOut.model_validate(user))


@router.post("/login", response_model=schemas.TokenOut)
def login(
    form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
):
    email = form.username.strip().lower()
    env_admin_email = os.getenv("ADMIN_EMAIL", "").strip().strip('"').strip("'").lower()
    if env_admin_email and email == env_admin_email:
        try:
            ensure_env_admin(db)
        except ValueError:
            pass
    user = db.query(User).filter(User.email == email).first()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="No account found for this email. Please create an account first.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not verify_password(form.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Incorrect password. Please try again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user.id, user.role)
    return schemas.TokenOut(access_token=token, user=schemas.UserOut.model_validate(user))


@router.post("/admin/login", response_model=schemas.TokenOut)
def admin_login(
    form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
):
    email = form.username.strip().lower()
    env_admin_email = os.getenv("ADMIN_EMAIL", "").strip().strip('"').strip("'").lower()
    if env_admin_email and email == env_admin_email:
        try:
            ensure_env_admin(db)
        except ValueError:
            pass
    user = db.query(User).filter(User.email == email).first()

    if not user or not verify_password(form.password, user.password_hash):
        raise HTTPException(
            status_code=401,
            detail="Invalid administrator email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Administrator privileges are required to sign in to the Admin Portal.",
        )

    token = create_access_token(user.id, user.role)
    return schemas.TokenOut(access_token=token, user=schemas.UserOut.model_validate(user))


@router.post("/demo-login", response_model=schemas.TokenOut)
def demo_login(data: schemas.DemoLoginIn, db: Session = Depends(get_db)):
    is_prod = os.getenv("ENV", "development").strip().lower() == "production"
    demo_env = os.getenv("ENABLE_DEMO_AUTH")
    if demo_env is not None:
        demo_enabled = demo_env.strip().lower() == "true"
    else:
        demo_enabled = not is_prod
    if not demo_enabled:
        raise HTTPException(status_code=403, detail="Demo login is disabled in this environment")

    if data.role == "admin" and os.getenv("ENABLE_DEMO_ADMIN", "false").strip().lower() != "true":
        raise HTTPException(status_code=403, detail="Demo login for admin is disabled; please use the private Admin Portal")

    target_email = DEMO_ROLE_EMAILS.get(data.role)
    user = db.query(User).filter(User.email == target_email).first()
    if not user and data.role == "admin":
        user = db.query(User).filter(User.role == "admin").order_by(User.id).first()
    if not user:
        raise HTTPException(status_code=404, detail=f"Demo {data.role} account is not seeded")

    token = create_access_token(user.id, user.role)
    return schemas.TokenOut(access_token=token, user=schemas.UserOut.model_validate(user))


@router.get("/me", response_model=schemas.UserOut)
def me(user: User = Depends(get_current_user)):
    return user
