"""윷놀이 통계 계산."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...shared.models import Game


@dataclass(frozen=True)
class YutnoriStats:
    total_games: int
    total_wins: int
    win_rate: float
    best_player_count: int | None  # 가장 많이 함께 한 인원수
    max_player_count_won: int | None  # 이긴 게임 중 인원이 가장 많았던 경기 (도전과제용)


def compute_yutnori_stats(db: Session, user_id: int) -> YutnoriStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "yutnori")
        )
    )
    total = len(games)
    if total == 0:
        return YutnoriStats(
            total_games=0,
            total_wins=0,
            win_rate=0.0,
            best_player_count=None,
            max_player_count_won=None,
        )
    wins = sum(1 for g in games if g.won)
    all_counts = [g.yutnori_player_count for g in games if g.yutnori_player_count]
    won_counts = [g.yutnori_player_count for g in games if g.won and g.yutnori_player_count]
    return YutnoriStats(
        total_games=total,
        total_wins=wins,
        win_rate=wins / total,
        best_player_count=max(all_counts) if all_counts else None,
        max_player_count_won=max(won_counts) if won_counts else None,
    )
