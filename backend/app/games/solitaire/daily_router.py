"""
일일 챌린지 — 매일 같은 시드로 모두에게 동일한 덱/조각 순서.

시드는 (UTC 자정 기준의 날짜) → 정수 (예: 20260521)
프론트엔드에서 같은 시드로 셔플하면 모두가 같은 게임을 받는다.

지원 게임: solitaire (덱), tetris (조각 순서).
"""
from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select

from ...shared.deps import CurrentUser, DbSession
from ...shared.models import Game, User, UserFriend
from ...shared.schemas import DailyChallengePublic
from ...shared.services.display_name import display_name_for
from ...shared.services.progression import ProgressionSnapshot
from .difficulty import DAILY_DIFFICULTY

router = APIRouter(prefix="/api/daily", tags=["daily"])

# 데일리 챌린지를 지원하는 게임 종류
DAILY_GAMES = ("solitaire", "tetris", "g2048", "match3")


class DailyChallengeEntry(BaseModel):
    """게임별 오늘의 챌린지 카드 정보."""
    game_type: str
    date: date
    seed: int
    difficulty: str
    attempted: bool
    won: bool
    duration_seconds: int | None
    moves: int | None
    score: int | None = None  # tetris
    lines: int | None = None  # tetris


class DailyAllResponse(BaseModel):
    """모든 게임의 오늘 챌린지 상태."""
    date: date
    entries: list[DailyChallengeEntry]


class DailyLeaderboardEntry(BaseModel):
    rank: int
    user_id: int
    display_name: str
    level: int
    # 게임별 메트릭. tetris=score, solitaire=duration_seconds.
    value: int
    moves: int | None = None
    won: bool | None = None


class DailyLeaderboardResponse(BaseModel):
    game_type: str
    date: date
    scope: Literal["global", "friends"]
    higher_is_better: bool
    metric_label: str
    entries: list[DailyLeaderboardEntry]


def _today_utc() -> date:
    return datetime.now(UTC).date()


def _seed_for(d: date) -> int:
    """YYYYMMDD 정수. 클라이언트와 동일한 변환 규칙을 쓴다."""
    return d.year * 10_000 + d.month * 100 + d.day


def _display_name(email: str | None, user_id: int, nickname: str | None = None) -> str:
    return display_name_for(nickname, email, user_id)


def _level_for(total_xp: int | None) -> int:
    return ProgressionSnapshot.from_xp(total_xp or 0).level


def _find_today_game(db, user_id: int, game_type: str, today: date) -> Game | None:
    return db.execute(
        select(Game).where(
            Game.user_id == user_id,
            Game.is_daily.is_(True),
            Game.daily_date == today,
            Game.game_type == game_type,
        )
    ).scalar_one_or_none()


def _entry_for(g: Game | None, game_type: str, today: date) -> DailyChallengeEntry:
    score_field = g.score if g and game_type in ("tetris", "g2048", "match3") else None
    lines_field = g.lines if g and game_type in ("tetris", "g2048") else None
    return DailyChallengeEntry(
        game_type=game_type,
        date=today,
        seed=_seed_for(today),
        difficulty=DAILY_DIFFICULTY if game_type == "solitaire" else "standard",
        attempted=g is not None,
        won=bool(g and g.won),
        duration_seconds=g.duration_seconds if g else None,
        moves=g.moves if g else None,
        score=score_field,
        lines=lines_field,
    )


@router.get("", response_model=DailyChallengePublic, summary="오늘의 일일 챌린지 (솔리테어)")
def get_today(user: CurrentUser, db: DbSession) -> DailyChallengePublic:
    """솔리테어 한정 — 기존 클라이언트(SolitaireLobby) 가 사용."""
    today = _today_utc()
    existing = _find_today_game(db, user.id, "solitaire", today)
    return DailyChallengePublic(
        date=today,
        seed=_seed_for(today),
        difficulty=DAILY_DIFFICULTY,
        attempted=existing is not None,
        won=bool(existing and existing.won),
        duration_seconds=existing.duration_seconds if existing else None,
        moves=existing.moves if existing else None,
    )


