"""
친구 시스템 — 양방향 mutual request.

엔드포인트
- GET    /api/friends                          내 친구 목록 (수락된 친구만)
- GET    /api/friends/search?q=...             닉네임/이메일 prefix 로 유저 검색 (관계 상태 포함)
- POST   /api/friends/{user_id}                해당 유저에게 친구 요청 보내기
- DELETE /api/friends/{user_id}                친구 해제 — 양쪽 row 동시 삭제
- GET    /api/friends/check/{user_id}          내 친구인지 확인
- GET    /api/friends/requests/incoming        내가 받은 pending 요청
- GET    /api/friends/requests/outgoing        내가 보낸 pending 요청
- POST   /api/friends/requests/{id}/accept     요청 수락 → 양쪽 친구 row 생성
- POST   /api/friends/requests/{id}/reject     요청 거절
- DELETE /api/friends/requests/{id}            보낸 요청 취소 (보낸이만 가능)
"""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import and_, func, or_, select

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import FriendRequest, User, UserFriend
from ..shared.schemas import FriendPublic
from ..shared.services.display_name import display_name_for
from ..shared.services.progression import ProgressionSnapshot

router = APIRouter(prefix="/api/friends", tags=["friends"])


# === 응답 스키마 ===

RelationshipStatus = Literal[
    "none",            # 아무 관계 없음
    "friend",          # 양쪽 친구 row 존재
    "outgoing_pending", # 내가 보낸 요청이 pending
    "incoming_pending", # 상대가 보낸 요청을 내가 받음, pending
]


class FriendSearchHit(FriendPublic):
    """검색 결과 — FriendPublic + 현재 나와의 관계 상태."""
    relationship: RelationshipStatus = "none"


class FriendRequestPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    from_user_id: int
    from_display_name: str
    from_level: int
    to_user_id: int
    to_display_name: str
    to_level: int
    status: str
    created_at: datetime


def _display_name(user: User) -> str:
    return display_name_for(user.display_name, user.email, user.id)


def _level_for_user(user: User) -> int:
    return ProgressionSnapshot.from_xp(user.total_xp or 0).level


def _request_to_public(req: FriendRequest, from_user: User, to_user: User) -> FriendRequestPublic:
    return FriendRequestPublic(
        id=req.id,
        from_user_id=req.from_user_id,
        from_display_name=_display_name(from_user),
        from_level=_level_for_user(from_user),
        to_user_id=req.to_user_id,
        to_display_name=_display_name(to_user),
        to_level=_level_for_user(to_user),
        status=req.status,
        created_at=req.created_at,
    )


def _are_friends(db, a_id: int, b_id: int) -> bool:
    row = db.execute(
        select(UserFriend).where(UserFriend.user_id == a_id, UserFriend.friend_id == b_id)
    ).scalar_one_or_none()
    return row is not None


def _find_pending(db, from_id: int, to_id: int) -> FriendRequest | None:
    return db.execute(
        select(FriendRequest).where(
            FriendRequest.from_user_id == from_id,
            FriendRequest.to_user_id == to_id,
            FriendRequest.status == "pending",
        )
    ).scalar_one_or_none()


def _relationship_for(db, me_id: int, other_id: int) -> RelationshipStatus:
    if me_id == other_id:
        return "none"
    if _are_friends(db, me_id, other_id):
        return "friend"
    if _find_pending(db, me_id, other_id) is not None:
        return "outgoing_pending"
    if _find_pending(db, other_id, me_id) is not None:
        return "incoming_pending"
    return "none"


# === 친구 목록 ===

@router.get("", response_model=list[FriendPublic], summary="내 친구 목록")
def list_friends(user: CurrentUser, db: DbSession) -> list[FriendPublic]:
    rows = db.execute(
        select(UserFriend, User)
        .join(User, User.id == UserFriend.friend_id)
        .where(UserFriend.user_id == user.id)
        .order_by(UserFriend.added_at.desc())
    ).all()
    return [
        FriendPublic(
            user_id=friend_user.id,
            display_name=_display_name(friend_user),
            level=_level_for_user(friend_user),
            added_at=friend.added_at,
        )
        for friend, friend_user in rows
    ]


# === 검색 ===

