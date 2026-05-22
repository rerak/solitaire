"""
윷놀이 보드 토폴로지.

표준 한국식 윷놀이 보드 (29개 위치):

  외곽 20칸 (반시계 방향, 시작=출발지/도착지 공통):

        15  14  13  12  11  10
        16                    9
        17       (28)         8
        18                    7
        19                    6
        20   1   2   3   4    5
         (START/END)

  각 모서리에서 대각선 지름길 선택 가능:
   - 5번 (오른쪽 위 모서리) → 21 → 22 → (중앙 28) → 27 → 26 → 도착
   - 10번 (왼쪽 위 모서리) → 23 → 24 → (중앙 28) → 27 → 26 → 도착
   - 중앙(28)에서 다시 두 경로로 분기

  내부적으로는 그래프 구조: 각 노드에 default_next(직진 / 외곽 이동) 와
  shortcut_next(지름길 입구에서만 의미) 로 나눠 보관.

  말이 도착(20)을 지나가면 완주. 모든 4말 완주 시 승.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Final

# 노드 ID 상수.
# 시작점 = 20 (출발/도착 공유).
# 도착하면 보드 밖으로 나간 것으로 처리.
START: Final = 20
GOAL: Final = -1  # 가상 노드. 도착한 말은 position = GOAL.

# 외곽 모서리 (지름길 입구) — 정확히 이 위치에 "도착했을 때" 지름길 선택 가능
CORNER_TR: Final = 5   # top-right
CORNER_TL: Final = 10  # top-left
CORNER_BL: Final = 15  # bottom-left (지름길 없음, 표준 룰)
CENTER: Final = 28


@dataclass(frozen=True)
class NodeInfo:
    """
    한 보드 위치의 진행 옵션.
    default_next: 평소 이동할 다음 노드 (지름길 안 탔을 때).
    shortcut_next: 지름길 입구일 때 사용 가능한 대안.
    is_corner_choice: 이 노드에 정확히 "도착"했을 때만 지름길 선택권이 생긴다.
                      지나가는 길에 있는 노드라면 무조건 default_next 진행.
    """
    default_next: int
    shortcut_next: int | None = None
    is_corner_choice: bool = False


# 외곽 20칸: 20(start) → 1 → 2 → ... → 19 → 20(end) 순서로 한 바퀴.
# 0번 노드는 사용하지 않음 (헷갈림 방지).
_BOARD: dict[int, NodeInfo] = {
    20: NodeInfo(default_next=1),  # 출발 = 도착 위치
    1: NodeInfo(default_next=2),
    2: NodeInfo(default_next=3),
    3: NodeInfo(default_next=4),
    4: NodeInfo(default_next=5),
    5: NodeInfo(default_next=6, shortcut_next=21, is_corner_choice=True),
    6: NodeInfo(default_next=7),
    7: NodeInfo(default_next=8),
    8: NodeInfo(default_next=9),
    9: NodeInfo(default_next=10),
    10: NodeInfo(default_next=11, shortcut_next=23, is_corner_choice=True),
    11: NodeInfo(default_next=12),
    12: NodeInfo(default_next=13),
    13: NodeInfo(default_next=14),
    14: NodeInfo(default_next=15),
    15: NodeInfo(default_next=16, is_corner_choice=True),  # 지름길 없음 (외곽만)
    16: NodeInfo(default_next=17),
    17: NodeInfo(default_next=18),
    18: NodeInfo(default_next=19),
    19: NodeInfo(default_next=GOAL),  # 다음 = 도착

    # --- 지름길 1: 오른쪽 위(5) → 중앙(28) ---
    21: NodeInfo(default_next=22),
    22: NodeInfo(default_next=28),
    # --- 지름길 2: 왼쪽 위(10) → 중앙(28) ---
    23: NodeInfo(default_next=24),
    24: NodeInfo(default_next=28),
    # --- 중앙(28) → 도착으로 향하는 짧은 길 ---
    # 표준 룰: 중앙에서 출발할 때 무조건 도착 방향(왼쪽 아래 대각선)으로 진행
    28: NodeInfo(default_next=27),
    27: NodeInfo(default_next=26),
    26: NodeInfo(default_next=GOAL),

    25: NodeInfo(default_next=26),  # 예비 (rarely used 분기) — 안전 fallback
}


def node_info(pos: int) -> NodeInfo | None:
    return _BOARD.get(pos)


def next_position(pos: int, *, take_shortcut: bool = False) -> int:
    """
    pos 에서 1칸 진행 후의 다음 위치.
    take_shortcut=True 이고 해당 노드에 shortcut_next 가 있으면 그쪽으로.
    pos == GOAL 이면 GOAL 그대로 (이미 도착).
    """
    if pos == GOAL:
        return GOAL
    info = _BOARD.get(pos)
    if info is None:
        return GOAL
    if take_shortcut and info.shortcut_next is not None:
        return info.shortcut_next
    return info.default_next


def is_corner(pos: int) -> bool:
    """지름길 선택 가능한 모서리 노드인지."""
    info = _BOARD.get(pos)
    return bool(info and info.is_corner_choice and info.shortcut_next is not None)


def compute_path(start: int, steps: int) -> list[int]:
    """
    start 위치에서 steps 칸 (양수 또는 음수) 진행 시 거치는 모든 노드 시퀀스.
    반환값[0] = start, 반환값[-1] = 최종 위치.
    지름길이 있는 모서리에 정확히 "도착"하면 자동으로 지름길을 택한다 (편의 기본값).
    """
    if steps == 0:
        return [start]
    path: list[int] = [start]
    pos = start
    if steps > 0:
        for i in range(steps):
            # 현재 노드가 모서리이고 i==0(즉 이 모서리에 정확히 막 도착) 이면 지름길 사용 가능
            take_short = (i == 0 and is_corner(pos))
            pos = next_position(pos, take_shortcut=take_short)
            path.append(pos)
            if pos == GOAL:
                break
    else:
        # 빽도 (-1) — 단순 뒤로 가기. 출발선 이전이면 GOAL 처리하지 않음.
        # 표준 윷놀이 빽도 규칙: 1칸 뒤. 출발선 위에 있으면 적용 안 함.
        # 간단히 START(20) → 19, 19 → 18 ... 같이 외곽만 역행.
        for _ in range(-steps):
            pos = _prev_outer(pos)
            path.append(pos)
    return path


def _prev_outer(pos: int) -> int:
    """외곽에서 한 칸 뒤로. 안 가본 길이면 그대로."""
    OUTER_ORDER = [20, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]
    if pos in OUTER_ORDER:
        idx = OUTER_ORDER.index(pos)
        return OUTER_ORDER[(idx - 1) % len(OUTER_ORDER)]
    return pos  # 지름길 내부에서는 빽도 무효 (단순화)
