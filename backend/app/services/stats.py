"""
사용자 통계 계산 서비스.

`Game` 테이블에서 SQL 집계로 통계를 만든다. 별도 캐시 없이 매번 계산.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..data.achievements import AchievementStats
from ..data.difficulty import DIFFICULTIES
from ..models import Game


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
    """승패 리스트(완료 시간 순)에서 (현재 연승, 최장 연승) 계산.

    현재 연승 = 마지막부터 연속된 True 의 길이.
    최장 연승 = 전체에서 가장 긴 True 연속 구간.
    """
    if not results:
        return 0, 0

    # 최장 연승
    best = 0
    run = 0
    for r in results:
        if r:
            run += 1
            best = max(best, run)
        else:
            run = 0

    # 현재 연승 — 뒤에서부터
    current = 0
    for r in reversed(results):
        if r:
            current += 1
        else:
            break

    return current, best


def _daily_consecutive_days(daily_dates: list[date]) -> int:
    """오늘 또는 어제부터 거꾸로 연속된 일자 수.

    오늘 시도가 있으면 오늘부터, 없으면 어제부터 카운트 시작.
    """
    if not daily_dates:
        return 0

    days = sorted(set(daily_dates), reverse=True)
    today = date.today()

    # 시작점: 오늘 도전한 적 있으면 오늘, 아니면 어제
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
            # 연속 끊김
            break
    return count


@dataclass(frozen=True)
class YutnoriStats:
    total_games: int
    total_wins: int
    win_rate: float
    best_player_count: int | None  # 가장 많이 함께 한 인원수


def compute_yutnori_stats(db: Session, user_id: int) -> YutnoriStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "yutnori")
        )
    )
    total = len(games)
    if total == 0:
        return YutnoriStats(total_games=0, total_wins=0, win_rate=0.0, best_player_count=None)
    wins = sum(1 for g in games if g.won)
    counts = [g.yutnori_player_count for g in games if g.yutnori_player_count]
    return YutnoriStats(
        total_games=total,
        total_wins=wins,
        win_rate=wins / total,
        best_player_count=max(counts) if counts else None,
    )


@dataclass(frozen=True)
class TetrisStats:
    total_games: int
    best_score: int | None
    average_score: float
    total_lines: int
    best_lines: int | None  # 한 게임 최대 라인 (cf. total_lines 는 누적합)
    highest_level: int | None
    longest_duration_seconds: int | None


def compute_tetris_stats(db: Session, user_id: int) -> TetrisStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "tetris")
            .order_by(Game.completed_at.asc())
        )
    )
    if not games:
        return TetrisStats(
            total_games=0,
            best_score=None,
            average_score=0.0,
            total_lines=0,
            best_lines=None,
            highest_level=None,
            longest_duration_seconds=None,
        )
    scores = [g.score for g in games if g.score is not None]
    lines = [g.lines for g in games if g.lines is not None]
    levels = [g.tetris_level for g in games if g.tetris_level is not None]
    durations = [g.duration_seconds for g in games if g.duration_seconds]
    return TetrisStats(
        total_games=len(games),
        best_score=max(scores) if scores else None,
        average_score=(sum(scores) / len(scores)) if scores else 0.0,
        total_lines=sum(lines),
        best_lines=max(lines) if lines else None,
        highest_level=max(levels) if levels else None,
        longest_duration_seconds=max(durations) if durations else None,
    )


def compute_user_stats(db: Session, user_id: int) -> UserStats:
    # 솔리테어 게임만 — 통계는 게임 종류별로 분리해 계산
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

    # 난이도별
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

    # 일일 챌린지
    daily_games = [g for g in games if g.is_daily and g.daily_date is not None]
    daily_attempt_count = len(daily_games)
    daily_won_count = sum(1 for g in daily_games if g.won)
    daily_consecutive = _daily_consecutive_days([g.daily_date for g in daily_games if g.daily_date])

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


def to_achievement_stats(
    solitaire: UserStats,
    tetris: TetrisStats,
    won_difficulties: set[str],
) -> AchievementStats:
    return AchievementStats(
        # solitaire
        total_games=solitaire.total_games,
        total_wins=solitaire.total_wins,
        current_streak=solitaire.current_streak,
        best_streak=solitaire.best_streak,
        fastest_win_seconds=solitaire.fastest_win_seconds,
        won_difficulties=won_difficulties,
        daily_attempt_count=solitaire.daily_attempt_count,
        daily_consecutive_days=solitaire.daily_consecutive_days,
        # tetris
        tetris_total_games=tetris.total_games,
        tetris_best_score=tetris.best_score,
        tetris_best_lines=tetris.best_lines,
        tetris_highest_level=tetris.highest_level,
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


# 사용하지 않지만 임포트 충돌 회피용 (mypy 경고 방지)
_ = func
