"""
인증 라우터.

엔드포인트
- POST /api/auth/register   회원가입
- POST /api/auth/login      로그인 → 액세스 토큰 발급
- GET  /api/auth/me         현재 로그인된 사용자 정보
"""
from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import User, UserUnlock
from ..shared.schemas import (
    ProgressionPublic,
    Token,
    UserLogin,
    UserProfileUpdate,
    UserPublic,
    UserRegister,
)
from ..shared.security import create_access_token, hash_password, verify_password
from ..shared.services.progression import ProgressionSnapshot

# 로그인 streak 마일스톤 — 누적 일수 도달 시 보너스 코인.
STREAK_MILESTONES: dict[int, int] = {
    3: 50,
    7: 150,
    14: 300,
    30: 1000,
}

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
        display_name=user.display_name,
        progression=ProgressionPublic(
            total_xp=snap.total_xp,
            level=snap.level,
            xp_into_level=snap.xp_into_level,
            xp_needed=snap.xp_needed,
        ),
        coins=user.coins or 0,
        unlocked_items=unlocked,
        login_streak=user.login_streak or 0,
    )


def _bump_login_streak(user: User, db) -> int:
    """오늘 처음 /me 호출이면 streak 갱신 + 마일스톤 코인 적립.

    반환값: 이번에 적립된 보너스 코인 (0 이면 아무 일도 안 일어남).
    """
    today = datetime.now(UTC).date()
    last = user.last_login_date
    if last == today:
        return 0
    if last is None or last < today - timedelta(days=1):
        user.login_streak = 1
    else:
        user.login_streak = (user.login_streak or 0) + 1
    user.last_login_date = today
    bonus = STREAK_MILESTONES.get(user.login_streak, 0)
    if bonus > 0:
        user.coins = (user.coins or 0) + bonus
    db.commit()
    return bonus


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
    """현재 토큰의 주인 사용자 정보를 돌려준다.

    오늘 첫 호출이라면 streak 가 갱신되고 마일스톤 보너스가 적립된다.
    클라이언트는 streak 변화에서 마일스톤 알림을 보여줄 수 있다.
    """
    bonus = _bump_login_streak(user, db)
    if bonus > 0:
        from .notifications import create_notification
        create_notification(
            db,
            user_id=user.id,
            kind="streak_reward",
            message=f"🔥 {user.login_streak}일 연속 출석 — 보너스 {bonus} 코인!",
            data={"streak": user.login_streak, "bonus": bonus},
        )
        db.commit()
    db.refresh(user)
    return _user_to_public(user, db)


@router.patch(
    "/me",
    response_model=UserPublic,
    summary="내 프로필 수정 (닉네임)",
)
def update_me(
    payload: UserProfileUpdate, user: CurrentUser, db: DbSession,
) -> UserPublic:
    if payload.display_name is not None:
        name = payload.display_name.strip()
        if not name:
            user.display_name = None
        else:
            user.display_name = name
    db.commit()
    db.refresh(user)
    return _user_to_public(user, db)
