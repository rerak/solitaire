"""
마이룸 라우터 — 다른 유저가 방문해서 볼 수 있는 공개 룸 정보.

설계: 룸 코드 = user_id (정수). 친구가 코드를 입력하면 그 유저의 외형 +
레벨을 받아와 자기 화면에 그린다. 이메일이나 게임 통계는 노출 X.

엔드포인트
- GET /api/rooms/{room_code}   해당 룸 공개 정보
"""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

import json

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import RoomGuestbookEntry, User, UserCharacter, UserRoomLayout
from ..shared.schemas import (
    GuestbookCreate,
    GuestbookEntryPublic,
    RoomLayout,
    RoomLayoutUpdate,
    RoomPublic,
)
from ..shared.services.display_name import display_name_for
from ..shared.services.progression import ProgressionSnapshot


def _utcnow() -> datetime:
    return datetime.now(UTC)

router = APIRouter(prefix="/api/rooms", tags=["rooms"])

# 기본 외형 — UserCharacter 행이 없는 유저용 폴백.
_DEFAULTS = {
    "skin_color": "#fcd5b5",
    "hair_color": "#3a2a1a",
    "top_color": "#3b82f6",
    "bottom_color": "#1f2937",
    "hair_style": "short",
    "accessory": "none",
}


@router.get("/{room_code}", response_model=RoomPublic, summary="다른 유저의 룸 공개 정보")
def get_room(room_code: int, _: CurrentUser, db: DbSession) -> RoomPublic:
    """user_id 로 룸 공개 정보를 조회. 본인 룸도 같은 엔드포인트로 가능."""
    user = db.get(User, room_code)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="존재하지 않는 룸 코드입니다.")

    snap = ProgressionSnapshot.from_xp(user.total_xp or 0)
    char = db.get(UserCharacter, room_code)
    if char is None:
        appearance = _DEFAULTS
    else:
        appearance = {
            "skin_color": char.skin_color,
            "hair_color": char.hair_color,
            "top_color": char.top_color,
            "bottom_color": char.bottom_color,
            "hair_style": char.hair_style,
            "accessory": char.accessory,
        }

    # 닉네임이 있으면 그것, 없으면 이메일 prefix. 전체 이메일은 노출 X.
    display_name = display_name_for(user.display_name, user.email, user.id)

    return RoomPublic(
        room_code=user.id,
        display_name=display_name,
        level=snap.level,
        **appearance,
    )


def _display_name(user: User) -> str:
    return display_name_for(user.display_name, user.email, user.id)


@router.get(
    "/guestbook/unread-count",
    summary="내 방의 안 읽은 방명록 개수",
)
def unread_guestbook(user: CurrentUser, db: DbSession) -> dict[str, int]:
    """클라이언트가 localStorage 에 마지막 본 시각을 보내거나, 단순히 전체 개수를 보고
    하루치 이내 작성된 글 수를 카운트. 여기선 단순화 — 본인 방 최근 24h 방명록 개수.
    """
    from datetime import timedelta
    cutoff = _utcnow() - timedelta(hours=24)
    cnt = db.execute(
        select(func.count(RoomGuestbookEntry.id)).where(
            RoomGuestbookEntry.room_owner_id == user.id,
            RoomGuestbookEntry.created_at >= cutoff,
            # 본인이 자기 방에 남긴 메모는 제외
            RoomGuestbookEntry.visitor_id != user.id,
        )
    ).scalar_one()
    return {"count": int(cnt or 0)}


@router.get(
    "/{room_code}/guestbook",
    response_model=list[GuestbookEntryPublic],
    summary="방명록 목록 (최근 30개)",
)
def list_guestbook(room_code: int, _: CurrentUser, db: DbSession) -> list[GuestbookEntryPublic]:
    """해당 룸의 최근 방명록 30개. 인증 필요 (게스트는 차단)."""
    rows = db.execute(
        select(RoomGuestbookEntry, User)
        .join(User, User.id == RoomGuestbookEntry.visitor_id)
        .where(RoomGuestbookEntry.room_owner_id == room_code)
        .order_by(RoomGuestbookEntry.created_at.desc())
        .limit(30)
    ).all()
    return [
        GuestbookEntryPublic(
            id=entry.id,
            visitor_id=entry.visitor_id,
            visitor_name=_display_name(visitor),
            message=entry.message,
            created_at=entry.created_at,
        )
        for entry, visitor in rows
    ]


@router.get(
    "/{room_code}/layout",
    response_model=RoomLayout,
    summary="해당 방의 가구 배치",
)
def get_layout(room_code: int, _: CurrentUser, db: DbSession) -> RoomLayout:
    """다른 유저 방을 방문할 때 그 방의 가구 배치 조회. 없으면 빈 배치."""
    row = db.get(UserRoomLayout, room_code)
    if row is None or not row.layout:
        return RoomLayout(items=[])
    try:
        data = json.loads(row.layout)
        return RoomLayout.model_validate(data)
    except (json.JSONDecodeError, Exception):
        return RoomLayout(items=[])


@router.put(
    "/layout",
    response_model=RoomLayout,
    summary="내 방 가구 배치 저장",
)
def put_layout(payload: RoomLayoutUpdate, user: CurrentUser, db: DbSession) -> RoomLayout:
    serialized = json.dumps(payload.model_dump())
    row = db.get(UserRoomLayout, user.id)
    if row is None:
        row = UserRoomLayout(user_id=user.id, layout=serialized)
        db.add(row)
    else:
        row.layout = serialized
        row.updated_at = _utcnow()
    db.commit()
    return RoomLayout(items=payload.items)


@router.post(
    "/{room_code}/guestbook",
    response_model=GuestbookEntryPublic,
    status_code=status.HTTP_201_CREATED,
    summary="방명록 쓰기",
)
def post_guestbook(
    room_code: int,
    payload: GuestbookCreate,
    user: CurrentUser,
    db: DbSession,
) -> GuestbookEntryPublic:
    # 룸 존재 확인
    owner = db.get(User, room_code)
    if owner is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="존재하지 않는 룸입니다.")
    entry = RoomGuestbookEntry(
        room_owner_id=room_code,
        visitor_id=user.id,
        message=payload.message.strip(),
    )
    db.add(entry)
    # 본인이 자기 방에 남긴 메모는 알림 X. 그 외엔 방 주인에게 알림.
    if user.id != room_code:
        from .notifications import create_notification
        visitor_name = _display_name(user)
        create_notification(
            db,
            user_id=room_code,
            kind="guestbook",
            message=f"{visitor_name} 님이 방명록을 남겼습니다",
            data={"visitor_id": user.id, "visitor_name": visitor_name, "preview": entry.message[:60]},
        )
    db.commit()
    db.refresh(entry)
    return GuestbookEntryPublic(
        id=entry.id,
        visitor_id=entry.visitor_id,
        visitor_name=_display_name(user),
        message=entry.message,
        created_at=entry.created_at,
    )
