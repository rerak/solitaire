"""벽돌깨기 통계 계산."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...shared.models import Game


@dataclass(frozen=True)
class BreakoutStats:
    total_games: int
    total_wins: int  # 모든 스테이지를 다 클리어한 횟수
    best_score: int | None
    average_score: float
    total_bricks: int  # 누적 깬 벽돌
    best_bricks: int | None  # 한 게임 최대 벽돌
    highest_level: int | None  # 도달한 최고 스테이지
    total_items: int  # 누적 줍은 아이템


def compute_breakout_stats(db: Session, user_id: int) -> BreakoutStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "breakout")
            .order_by(Game.completed_at.asc())
        )
    )
    if not games:
        return BreakoutStats(
            total_games=0,
            total_wins=0,
            best_score=None,
            average_score=0.0,
            total_bricks=0,
            best_bricks=None,
            highest_level=None,
            total_items=0,
        )
    scores = [g.score for g in games if g.score is not None]
    bricks = [g.lines for g in games if g.lines is not None]
    levels = [g.tetris_level for g in games if g.tetris_level is not None]
    items = [g.breakout_items_collected for g in games if g.breakout_items_collected is not None]
    return BreakoutStats(
        total_games=len(games),
        total_wins=sum(1 for g in games if g.won),
        best_score=max(scores) if scores else None,
        average_score=(sum(scores) / len(scores)) if scores else 0.0,
        total_bricks=sum(bricks),
        best_bricks=max(bricks) if bricks else None,
        highest_level=max(levels) if levels else None,
        total_items=sum(items),
    )
