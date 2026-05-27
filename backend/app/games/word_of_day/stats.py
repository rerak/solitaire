"""오늘의 단어 — 통계.

Game 모델 재사용:
  - game_type = 'wordoftheday'
  - moves = 추측 횟수 (정답까지)
  - won = 항상 True (게임은 정답 맞춰야 끝남, 포기 시에도 기록은 보존)
  - is_daily = 항상 True
  - daily_date = 그 날의 날짜 (1일 1회 unique)
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...shared.models import Game


@dataclass(frozen=True)
class WordOfTheDayStats:
    total_wins: int  # 정답 맞춘 총 횟수 (= 플레이한 날 수)
    best_guess_count: int | None  # 최소 추측 횟수 (낮을수록 좋음)
    average_guess_count: float  # 평균 추측 횟수
    current_streak: int  # 오늘 또는 어제까지 연속으로 맞춘 일수
    best_streak: int  # 최고 연속 일수


def compute_wordoftheday_stats(db: Session, user_id: int) -> WordOfTheDayStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "wordoftheday")
            .order_by(Game.daily_date.asc())
        )
    )
    if not games:
        return WordOfTheDayStats(
            total_wins=0,
            best_guess_count=None,
            average_guess_count=0.0,
            current_streak=0,
            best_streak=0,
        )

    # 추측 횟수는 moves 컬럼.
    guesses = [g.moves for g in games if g.moves and g.moves > 0]
    total = len(games)
    best = min(guesses) if guesses else None
    avg = (sum(guesses) / len(guesses)) if guesses else 0.0

    # 스트릭 계산 — daily_date 가 정렬되어 있다고 가정.
    dates = sorted({g.daily_date for g in games if g.daily_date is not None})
    best_streak = 0
    current = 1
    for i in range(1, len(dates)):
        if dates[i] - dates[i - 1] == timedelta(days=1):
            current += 1
        else:
            best_streak = max(best_streak, current)
            current = 1
    best_streak = max(best_streak, current) if dates else 0

    # 현재 스트릭 — 오늘 또는 어제까지 이어진 게 있어야 활성. 없으면 0.
    today = date.today()
    cur_streak = 0
    if dates:
        last = dates[-1]
        if last == today or last == today - timedelta(days=1):
            cur_streak = 1
            for i in range(len(dates) - 1, 0, -1):
                if dates[i] - dates[i - 1] == timedelta(days=1):
                    cur_streak += 1
                else:
                    break

    return WordOfTheDayStats(
        total_wins=total,
        best_guess_count=best,
        average_guess_count=avg,
        current_streak=cur_streak,
        best_streak=best_streak,
    )
