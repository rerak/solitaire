"""테트리스 통계 계산."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...shared.models import Game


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
