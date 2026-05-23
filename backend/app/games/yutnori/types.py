"""
윷놀이 도메인 타입.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Literal


class YutThrow(str, Enum):
    """윷 던지기 결과."""
    DO = "do"        # 도 — 1칸
    GAE = "gae"      # 개 — 2칸
    GEOL = "geol"    # 걸 — 3칸
    YUT = "yut"      # 윷 — 4칸 (한 번 더)
    MO = "mo"        # 모 — 5칸 (한 번 더)
    BACK_DO = "back" # 빽도 — -1칸


# 각 throw 의 이동 칸수 (음수면 뒤로)
THROW_DISTANCE: dict[YutThrow, int] = {
    YutThrow.DO: 1,
    YutThrow.GAE: 2,
    YutThrow.GEOL: 3,
    YutThrow.YUT: 4,
    YutThrow.MO: 5,
    YutThrow.BACK_DO: -1,
}


def gives_extra_turn(throw: YutThrow) -> bool:
    """윷/모 가 나오면 한 번 더 던진다."""
    return throw in (YutThrow.YUT, YutThrow.MO)


# 0..3 — 2~4인 모드 지원
PlayerIdx = int


@dataclass
class Piece:
    """말 한 개. 같은 위치에 여러 개가 있으면 stack 으로 같이 움직인다 (업기)."""
    id: int                  # 0-3 per player
    owner: PlayerIdx
    position: int            # board node id, -1 = goal (완주)
    finished: bool = False   # 완주했는지


@dataclass
class Player:
    idx: PlayerIdx
    name: str
    pieces: list[Piece] = field(default_factory=list)
    finished_count: int = 0
    is_bot: bool = False


GamePhase = Literal["waiting", "throw", "move", "finished"]


@dataclass
class GameState:
    """
    윷놀이 게임 상태 (서버 측 권한).
    클라이언트에는 직렬화해서 전송.
    """
    room_code: str
    players: list[Player]
    max_players: int = 2  # 2/3/4
    current_player: PlayerIdx = 0
    phase: GamePhase = "waiting"
    # 던졌지만 아직 사용 안 한 throw 결과들 (윷/모 연속 시 여러 개 쌓임)
    pending_throws: list[YutThrow] = field(default_factory=list)
    # 마지막 한 번의 throw 결과 (애니메이션/표시용)
    last_throw: YutThrow | None = None
    winner: PlayerIdx | None = None
    # 재대국 투표 — 모든 플레이어가 동의하면 reset.
    rematch_votes: set[PlayerIdx] = field(default_factory=set)
    # 통계 저장이 한 번만 일어나도록 (승리 직후 한 번)
    stats_recorded: bool = False
    # 현재 턴의 AFK deadline (epoch seconds). None 이면 시간 제한 없음
    # (대기 / 종료 상태). 매 액션마다 갱신.
    turn_deadline_epoch: float | None = None
