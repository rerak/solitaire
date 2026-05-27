"""게임 간 통계를 도전과제 평가용 단일 객체로 합치는 헬퍼."""
from __future__ import annotations

from ...games.breakout.stats import BreakoutStats
from ...games.freecell.stats import FreeCellStats
from ...games.minesweeper.stats import MinesweeperStats
from ...games.solitaire.stats import UserStats
from ...games.sudoku.stats import SudokuStats
from ...games.tetris.multi_stats import TetrisMultiStats
from ...games.tetris.stats import TetrisStats
from ...games.word_of_day.stats import WordOfTheDayStats
from ...games.yutnori.stats import YutnoriStats
from ..data.achievements import AchievementStats


def to_achievement_stats(
    solitaire: UserStats,
    tetris: TetrisStats,
    yutnori: YutnoriStats,
    breakout: BreakoutStats,
    freecell: FreeCellStats,
    won_difficulties: set[str],
    minesweeper: MinesweeperStats | None = None,
    sudoku: SudokuStats | None = None,
    tetris_multi: TetrisMultiStats | None = None,
    wordoftheday: WordOfTheDayStats | None = None,
) -> AchievementStats:
    ms = minesweeper or MinesweeperStats(
        total_games=0, total_wins=0, best_score=None,
        fastest_win_seconds=None, won_by_difficulty=set(),
    )
    sk = sudoku or SudokuStats(
        total_games=0, total_wins=0, best_score=None,
        fastest_win_seconds=None, won_by_difficulty=set(), perfect_wins=0,
    )
    tm = tetris_multi or TetrisMultiStats(
        total_games=0, total_wins=0, win_rate=0.0,
        best_score=None, best_lines=None, current_streak=0, best_streak=0,
    )
    wod = wordoftheday or WordOfTheDayStats(
        total_wins=0, best_guess_count=None, average_guess_count=0.0,
        current_streak=0, best_streak=0,
    )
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
        # minesweeper
        minesweeper_total_games=ms.total_games,
        minesweeper_total_wins=ms.total_wins,
        minesweeper_best_score=ms.best_score,
        minesweeper_fastest_win_seconds=ms.fastest_win_seconds,
        minesweeper_won_by_difficulty=ms.won_by_difficulty,
        # sudoku
        sudoku_total_games=sk.total_games,
        sudoku_total_wins=sk.total_wins,
        sudoku_best_score=sk.best_score,
        sudoku_fastest_win_seconds=sk.fastest_win_seconds,
        sudoku_won_by_difficulty=sk.won_by_difficulty,
        sudoku_perfect_wins=sk.perfect_wins,
        # tetris multi
        tetris_multi_total_games=tm.total_games,
        tetris_multi_total_wins=tm.total_wins,
        tetris_multi_best_streak=tm.best_streak,
        # wordoftheday
        wordoftheday_total_wins=wod.total_wins,
        wordoftheday_best_guess_count=wod.best_guess_count,
        wordoftheday_best_streak=wod.best_streak,
    )
