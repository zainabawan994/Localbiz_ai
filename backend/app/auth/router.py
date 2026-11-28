from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.auth.models import User
from app.auth.schemas import RegisterRequest, LoginRequest, AuthResponse, UserResponse
from app.auth.dependencies import get_current_user
from app.config import get_settings
from supabase import create_client

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _get_supabase():
    s = get_settings()
    return create_client(s.supabase_url, s.supabase_key)


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, db: AsyncSession = Depends(get_db)):
    sb = _get_supabase()
    try:
        auth_resp = sb.auth.sign_up({"email": body.email, "password": body.password})
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

    sb_user = auth_resp.user
    if not sb_user:
        raise HTTPException(status_code=400, detail="Registration failed")

    user = User(
        email=body.email,
        full_name=body.full_name,
        role="owner",
        supabase_uid=sb_user.id,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = auth_resp.session.access_token if auth_resp.session else ""
    return AuthResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=AuthResponse)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    sb = _get_supabase()
    try:
        auth_resp = sb.auth.sign_in_with_password({"email": body.email, "password": body.password})
    except Exception as e:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    sb_user = auth_resp.user
    if not sb_user:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    from sqlalchemy import select
    result = await db.execute(select(User).where(User.supabase_uid == sb_user.id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=401, detail="User not found in system")

    return AuthResponse(
        access_token=auth_resp.session.access_token,
        user=UserResponse.model_validate(user),
    )


@router.get("/me", response_model=UserResponse)
async def me(user: User = Depends(get_current_user)):
    return UserResponse.model_validate(user)
