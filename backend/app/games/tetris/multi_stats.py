"""테트리스 멀티(2인 대전) 통계 계산.

솔로 테트리스(game_type='tetris') 와 분리 — 멀티는 승패 개념이 있고
'best_score' 는 한 매치 안에서 얼마나 잘 두었는가를 본다.
"""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ...shared.models import Game


@dataclass(frozen=True)
class TetrisMultiStats:
    total_games: int
    total_wins: int
    win_rate: float
    best_score: int | None
    best_lines: int | None
    current_streak: int  # 최근 연승 (가장 최근부터 거꾸로 세서 won=False 만나기 전까지)
    best_streak: int


def compute_tetris_multi_stats(db: Session, user_id: int) -> TetrisMultiStats:
    games = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user_id, Game.game_type == "tetris-multi")
            .order_by(Game.completed_at.asc())
        )
    )
    if not games:
        return TetrisMultiStats(
            total_games=0,
            total_wins=0,
            win_rate=0.0,
            best_score=None,
            best_lines=None,
            current_streak=0,
            best_streak=0,
        )
    wins = [g for g in games if g.won]
    scores = [g.score for g in games if g.score is not None]
    lines = [g.lines for g in games if g.lines is not None]

    # current_streak: 마지막 게임부터 거꾸로 won 인 동안 +1
    current = 0
    for g in reversed(games):
        if g.won:
            current += 1
        else:
            break
    # best_streak: 전체 순회하며 연승 최대
    best = 0
    run = 0
    for g in games:
        if g.won:
            run += 1
            if run > best:
                best = run
        else:
            run = 0

    return TetrisMultiStats(
        total_games=len(games),
        total_wins=len(wins),
        win_rate=len(wins) / len(games),
        best_score=max(scores) if scores else None,
        best_lines=max(lines) if lines else None,
        current_streak=current,
        best_streak=best,
    )
