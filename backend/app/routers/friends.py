"""
친구 시스템 — 단방향 즐겨찾기.

엔드포인트
- GET    /api/friends                  내 친구 목록 (최근 추가 순)
- GET    /api/friends/search?q=...     닉네임/이메일 prefix 로 유저 검색
- POST   /api/friends/{user_id}        해당 유저를 친구로 추가
- DELETE /api/friends/{user_id}        친구 해제
- GET    /api/friends/check/{user_id}  내 친구인지 확인 (boolean)
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import User, UserFriend
from ..shared.schemas import FriendPublic
from ..shared.services.display_name import display_name_for
from ..shared.services.progression import ProgressionSnapshot

router = APIRouter(prefix="/api/friends", tags=["friends"])


class _SearchHit(FriendPublic):
    is_friend: bool = False


def _display_name(user: User) -> str:
    return display_name_for(user.display_name, user.email, user.id)


@router.get("", response_model=list[FriendPublic], summary="내 친구 목록")
def list_friends(user: CurrentUser, db: DbSession) -> list[FriendPublic]:
    rows = db.execute(
        select(UserFriend, User)
        .join(User, User.id == UserFriend.friend_id)
        .where(UserFriend.user_id == user.id)
        .order_by(UserFriend.added_at.desc())
    ).all()
    out: list[FriendPublic] = []
    for friend, friend_user in rows:
        snap = ProgressionSnapshot.from_xp(friend_user.total_xp or 0)
        out.append(
            FriendPublic(
                user_id=friend_user.id,
                display_name=_display_name(friend_user),
                level=snap.level,
                added_at=friend.added_at,
            )
        )
    return out


@router.post(
    "/{target_id}",
    response_model=FriendPublic,
    status_code=status.HTTP_201_CREATED,
    summary="친구 추가",
)
def add_friend(target_id: int, user: CurrentUser, db: DbSession) -> FriendPublic:
    if target_id == user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="자기 자신은 친구로 추가할 수 없습니다.")
    target = db.get(User, target_id)
    if target is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="해당 유저가 존재하지 않습니다.")
    existing = db.get(UserFriend, (user.id, target_id))
    if existing is None:
        rel = UserFriend(user_id=user.id, friend_id=target_id)
        db.add(rel)
        db.commit()
        db.refresh(rel)
        added_at = rel.added_at
    else:
        added_at = existing.added_at
    snap = ProgressionSnapshot.from_xp(target.total_xp or 0)
    return FriendPublic(
        user_id=target.id,
        display_name=_display_name(target),
        level=snap.level,
        added_at=added_at,
    )


@router.delete("/{target_id}", summary="친구 해제")
def remove_friend(target_id: int, user: CurrentUser, db: DbSession) -> dict[str, bool]:
    existing = db.get(UserFriend, (user.id, target_id))
    if existing is None:
        return {"removed": False}
    db.delete(existing)
    db.commit()
    return {"removed": True}


@router.get("/check/{target_id}", summary="친구 여부 확인")
def check_friend(target_id: int, user: CurrentUser, db: DbSession) -> dict[str, bool]:
    existing = db.get(UserFriend, (user.id, target_id))
    return {"is_friend": existing is not None}


@router.get("/search", response_model=list[_SearchHit], summary="유저 검색")
def search_users(
    user: CurrentUser,
    db: DbSession,
    q: str = Query(..., min_length=1, max_length=40),
) -> list[_SearchHit]:
    """닉네임 또는 이메일 앞부분으로 유저를 찾는다.

    - 본인은 결과에서 제외.
    - 최대 20명. case-insensitive prefix 매치 (닉네임 우선, 이메일은 @ 앞부분만).
    - 검색어가 숫자면 정확한 user_id 도 함께 매치 — 룸 코드 검색 호환.
    """
    needle = q.strip().lower()
    if not needle:
        return []
    pattern = f"{needle}%"
    stmt = (
        select(User.id, User.email, User.display_name, User.total_xp)
        .where(User.id != user.id)
        .where(
            or_(
                func.lower(User.display_name).like(pattern),
                func.lower(User.email).like(pattern),
                # 숫자라면 정확한 user_id 매치도 시도
                User.id == _safe_int(needle),
            )
        )
        .order_by(User.display_name.asc().nulls_last(), User.email.asc())
        .limit(20)
    )
    rows = db.execute(stmt).all()
    if not rows:
        return []
    # 친구 여부 한 번에 조회
    friend_ids = set(
        db.scalars(
            select(UserFriend.friend_id).where(
                UserFriend.user_id == user.id,
                UserFriend.friend_id.in_([r[0] for r in rows]),
            )
        )
    )
    out: list[_SearchHit] = []
    from datetime import UTC, datetime
    _now = datetime.now(UTC)
    for uid, email, nick, xp in rows:
        snap = ProgressionSnapshot.from_xp(xp or 0)
        out.append(
            _SearchHit(
                user_id=uid,
                display_name=display_name_for(nick, email, uid),
                level=snap.level,
                added_at=_now,  # 검색 결과엔 의미 없는 필드 — 클라이언트 무시
                is_friend=uid in friend_ids,
            )
        )
    return out


def _safe_int(s: str) -> int:
    """문자열을 int 로 변환. 실패 시 -1 (= 절대 매치되지 않는 값)."""
    try:
        return int(s)
    except ValueError:
        return -1
