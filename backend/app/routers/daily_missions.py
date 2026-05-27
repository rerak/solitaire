"""
일일 미션 라우터 — 각 게임마다 "한 판 플레이" 같은 가벼운 일일 미션.

설계 방향: **누구든 클리어 가능한 미션** — 그냥 한 판만 끝내면 완료.
DB 에 별도 미션 진행 테이블을 두지 않고, 기존 Game 테이블을 오늘 날짜로
필터링해 count 만 본다. 자정에 자동으로 0 으로 리셋되는 효과.

엔드포인트
- GET /api/daily-missions   오늘의 미션 목록 + 진행도
"""
from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from typing import TypedDict

from fastapi import APIRouter
from sqlalchemy import func, select

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import Game
from ..shared.schemas import DailyMissionPublic

router = APIRouter(prefix="/api/daily-missions", tags=["daily-missions"])


class _MissionSpec(TypedDict):
    game_type: str
    label: str
    threshold: int


# 일일 미션 카탈로그 — 모두 "한 판 플레이". threshold=1 이라 어떤 결과든
# (이기든 지든) 게임이 끝나기만 하면 완료. 누구나 의지만 있으면 100% 깰 수 있다.
# 새 게임을 추가할 때마다 여기에도 항목을 추가해야 한다.
_MISSIONS: list[_MissionSpec] = [
    {"game_type": "solitaire", "label": "솔리테어 한 판 플레이", "threshold": 1},
    {"game_type": "freecell", "label": "FreeCell 한 판 플레이", "threshold": 1},
    {"game_type": "tetris", "label": "테트리스 한 판 플레이", "threshold": 1},
    {"game_type": "g2048", "label": "2048 한 판 플레이", "threshold": 1},
    {"game_type": "match3", "label": "로얄 정원 한 판 플레이", "threshold": 1},
    {"game_type": "breakout", "label": "벽돌깨기 한 판 플레이", "threshold": 1},
    {"game_type": "minesweeper", "label": "지뢰찾기 한 판 플레이", "threshold": 1},
    {"game_type": "sudoku", "label": "스도쿠 한 판 플레이", "threshold": 1},
    {"game_type": "wordoftheday", "label": "오늘의 단어 정답 맞히기", "threshold": 1},
    {"game_type": "yutnori", "label": "윷놀이 한 판 (봇 모드 포함)", "threshold": 1},
]


@router.get("", response_model=list[DailyMissionPublic], summary="오늘의 일일 미션")
def get_daily_missions(user: CurrentUser, db: DbSession) -> list[DailyMissionPublic]:
    """UTC 자정 기준 오늘 플레이한 게임 수를 카운트해서 미션 진행도를 돌려준다."""
    today_start = datetime.combine(date.today(), time.min).replace(tzinfo=UTC)
    today_end = today_start + timedelta(days=1)

    rows = db.execute(
        select(Game.game_type, func.count())
        .where(
            Game.user_id == user.id,
            Game.completed_at >= today_start,
            Game.completed_at < today_end,
        )
        .group_by(Game.game_type)
    ).all()
    counts: dict[str, int] = {gt: c for gt, c in rows}

    out: list[DailyMissionPublic] = []
    for m in _MISSIONS:
        current = counts.get(m["game_type"], 0)
        out.append(
            DailyMissionPublic(
                game_type=m["game_type"],
                label=m["label"],
                threshold=m["threshold"],
                current=current,
                completed=current >= m["threshold"],
            )
        )
    return out
