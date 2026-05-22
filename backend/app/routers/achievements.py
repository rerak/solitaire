"""
도전과제 카탈로그 + 잠금 해제 현황.
"""
from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import select

from ..shared.data.achievements import ACHIEVEMENTS
from ..shared.deps import CurrentUser, DbSession
from ..shared.models import AchievementUnlock
from ..shared.schemas import AchievementPublic, AchievementsResponse


router = APIRouter(prefix="/api/achievements", tags=["achievements"])


@router.get("", response_model=AchievementsResponse, summary="도전과제 목록")
def list_achievements(user: CurrentUser, db: DbSession) -> AchievementsResponse:
    unlocked = {
        u.code: u
        for u in db.scalars(
            select(AchievementUnlock).where(AchievementUnlock.user_id == user.id)
        )
    }

    items = [
        AchievementPublic(
            code=a.code,
            name=a.name,
            description=a.description,
            group=a.group,
            unlocked=a.code in unlocked,
            unlocked_at=unlocked[a.code].unlocked_at if a.code in unlocked else None,
        )
        for a in sorted(ACHIEVEMENTS, key=lambda x: (x.group, x.sort_order))
    ]

    return AchievementsResponse(
        achievements=items,
        unlocked_count=len(unlocked),
        total_count=len(items),
    )
