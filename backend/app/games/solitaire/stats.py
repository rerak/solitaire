"""솔리테어 통계 계산."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...shared.models import Game
from .difficulty import DIFFICULTIES


@dataclass(frozen=True)
class DifficultyStats:
    difficulty: str
    name: str
    games: int
    wins: int
    win_rate: float  # 0..1
    best_time_seconds: int | None
    best_moves: int | None


@dataclass(frozen=True)
class UserStats:
    total_games: int
    total_wins: int
    win_rate: float
    current_streak: int
    best_streak: int
    fastest_win_seconds: int | None
    by_difficulty: list[DifficultyStats]
    daily_attempt_count: int
    daily_won_count: int
    daily_consecutive_days: int


def _compute_streaks(results: list[bool]) -> tuple[int, int]:
    """승패 리스트(완료 시간 순)에서 (현재 연승, 최장 연승) 계산."""
    if not results:
        return 0, 0
    best = 0
    run = 0
    for r in results:
        if r:
            run += 1
            best = max(best, run)
        else:
            run = 0
    current = 0
    for r in reversed(results):
        if r:
            current += 1
        else:
            break
    return current, best


def _daily_consecutive_days(daily_dates: list[date]) -> int:
    if not daily_dates:
        return 0
    days = sorted(set(daily_dates), reverse=True)
    today = date.today()
    if days[0] == today:
        anchor = today
    elif days[0] == today - timedelta(days=1):
        anchor = today - timedelta(days=1)
    else:
        return 0
    count = 0
    expected = anchor
    for d in days:
        if d == expected:
            count += 1
            expected = expected - timedelta(days=1)
        elif d < expected:
            break
    return count


def compute_user_stats(db: Session, user_id: int) -> UserStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "solitaire")
            .order_by(Game.completed_at.asc())
        )
    )
    total_games = len(games)
    total_wins = sum(1 for g in games if g.won)
    win_rate = (total_wins / total_games) if total_games else 0.0

    results = [g.won for g in games]
    current_streak, best_streak = _compute_streaks(results)

    win_durations = [g.duration_seconds for g in games if g.won and g.duration_seconds > 0]
    fastest = min(win_durations) if win_durations else None

    by_diff: list[DifficultyStats] = []
    for d in DIFFICULTIES:
        diff_id = d["id"]
        diff_games = [g for g in games if g.difficulty == diff_id]
        diff_wins = [g for g in diff_games if g.won]
        diff_total = len(diff_games)
        diff_win_count = len(diff_wins)
        diff_rate = (diff_win_count / diff_total) if diff_total else 0.0
        diff_times = [g.duration_seconds for g in diff_wins if g.duration_seconds > 0]
        diff_moves = [g.moves for g in diff_wins if g.moves > 0]
        by_diff.append(
            DifficultyStats(
                difficulty=diff_id,
                name=d["name"],
                games=diff_total,
                wins=diff_win_count,
                win_rate=diff_rate,
                best_time_seconds=min(diff_times) if diff_times else None,
                best_moves=min(diff_moves) if diff_moves else None,
            )
        )

    daily_games = [g for g in games if g.is_daily and g.daily_date is not None]
    daily_attempt_count = len(daily_games)
    daily_won_count = sum(1 for g in daily_games if g.won)
    daily_consecutive = _daily_consecutive_days(
        [g.daily_date for g in daily_games if g.daily_date]
    )

    return UserStats(
        total_games=total_games,
        total_wins=total_wins,
        win_rate=win_rate,
        current_streak=current_streak,
        best_streak=best_streak,
        fastest_win_seconds=fastest,
        by_difficulty=by_diff,
        daily_attempt_count=daily_attempt_count,
        daily_won_count=daily_won_count,
        daily_consecutive_days=daily_consecutive,
    )


def compute_won_difficulties(db: Session, user_id: int) -> set[str]:
    rows = db.execute(
        select(Game.difficulty)
        .where(
            Game.user_id == user_id,
            Game.game_type == "solitaire",
            Game.won.is_(True),
        )
        .group_by(Game.difficulty)
    ).all()
    return {row[0] for row in rows}
