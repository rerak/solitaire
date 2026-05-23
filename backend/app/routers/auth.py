"""
인증 라우터.

엔드포인트
- POST /api/auth/register   회원가입
- POST /api/auth/login      로그인 → 액세스 토큰 발급
- GET  /api/auth/me         현재 로그인된 사용자 정보
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import User, UserUnlock
from ..shared.schemas import ProgressionPublic, Token, UserLogin, UserPublic, UserRegister
from ..shared.security import create_access_token, hash_password, verify_password
from ..shared.services.progression import ProgressionSnapshot

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _find_user_by_email(db, email: str) -> User | None:
    """이메일로 사용자 조회 (대소문자 정규화)."""
    normalized = email.strip().lower()
    stmt = select(User).where(User.email == normalized)
    return db.execute(stmt).scalar_one_or_none()


def _user_to_public(user: User, db=None) -> UserPublic:
    """User → UserPublic + 진행 상태 + 잠금해제 아이템 목록."""
    snap = ProgressionSnapshot.from_xp(user.total_xp or 0)
    unlocked: list[str] = []
    if db is not None:
        unlocked = list(
            db.scalars(select(UserUnlock.item_id).where(UserUnlock.user_id == user.id))
        )
    return UserPublic(
        id=user.id,
        email=user.email,
        created_at=user.created_at,
        progression=ProgressionPublic(
            total_xp=snap.total_xp,
            level=snap.level,
            xp_into_level=snap.xp_into_level,
            xp_needed=snap.xp_needed,
        ),
        coins=user.coins or 0,
        unlocked_items=unlocked,
    )


def _make_token(user: User, db=None) -> Token:
    access_token = create_access_token(subject=user.id)
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=_user_to_public(user, db),
    )


@router.post(
    "/register",
    response_model=Token,
    status_code=status.HTTP_201_CREATED,
    summary="회원가입",
)
def register(payload: UserRegister, db: DbSession) -> Token:
    """새 계정을 만들고 즉시 액세스 토큰을 돌려준다.

    - 이메일은 소문자로 정규화되어 저장된다.
    - 이미 같은 이메일이 존재하면 `409 Conflict`.
    """
    email = payload.email.strip().lower()

    if _find_user_by_email(db, email) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="이미 등록된 이메일입니다.",
        )

    user = User(email=email, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)

    return _make_token(user, db)


@router.post(
    "/login",
    response_model=Token,
    summary="로그인",
)
def login(payload: UserLogin, db: DbSession) -> Token:
    """이메일/비밀번호 검증 후 액세스 토큰을 돌려준다.

    - 정보 노출을 피하기 위해 잘못된 이메일/비밀번호를 같은 메시지로 응답한다.
    """
    user = _find_user_by_email(db, payload.email)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="이메일 또는 비밀번호가 올바르지 않습니다.",
        )

    return _make_token(user, db)


@router.get(
    "/me",
    response_model=UserPublic,
    summary="내 정보",
)
def me(user: CurrentUser, db: DbSession) -> UserPublic:
    """현재 토큰의 주인 사용자 정보를 돌려준다."""
    return _user_to_public(user, db)
