"""
캐릭터 라우터 — 3D 허브에서 걸어다니는 보셀 아바타의 외형 저장.

엔드포인트
- GET  /api/character     내 캐릭터 (없으면 기본값으로 새로 만들어 반환)
- PUT  /api/character     일부/전체 필드 수정
"""
from __future__ import annotations

from fastapi import APIRouter

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import UserCharacter
from ..shared.schemas import CharacterPublic, CharacterUpdate

router = APIRouter(prefix="/api/character", tags=["character"])


def _ensure_character(db, user_id: int) -> UserCharacter:
    """현재 유저의 캐릭터 행이 없으면 기본값으로 생성 후 반환."""
    char = db.get(UserCharacter, user_id)
    if char is None:
        char = UserCharacter(user_id=user_id)
        db.add(char)
        db.commit()
        db.refresh(char)
    return char


@router.get("", response_model=CharacterPublic, summary="내 캐릭터")
def get_character(user: CurrentUser, db: DbSession) -> CharacterPublic:
    char = _ensure_character(db, user.id)
    return CharacterPublic.model_validate(char)


@router.put("", response_model=CharacterPublic, summary="캐릭터 수정")
def update_character(payload: CharacterUpdate, user: CurrentUser, db: DbSession) -> CharacterPublic:
    char = _ensure_character(db, user.id)
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(char, k, v)
    db.commit()
    db.refresh(char)
    return CharacterPublic.model_validate(char)
