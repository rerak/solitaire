"""
도전과제 평가 + 잠금 해제 서비스.
"""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..data.achievements import ACHIEVEMENTS, Achievement, AchievementStats
from ..models import AchievementUnlock


def get_unlocked_codes(db: Session, user_id: int) -> set[str]:
    rows = db.execute(
        select(AchievementUnlock.code).where(AchievementUnlock.user_id == user_id)
    ).all()
    return {r[0] for r in rows}


def evaluate_and_unlock(
    db: Session,
    user_id: int,
    stats: AchievementStats,
) -> list[Achievement]:
    """현재 통계로 잠금 해제 조건을 만족하는 도전과제 중 아직 잠겨 있던 것들을
    DB 에 기록하고, 새로 잠금 해제된 항목들을 반환한다.

    호출 측에서 commit 한다.
    """
    already = get_unlocked_codes(db, user_id)
    newly: list[Achievement] = []
    for ach in ACHIEVEMENTS:
        if ach.code in already:
            continue
        try:
            if ach.check(stats):
                db.add(AchievementUnlock(user_id=user_id, code=ach.code))
                newly.append(ach)
        except Exception:  # noqa: BLE001 — 조건 함수 예외는 안전하게 무시
            continue
    return newly
