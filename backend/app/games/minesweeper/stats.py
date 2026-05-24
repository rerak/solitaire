"""마인스위퍼 통계 계산."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...shared.models import Game


@dataclass(frozen=True)
class MinesweeperStats:
    total_games: int
    total_wins: int
    best_score: int | None
    fastest_win_seconds: int | None
    won_by_difficulty: set[str]  # 승리한 난이도 집합 ('easy'/'normal'/'hard')


def compute_minesweeper_stats(db: Session, user_id: int) -> MinesweeperStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "minesweeper")
            .order_by(Game.completed_at.asc())
        )
    )
    if not games:
        return MinesweeperStats(
            total_games=0,
            total_wins=0,
            best_score=None,
            fastest_win_seconds=None,
            won_by_difficulty=set(),
        )
    wins = [g for g in games if g.won]
    scores = [g.score for g in games if g.score is not None]
    win_durations = [g.duration_seconds for g in wins]
    return MinesweeperStats(
        total_games=len(games),
        total_wins=len(wins),
        best_score=max(scores) if scores else None,
        fastest_win_seconds=min(win_durations) if win_durations else None,
        won_by_difficulty={g.difficulty for g in wins},
    )
