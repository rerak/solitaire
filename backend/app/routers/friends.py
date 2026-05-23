"""
친구 시스템 — 단방향 즐겨찾기.

엔드포인트
- GET    /api/friends                  내 친구 목록 (최근 추가 순)
- POST   /api/friends/{user_id}        해당 유저를 친구로 추가
- DELETE /api/friends/{user_id}        친구 해제
- GET    /api/friends/check/{user_id}  내 친구인지 확인 (boolean)
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import User, UserFriend
from ..shared.schemas import FriendPublic
from ..shared.services.display_name import display_name_for
from ..shared.services.progression import ProgressionSnapshot

router = APIRouter(prefix="/api/friends", tags=["friends"])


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
