"""
일일 챌린지 — 매일 같은 시드로 모두에게 동일한 덱.

시드는 (UTC 자정 기준의 날짜) → 정수 (예: 20260521)
프론트엔드에서 같은 시드로 셔플하면 모두가 같은 덱을 받는다.
"""
from __future__ import annotations

from datetime import date, datetime, timezone

from fastapi import APIRouter
from sqlalchemy import select

from .difficulty import DAILY_DIFFICULTY
from ...shared.deps import CurrentUser, DbSession
from ...shared.models import Game
from ...shared.schemas import DailyChallengePublic


router = APIRouter(prefix="/api/daily", tags=["daily"])


def _today_utc() -> date:
    return datetime.now(timezone.utc).date()


def _seed_for(d: date) -> int:
    """YYYYMMDD 정수. 클라이언트와 동일한 변환 규칙을 쓴다."""
    return d.year * 10_000 + d.month * 100 + d.day


@router.get("", response_model=DailyChallengePublic, summary="오늘의 일일 챌린지")
def get_today(user: CurrentUser, db: DbSession) -> DailyChallengePublic:
    today = _today_utc()
    existing = db.execute(
        select(Game).where(
            Game.user_id == user.id,
            Game.is_daily.is_(True),
            Game.daily_date == today,
        )
    ).scalar_one_or_none()

    return DailyChallengePublic(
        date=today,
        seed=_seed_for(today),
        difficulty=DAILY_DIFFICULTY,
        attempted=existing is not None,
        won=bool(existing and existing.won),
        duration_seconds=existing.duration_seconds if existing else None,
        moves=existing.moves if existing else None,
    )
