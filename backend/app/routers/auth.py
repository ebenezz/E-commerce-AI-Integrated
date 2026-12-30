from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from typing import Annotated, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.db.database import get_db
from app.db.models import Notification, PasswordResetOTP, User, UserRole
from app.services.email_service import is_smtp_configured, send_password_reset_otp_email
from app.schemas.schemas import TokenResponse, UserLogin, UserOut, UserRegister

router = APIRouter(prefix="/api/auth", tags=["auth"])


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    store_name: Optional[str] = Field(default=None, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=6, max_length=100)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=6, max_length=100)


def _hash_otp(otp: str) -> str:
    secret = get_settings().JWT_SECRET.encode("utf-8")
    return hmac.new(secret, otp.strip().encode("utf-8"), hashlib.sha256).hexdigest()


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Annotated[Session, Depends(get_db)]):
    if payload.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin accounts cannot be self-registered",
        )
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered",
        )

    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role=payload.role,
        store_name=payload.store_name if payload.role == UserRole.SELLER else None,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    welcome = Notification(
        user_id=user.id,
        title="Welcome to ShopAI",
        body=f"Your {user.role.value} account is ready.",
    )
    db.add(welcome)
    db.commit()

    token = create_access_token(user.id, user.role.value)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Annotated[Session, Depends(get_db)]):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated",
        )
    token = create_access_token(user.id, user.role.value)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: Annotated[User, Depends(get_current_user)]):
    return UserOut.model_validate(current_user)


@router.patch("/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    setattr(current_user, "full_name", payload.full_name.strip())
    if current_user.role == UserRole.SELLER and payload.store_name is not None:
        setattr(current_user, "store_name", payload.store_name.strip() or None)
    db.commit()
    db.refresh(current_user)
    return UserOut.model_validate(current_user)


@router.post(
    "/change-password",
    responses={400: {"description": "Current password is incorrect"}},
)
def change_password(
    payload: ChangePasswordRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
):
    if not verify_password(payload.current_password, str(current_user.password_hash)):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    setattr(current_user, "password_hash", hash_password(payload.new_password))
    db.add(
        Notification(
            user_id=current_user.id,
            title="Password Updated",
            body="Your account password was changed successfully.",
        )
    )
    db.commit()
    return {"ok": True}


@router.post("/forgot-password")
def forgot_password(
    payload: ForgotPasswordRequest,
    background_tasks: BackgroundTasks,
    db: Annotated[Session, Depends(get_db)],
):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user:
        return {
            "ok": True,
            "message": "If an account exists for that email, a 6-digit verification code has been sent.",
        }

    # Invalidate any previous unused OTPs for this user
    db.query(PasswordResetOTP).filter(
        PasswordResetOTP.user_id == user.id,
        PasswordResetOTP.used == False,  # noqa: E712
    ).update({"used": True})

    otp = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(minutes=10)
    db.add(
        PasswordResetOTP(
            user_id=user.id,
            otp_hash=_hash_otp(otp),
            expires_at=expires_at,
        )
    )
    db.commit()

    if is_smtp_configured():
        background_tasks.add_task(
            send_password_reset_otp_email,
            str(user.email),
            str(user.full_name),
            otp,
        )
        return {
            "ok": True,
            "message": "If an account exists for that email, a 6-digit verification code has been sent (valid for 10 minutes).",
        }

    return {
        "ok": True,
        "message": "Demo mode: 6-digit verification code generated (valid for 10 minutes).",
        "demo_otp": otp,
    }


@router.post(
    "/reset-password",
    responses={400: {"description": "Invalid or expired verification code"}},
)
def reset_password(
    payload: ResetPasswordRequest,
    db: Annotated[Session, Depends(get_db)],
):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    record = (
        db.query(PasswordResetOTP)
        .filter(
            PasswordResetOTP.user_id == user.id,
            PasswordResetOTP.used == False,  # noqa: E712
        )
        .order_by(PasswordResetOTP.created_at.desc())
        .first()
    )
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    if not record or record.expires_at < now_utc:
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    if int(record.attempts) >= 5:
        setattr(record, "used", True)
        db.commit()
        raise HTTPException(status_code=400, detail="Too many incorrect attempts. Please request a new code.")

    if not hmac.compare_digest(_hash_otp(payload.otp), str(record.otp_hash)):
        setattr(record, "attempts", int(record.attempts) + 1)
        db.commit()
        raise HTTPException(status_code=400, detail="Invalid or expired verification code")

    setattr(record, "used", True)
    setattr(user, "password_hash", hash_password(payload.new_password))
    db.add(
        Notification(
            user_id=user.id,
            title="Password Reset",
            body="Your password was reset successfully.",
        )
    )
    db.commit()
    return {"ok": True}
