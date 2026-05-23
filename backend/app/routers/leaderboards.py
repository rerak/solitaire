"""
리더보드 라우터 — 게임별 글로벌 베스트 N 명.

설계: 기존 games 테이블에서 카테고리별로 best 행을 뽑아 그룹화.
- 테트리스: 최고 점수 (score desc)
- 벽돌깨기: 최고 점수 (score desc)
- 솔리테어: 가장 빠른 승리 시간 (duration_seconds asc, won=true)
- FreeCell: 가장 빠른 승리 시간 (duration_seconds asc, won=true)
- 윷놀이: 승리 횟수 (count where won=true)

엔드포인트
- GET /api/leaderboards   상위 10명씩 5개 카테고리
"""
from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import func, select

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import Game, User
from ..shared.schemas import LeaderboardCategory, LeaderboardEntry, LeaderboardsResponse
from ..shared.services.display_name import display_name_for
from ..shared.services.progression import ProgressionSnapshot

router = APIRouter(prefix="/api/leaderboards", tags=["leaderboards"])

TOP_N = 10


def _display_name(email: str | None, user_id: int, nickname: str | None = None) -> str:
    return display_name_for(nickname, email, user_id)


def _level_for(total_xp: int | None) -> int:
    return ProgressionSnapshot.from_xp(total_xp or 0).level


def _best_score_board(db, game_type: str, label: str) -> LeaderboardCategory:
    """게임별 베스트 점수 — 유저당 한 줄 (최고 점수 행)."""
    # 유저별 max(score) 를 서브쿼리로 구함.
    subq = (
        select(Game.user_id, func.max(Game.score).label("best"))
        .where(Game.game_type == game_type, Game.score.is_not(None))
        .group_by(Game.user_id)
        .subquery()
    )
    rows = db.execute(
        select(User.id, User.email, User.display_name, User.total_xp, subq.c.best)
        .join(subq, subq.c.user_id == User.id)
        .order_by(subq.c.best.desc())
        .limit(TOP_N)
    ).all()
    entries = [
        LeaderboardEntry(
            rank=i + 1,
            user_id=uid,
            display_name=_display_name(email, uid, nick),
            level=_level_for(xp),
            value=int(best),
        )
        for i, (uid, email, nick, xp, best) in enumerate(rows)
    ]
    return LeaderboardCategory(
        game_type=game_type,
        metric="best_score",
        label=label,
        higher_is_better=True,
        entries=entries,
    )


def _fastest_win_board(db, game_type: str, label: str) -> LeaderboardCategory:
    """게임별 가장 빠른 승리 시간 (초) — 작을수록 좋음."""
    subq = (
        select(Game.user_id, func.min(Game.duration_seconds).label("best"))
        .where(Game.game_type == game_type, Game.won == True)  # noqa: E712
        .group_by(Game.user_id)
        .subquery()
    )
    rows = db.execute(
        select(User.id, User.email, User.display_name, User.total_xp, subq.c.best)
        .join(subq, subq.c.user_id == User.id)
        .order_by(subq.c.best.asc())
        .limit(TOP_N)
    ).all()
    entries = [
        LeaderboardEntry(
            rank=i + 1,
            user_id=uid,
            display_name=_display_name(email, uid, nick),
            level=_level_for(xp),
            value=int(best),
        )
        for i, (uid, email, nick, xp, best) in enumerate(rows)
    ]
    return LeaderboardCategory(
        game_type=game_type,
        metric="fastest_win",
        label=label,
        higher_is_better=False,
        entries=entries,
    )


def _win_count_board(db, game_type: str, label: str) -> LeaderboardCategory:
    """게임별 승리 카운트 — 많을수록 좋음."""
    subq = (
        select(Game.user_id, func.count().label("wins"))
        .where(Game.game_type == game_type, Game.won == True)  # noqa: E712
        .group_by(Game.user_id)
        .subquery()
    )
    rows = db.execute(
        select(User.id, User.email, User.display_name, User.total_xp, subq.c.wins)
        .join(subq, subq.c.user_id == User.id)
        .order_by(subq.c.wins.desc())
        .limit(TOP_N)
    ).all()
    entries = [
        LeaderboardEntry(
            rank=i + 1,
            user_id=uid,
            display_name=_display_name(email, uid, nick),
            level=_level_for(xp),
            value=int(wins),
        )
        for i, (uid, email, nick, xp, wins) in enumerate(rows)
    ]
    return LeaderboardCategory(
        game_type=game_type,
        metric="wins",
        label=label,
        higher_is_better=True,
        entries=entries,
    )


@router.get("", response_model=LeaderboardsResponse, summary="글로벌 리더보드")
def get_leaderboards(_: CurrentUser, db: DbSession) -> LeaderboardsResponse:
    return LeaderboardsResponse(
        categories=[
            _best_score_board(db, "tetris", "테트리스 — 최고 점수"),
            _best_score_board(db, "breakout", "벽돌깨기 — 최고 점수"),
            _fastest_win_board(db, "solitaire", "솔리테어 — 가장 빠른 승리"),
            _fastest_win_board(db, "freecell", "FreeCell — 가장 빠른 승리"),
            _win_count_board(db, "yutnori", "윷놀이 — 승리 횟수"),
        ]
    )
