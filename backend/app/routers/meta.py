"""
난이도 카탈로그 — 프론트가 클라이언트 로직(drawCount/recycleLimit) 을 정할 때
서버 진실(source-of-truth) 로 호출할 수 있다.
"""
from __future__ import annotations

from fastapi import APIRouter

from ..games.solitaire.difficulty import DIFFICULTIES
from ..shared.schemas import DifficultyPublic


router = APIRouter(prefix="/api/meta", tags=["meta"])


@router.get("/difficulties", response_model=list[DifficultyPublic], summary="난이도 카탈로그")
def list_difficulties() -> list[DifficultyPublic]:
    return [DifficultyPublic(**d) for d in DIFFICULTIES]
