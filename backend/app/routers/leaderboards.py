"""
리더보드 라우터 — 게임별 글로벌 / 친구 베스트 N 명 + 본인 순위.

설계: 기존 games 테이블에서 카테고리별로 best 행을 뽑아 그룹화.
- 테트리스 / 벽돌깨기 / 2048 / Match3 / 마인스위퍼 / 스도쿠: 최고 점수 (score desc)
- 솔리테어 / FreeCell: 가장 빠른 승리 시간 (duration_seconds asc, won=true)
- 윷놀이: 승리 횟수 (count where won=true)

엔드포인트
- GET /api/leaderboards?scope=global|friends&season=all|month|week
  season 으로 기간 필터 — 주간/월간 시즌 리더보드 지원.
"""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import Game, User, UserFriend
from ..shared.schemas import LeaderboardCategory, LeaderboardEntry, LeaderboardsResponse
from ..shared.services.display_name import display_name_for
from ..shared.services.progression import ProgressionSnapshot

router = APIRouter(prefix="/api/leaderboards", tags=["leaderboards"])

TOP_N = 10

Season = Literal["all", "month", "week"]


def _season_floor(season: Season) -> datetime | None:
    """시즌 시작 시각. all 이면 None (필터 없음)."""
    if season == "all":
        return None
    now = datetime.now(UTC)
    if season == "month":
        return now - timedelta(days=30)
    # week
    return now - timedelta(days=7)


def _display_name(email: str | None, user_id: int, nickname: str | None = None) -> str:
    return display_name_for(nickname, email, user_id)


def _level_for(total_xp: int | None) -> int:
    return ProgressionSnapshot.from_xp(total_xp or 0).level


def _aggregate_subquery(game_type: str, agg: str, since: datetime | None):
    """게임 종류별로 (user_id, best_value) 집계 서브쿼리를 만든다.

    agg: 'best_score' | 'fastest_win' | 'wins' | 'fewest_moves'
    since: None 이면 전체 기간, 아니면 그 이후 completed_at.
    """
    if agg == "best_score":
        q = (
            select(Game.user_id, func.max(Game.score).label("best"))
            .where(Game.game_type == game_type, Game.score.is_not(None))
        )
        if since is not None:
            q = q.where(Game.completed_at >= since)
        return q.group_by(Game.user_id).subquery()
    if agg == "fastest_win":
        q = (
            select(Game.user_id, func.min(Game.duration_seconds).label("best"))
            .where(Game.game_type == game_type, Game.won == True)  # noqa: E712
        )
        if since is not None:
            q = q.where(Game.completed_at >= since)
        return q.group_by(Game.user_id).subquery()
    if agg == "fewest_moves":
        # moves 컬럼의 최소값 — 오늘의 단어처럼 "추측 횟수가 적을수록 좋음" 용도.
        q = (
            select(Game.user_id, func.min(Game.moves).label("best"))
            .where(Game.game_type == game_type, Game.won == True, Game.moves > 0)  # noqa: E712
        )
        if since is not None:
            q = q.where(Game.completed_at >= since)
        return q.group_by(Game.user_id).subquery()
    # wins
    q = (
        select(Game.user_id, func.count().label("best"))
        .where(Game.game_type == game_type, Game.won == True)  # noqa: E712
    )
    if since is not None:
        q = q.where(Game.completed_at >= since)
    return q.group_by(Game.user_id).subquery()


def _build_board(
    db,
    *,
    game_type: str,
    agg: str,
    label: str,
    user_ids: list[int] | None,
    me_id: int,
    since: datetime | None,
) -> LeaderboardCategory:
    subq = _aggregate_subquery(game_type, agg, since)
    higher_is_better = agg not in ("fastest_win", "fewest_moves")

    base = (
        select(User.id, User.email, User.display_name, User.total_xp, subq.c.best)
        .join(subq, subq.c.user_id == User.id)
    )
    if user_ids is not None:
        if not user_ids:
            return LeaderboardCategory(
                game_type=game_type,
                metric=agg,
                label=label,
                higher_is_better=higher_is_better,
                entries=[],
                my_rank=None,
                my_value=None,
                total_players=0,
            )
        base = base.where(User.id.in_(user_ids))

    order = subq.c.best.desc() if higher_is_better else subq.c.best.asc()

    # 본인 점수 + 총 참가자 + 순위 계산용 전체 결과를 한 번에 가져온다 (TOP 50 까지).
    all_rows = db.execute(base.order_by(order).limit(500)).all()
    total_players = db.execute(
        select(func.count()).select_from(base.subquery())
    ).scalar_one()

    entries: list[LeaderboardEntry] = []
    my_rank: int | None = None
    my_value: int | None = None
    for i, (uid, email, nick, xp, best) in enumerate(all_rows):
        rank = i + 1
        if i < TOP_N:
            entries.append(
                LeaderboardEntry(
                    rank=rank,
                    user_id=uid,
                    display_name=_display_name(email, uid, nick),
                    level=_level_for(xp),
                    value=int(best),
                )
            )
        if uid == me_id:
            my_rank = rank
            my_value = int(best)

    return LeaderboardCategory(
        game_type=game_type,
        metric=agg,
        label=label,
        higher_is_better=higher_is_better,
        entries=entries,
        my_rank=my_rank,
        my_value=my_value,
        total_players=int(total_players or 0),
    )


@router.get("", response_model=LeaderboardsResponse, summary="리더보드")
def get_leaderboards(
    user: CurrentUser,
    db: DbSession,
    scope: Literal["global", "friends"] = Query("global"),
    season: Literal["all", "month", "week"] = Query("all"),
) -> LeaderboardsResponse:
    user_ids: list[int] | None
    if scope == "friends":
        friend_ids = list(
            db.scalars(select(UserFriend.friend_id).where(UserFriend.user_id == user.id))
        )
        user_ids = list({user.id, *friend_ids})
    else:
        user_ids = None

    since = _season_floor(season)

    return LeaderboardsResponse(
        categories=[
            _build_board(db, game_type="tetris", agg="best_score",
                         label="테트리스 — 최고 점수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="g2048", agg="best_score",
                         label="2048 — 최고 점수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="match3", agg="best_score",
                         label="로얄 정원 — 최고 점수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="breakout", agg="best_score",
                         label="벽돌깨기 — 최고 점수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="solitaire", agg="fastest_win",
                         label="솔리테어 — 가장 빠른 승리",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="freecell", agg="fastest_win",
                         label="FreeCell — 가장 빠른 승리",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="sudoku", agg="best_score",
                         label="스도쿠 — 최고 점수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="minesweeper", agg="best_score",
                         label="지뢰찾기 — 최고 점수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="yutnori", agg="wins",
                         label="윷놀이 — 승리 횟수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="tetris-multi", agg="wins",
                         label="테트리스 대전 — 승리 횟수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="tetris-multi", agg="best_score",
                         label="테트리스 대전 — 최고 점수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="wordoftheday", agg="fewest_moves",
                         label="오늘의 단어 — 최소 추측 횟수",
                         user_ids=user_ids, me_id=user.id, since=since),
            _build_board(db, game_type="wordoftheday", agg="wins",
                         label="오늘의 단어 — 누적 정답 횟수",
                         user_ids=user_ids, me_id=user.id, since=since),
        ]
    )
