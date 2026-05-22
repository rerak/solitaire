"""게임 간 통계를 도전과제 평가용 단일 객체로 합치는 헬퍼."""
from __future__ import annotations

from ...games.solitaire.stats import UserStats
from ...games.tetris.stats import TetrisStats
from ..data.achievements import AchievementStats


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