@router.get("/search", response_model=list[FriendSearchHit], summary="유저 검색")
def search_users(
    user: CurrentUser,
    db: DbSession,
    q: str = Query(..., min_length=1, max_length=40),
) -> list[FriendSearchHit]:
    needle = q.strip().lower()
    if not needle:
        return []
    pattern = f"{needle}%"

    def _safe_int(s: str) -> int:
        try:
            return int(s)
        except ValueError:
            return -1

    stmt = (
        select(User.id, User.email, User.display_name, User.total_xp)
        .where(User.id != user.id)
        .where(
            or_(
                func.lower(User.display_name).like(pattern),
                func.lower(User.email).like(pattern),
                User.id == _safe_int(needle),
            )
        )
        .order_by(User.display_name.asc().nulls_last(), User.email.asc())
        .limit(20)
    )
    rows = db.execute(stmt).all()
    if not rows:
        return []

    # 관계 상태 한 번에 조회 — 친구 + pending 보낸것 + pending 받은것
    target_ids = [r[0] for r in rows]

    friend_ids = set(
        db.scalars(
            select(UserFriend.friend_id).where(
                UserFriend.user_id == user.id,
                UserFriend.friend_id.in_(target_ids),
            )
        )
    )
    outgoing_pending = set(
        db.scalars(
            select(FriendRequest.to_user_id).where(
                FriendRequest.from_user_id == user.id,
                FriendRequest.to_user_id.in_(target_ids),
                FriendRequest.status == "pending",
            )
        )
    )
    incoming_pending = set(
        db.scalars(
            select(FriendRequest.from_user_id).where(
                FriendRequest.to_user_id == user.id,
                FriendRequest.from_user_id.in_(target_ids),
                FriendRequest.status == "pending",
            )
        )
    )

    out: list[FriendSearchHit] = []
    now = datetime.now(UTC)
    for uid, email, nick, xp in rows:
        if uid in friend_ids:
            rel: RelationshipStatus = "friend"
        elif uid in outgoing_pending:
            rel = "outgoing_pending"
        elif uid in incoming_pending:
            rel = "incoming_pending"
        else:
            rel = "none"
        snap = ProgressionSnapshot.from_xp(xp or 0)
        out.append(
            FriendSearchHit(
                user_id=uid,
                display_name=display_name_for(nick, email, uid),
                level=snap.level,
                added_at=now,  # 검색 결과 자체는 added_at 의미 없음
                relationship=rel,
            )
        )
    return out


# === 요청 보내기 ===

@router.post(
    "/{target_id}",
    status_code=status.HTTP_201_CREATED,
    summary="친구 요청 보내기",
)
def send_request(target_id: int, user: CurrentUser, db: DbSession) -> dict:
    if target_id == user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="자기 자신은 친구로 추가할 수 없습니다.",
        )
    target = db.get(User, target_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="해당 유저가 존재하지 않습니다.",
        )

    # 이미 친구
    if _are_friends(db, user.id, target_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="이미 친구입니다.",
        )

    # 이미 보낸 pending — idempotent 하게 OK 반환
    existing_out = _find_pending(db, user.id, target_id)
    if existing_out is not None:
        return {"status": "pending", "request_id": existing_out.id}

    # 상대가 이미 나에게 보낸 pending 이 있으면 자동으로 양쪽 수락 처리.
    existing_in = _find_pending(db, target_id, user.id)
    if existing_in is not None:
        return _accept_request_internal(existing_in, user, db)

    req = FriendRequest(
        from_user_id=user.id,
        to_user_id=target_id,
        status="pending",
        created_at=datetime.now(UTC),
    )
    db.add(req)
    db.flush()

    # 상대에게 알림
    from .notifications import create_notification
    actor_name = _display_name(user)
    create_notification(
        db,
        user_id=target_id,
        kind="friend_request",
        message=f"{actor_name} 님이 친구 요청을 보냈습니다",
        data={
            "request_id": req.id,
            "from_user_id": user.id,
            "from_name": actor_name,
        },
    )
    db.commit()
    return {"status": "pending", "request_id": req.id}


# === 들어온 / 나간 요청 ===

@router.get(
    "/requests/incoming",
    response_model=list[FriendRequestPublic],
    summary="내가 받은 pending 요청",
)
def list_incoming(user: CurrentUser, db: DbSession) -> list[FriendRequestPublic]:
    rows = db.execute(
        select(FriendRequest)
        .where(FriendRequest.to_user_id == user.id, FriendRequest.status == "pending")
        .order_by(FriendRequest.created_at.desc())
    ).scalars().all()
    out: list[FriendRequestPublic] = []
    for req in rows:
        from_user = db.get(User, req.from_user_id)
        to_user = db.get(User, req.to_user_id)
        if from_user is None or to_user is None:
            continue
        out.append(_request_to_public(req, from_user, to_user))
    return out