@router.get("/all", response_model=DailyAllResponse, summary="모든 게임 오늘 챌린지 상태")
def get_all_today(user: CurrentUser, db: DbSession) -> DailyAllResponse:
    today = _today_utc()
    entries = [
        _entry_for(_find_today_game(db, user.id, gt, today), gt, today)
        for gt in DAILY_GAMES
    ]
    return DailyAllResponse(date=today, entries=entries)


def _leaderboard_rows(
    db,
    game_type: str,
    today: date,
    user_ids: list[int] | None,
) -> list[DailyLeaderboardEntry]:
    """오늘의 일일 챌린지 결과를 점수/시간 순으로 정렬.

    user_ids=None  → 글로벌 (전체)
    user_ids=list  → 친구 한정 (본인 포함)
    """
    higher_is_better = game_type == "tetris"
    stmt = (
        select(
            Game.user_id,
            User.email,
            User.display_name,
            User.total_xp,
            Game.duration_seconds,
            Game.moves,
            Game.score,
            Game.won,
        )
        .join(User, User.id == Game.user_id)
        .where(
            Game.is_daily.is_(True),
            Game.daily_date == today,
            Game.game_type == game_type,
        )
    )
    if user_ids is not None:
        if not user_ids:
            return []
        stmt = stmt.where(Game.user_id.in_(user_ids))

    if game_type in ("tetris", "g2048", "match3"):
        stmt = stmt.order_by(desc(Game.score))
    elif game_type == "solitaire":
        # 승리한 사람만 점수 순위에 — 더 빠른 시간 우선. 실패자는 뒤로.
        stmt = stmt.order_by(desc(Game.won), Game.duration_seconds.asc())
    else:
        stmt = stmt.order_by(Game.completed_at.asc())

    rows = db.execute(stmt.limit(50)).all()
    entries: list[DailyLeaderboardEntry] = []
    for i, (uid, email, nick, xp, dur, mv, sc, won) in enumerate(rows):
        if game_type in ("tetris", "g2048", "match3"):
            value = int(sc or 0)
        else:
            value = int(dur or 0)
        entries.append(
            DailyLeaderboardEntry(
                rank=i + 1,
                user_id=uid,
                display_name=_display_name(email, uid, nick),
                level=_level_for(xp),
                value=value,
                moves=mv,
                won=won,
            )
        )
        if len(entries) >= 20:
            break
    _ = higher_is_better
    return entries


def _metric_label(game_type: str) -> tuple[str, bool]:
    if game_type == "tetris":
        return ("점수", True)
    if game_type == "g2048":
        return ("점수", True)
    if game_type == "match3":
        return ("점수", True)
    if game_type == "solitaire":
        return ("승리 시간 (초)", False)
    return ("기록", True)


@router.get(
    "/leaderboard/{game_type}",
    response_model=DailyLeaderboardResponse,
    summary="오늘의 일일 챌린지 리더보드 (글로벌 / 친구)",
)
def daily_leaderboard(
    game_type: str,
    user: CurrentUser,
    db: DbSession,
    scope: Literal["global", "friends"] = "global",
) -> DailyLeaderboardResponse:
    if game_type not in DAILY_GAMES:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"일일 챌린지를 지원하지 않는 게임입니다: {game_type}",
        )
    today = _today_utc()
    user_ids: list[int] | None
    if scope == "friends":
        friend_ids = list(
            db.scalars(select(UserFriend.friend_id).where(UserFriend.user_id == user.id))
        )
        user_ids = list({user.id, *friend_ids})
    else:
        user_ids = None
    label, higher = _metric_label(game_type)
    entries = _leaderboard_rows(db, game_type, today, user_ids)
    return DailyLeaderboardResponse(
        game_type=game_type,
        date=today,
        scope=scope,
        higher_is_better=higher,
        metric_label=label,
        entries=entries,
    )
