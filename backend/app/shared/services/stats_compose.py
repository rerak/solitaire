"""게임 간 통계를 도전과제 평가용 단일 객체로 합치는 헬퍼."""
from __future__ import annotations

from ...games.breakout.stats import BreakoutStats
from ...games.freecell.stats import FreeCellStats
from ...games.solitaire.stats import UserStats
from ...games.tetris.stats import TetrisStats
from ...games.yutnori.stats import YutnoriStats
from ..data.achievements import AchievementStats


def to_achievement_stats(
    solitaire: UserStats,
    tetris: TetrisStats,
    yutnori: YutnoriStats,
    breakout: BreakoutStats,
    freecell: FreeCellStats,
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
        # yutnori
        yutnori_total_games=yutnori.total_games,
        yutnori_total_wins=yutnori.total_wins,
        yutnori_max_player_count_won=yutnori.max_player_count_won,
        # breakout
        breakout_total_games=breakout.total_games,
        breakout_total_wins=breakout.total_wins,
        breakout_best_score=breakout.best_score,
        breakout_total_bricks=breakout.total_bricks,
        breakout_total_items=breakout.total_items,
        # freecell
        freecell_total_games=freecell.total_games,
        freecell_total_wins=freecell.total_wins,
        freecell_fastest_win_seconds=freecell.fastest_win_seconds,
        freecell_best_moves=freecell.best_moves,
    )