@router.get(
    "/requests/outgoing",
    response_model=list[FriendRequestPublic],
    summary="내가 보낸 pending 요청",
)
def list_outgoing(user: CurrentUser, db: DbSession) -> list[FriendRequestPublic]:
    rows = db.execute(
        select(FriendRequest)
        .where(FriendRequest.from_user_id == user.id, FriendRequest.status == "pending")
        .order_by(FriendRequest.created_at.desc())
    ).scalars().all()
    out: list[FriendRequestPublic] = []
    for req in rows:
        from_user = db.get(User, req.from_user_id)
        to_user = db.get(User, req.to_user_id)
        if from_user is None or to_user is None:
            continue
        out.append(_request_to_public(req, from_user, to_user))
    return out


def _accept_request_internal(req: FriendRequest, accepter: User, db) -> dict:
    """req.to_user_id == accepter.id 인 요청을 수락. UserFriend rows 양쪽 생성 + 알림."""
    now = datetime.now(UTC)
    req.status = "accepted"
    req.resolved_at = now

    from_id = req.from_user_id
    to_id = req.to_user_id
    # mutual rows — 중복은 PK 충돌. 미리 확인.
    if not _are_friends(db, from_id, to_id):
        db.add(UserFriend(user_id=from_id, friend_id=to_id, added_at=now))
    if not _are_friends(db, to_id, from_id):
        db.add(UserFriend(user_id=to_id, friend_id=from_id, added_at=now))

    # 보낸 사람에게 수락 알림 — 받은 사람이 accepter
    from .notifications import create_notification
    accepter_name = _display_name(accepter)
    create_notification(
        db,
        user_id=from_id,
        kind="friend_accepted",
        message=f"{accepter_name} 님이 친구 요청을 수락했습니다",
        data={
            "request_id": req.id,
            "actor_id": accepter.id,
            "actor_name": accepter_name,
        },
    )
    db.commit()
    return {"status": "accepted", "request_id": req.id}


@router.post(
    "/requests/{request_id}/accept",
    summary="친구 요청 수락",
)
def accept_request(request_id: int, user: CurrentUser, db: DbSession) -> dict:
    req = db.get(FriendRequest, request_id)
    if req is None or req.status != "pending":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="요청을 찾을 수 없습니다.")
    if req.to_user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="받은 사람만 수락할 수 있습니다.",
        )
    return _accept_request_internal(req, user, db)


@router.post(
    "/requests/{request_id}/reject",
    summary="친구 요청 거절",
)
def reject_request(request_id: int, user: CurrentUser, db: DbSession) -> dict:
    req = db.get(FriendRequest, request_id)
    if req is None or req.status != "pending":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="요청을 찾을 수 없습니다.")
    if req.to_user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="받은 사람만 거절할 수 있습니다.",
        )
    req.status = "rejected"
    req.resolved_at = datetime.now(UTC)
    db.commit()
    return {"status": "rejected", "request_id": req.id}


@router.delete(
    "/requests/{request_id}",
    summary="보낸 친구 요청 취소",
)
def cancel_request(request_id: int, user: CurrentUser, db: DbSession) -> dict:
    req = db.get(FriendRequest, request_id)
    if req is None or req.status != "pending":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="요청을 찾을 수 없습니다.")
    if req.from_user_id != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="보낸 사람만 취소할 수 있습니다.",
        )
    req.status = "cancelled"
    req.resolved_at = datetime.now(UTC)
    db.commit()
    return {"status": "cancelled", "request_id": req.id}


# === 친구 해제 ===

@router.delete("/{target_id}", summary="친구 해제 (양쪽 동시)")
def remove_friend(target_id: int, user: CurrentUser, db: DbSession) -> dict[str, bool]:
    a = db.get(UserFriend, (user.id, target_id))
    b = db.get(UserFriend, (target_id, user.id))
    removed = False
    if a is not None:
        db.delete(a)
        removed = True
    if b is not None:
        db.delete(b)
        removed = True
    if removed:
        db.commit()
    return {"removed": removed}


@router.get("/check/{target_id}", summary="친구 여부 확인")
def check_friend(target_id: int, user: CurrentUser, db: DbSession) -> dict:
    return {
        "is_friend": _are_friends(db, user.id, target_id),
        "relationship": _relationship_for(db, user.id, target_id),
    }


_ = and_  # 사용하지 않음 — import 보존
