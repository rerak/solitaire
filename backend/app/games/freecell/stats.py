"""FreeCell 통계 계산."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...shared.models import Game


@dataclass(frozen=True)
class FreeCellStats:
    total_games: int
    total_wins: int
    win_rate: float
    fastest_win_seconds: int | None
    best_moves: int | None  # 가장 적은 이동 수로 이긴 게임


def compute_freecell_stats(db: Session, user_id: int) -> FreeCellStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "freecell")
        )
    )
    total = len(games)
    if total == 0:
        return FreeCellStats(
            total_games=0,
            total_wins=0,
            win_rate=0.0,
            fastest_win_seconds=None,
            best_moves=None,
        )
    wins = [g for g in games if g.won]
    win_durations = [g.duration_seconds for g in wins if g.duration_seconds > 0]
    win_moves = [g.moves for g in wins if g.moves > 0]
    return FreeCellStats(
        total_games=total,
        total_wins=len(wins),
        win_rate=len(wins) / total,
        fastest_win_seconds=min(win_durations) if win_durations else None,
        best_moves=min(win_moves) if win_moves else None,
    )
