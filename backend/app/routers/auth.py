from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
import jwt
from app.config import settings
from app.database import get_db
from app.models import User
from app.schemas import (
    StudentRegisterRequest,
    MentorApplyRequest,
    LoginRequest,
    AuthResponse,
    RegisterResponse,
    UserOut,
)
from app.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_email_verification_token,
    decode_token,
)
from app.dependencies import get_current_user
from app.services.email_service import send_verification_email

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register/student", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register_student(payload: StudentRegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=400, detail="An account with this email already exists")

    user = User(
        name=payload.name.strip(),
        email=payload.email.lower(),
        phone=payload.phone.strip(),
        country_of_residence=payload.country_of_residence.strip(),
        password_hash=hash_password(payload.password),
        role="student",
        is_verified=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_email_verification_token(user.id, user.email)
    verify_link = f"{settings.FRONTEND_URL}/verify-email?token={token}"
    send_verification_email(user.email, user.name, verify_link)

    return RegisterResponse(
        message="Student registered! Please check your email to verify your account.",
        user=user,
        dev_verification_link=verify_link if not settings.BREVO_API_KEY else None,
    )


@router.post("/register/mentor", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def apply_mentor(payload: MentorApplyRequest, db: Session = Depends(get_db)):
    email = payload.institutional_email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="An account with this institutional email already exists")

    user = User(
        name=payload.name.strip(),
        email=email,
        institutional_email=email,
        university=payload.university.strip(),
        program=payload.program.strip(),
        graduation_year=payload.graduation_year,
        password_hash=hash_password(payload.password),
        role="mentor",
        mentor_status="pending",
        is_verified=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_email_verification_token(user.id, user.email)
    verify_link = f"{settings.FRONTEND_URL}/verify-email?token={token}"
    send_verification_email(user.email, user.name, verify_link)

    return RegisterResponse(
        message="Mentor application submitted! Verify your institutional email and wait for admin approval.",
        user=user,
        dev_verification_link=verify_link if not settings.BREVO_API_KEY else None,
    )


@router.get("/verify-email")
def verify_email(token: str, db: Session = Depends(get_db)):
    try:
        payload = decode_token(token)
        if payload.get("type") != "email_verify":
            raise HTTPException(status_code=400, detail="Invalid verification token")
        user_id = int(payload.get("sub"))
    except (jwt.PyJWTError, ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Verification link is invalid or has expired")

    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.is_verified:
        return {"message": "Email is already verified. You can log in now."}

    user.is_verified = True
    db.commit()

    if user.role == "mentor" and user.mentor_status != "approved":
        return {"message": "Email verified! Your mentor account is awaiting admin approval."}
    return {"message": "Email verified successfully! You can now log in."}


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    if not user.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email address before logging in.",
        )

    if user.role == "mentor":
        if user.mentor_status == "pending":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your mentor application is still pending admin approval.",
            )
        if user.mentor_status == "rejected":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Your mentor application was rejected. {user.mentor_review_note or ''}".strip(),
            )

    access_token = create_access_token(user.id, user.role)
    return AuthResponse(access_token=access_token, user=user)


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user
