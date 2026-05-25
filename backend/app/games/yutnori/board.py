"""
윷놀이 보드 토폴로지 — 그래프 기반 (29 노드).

표준 한국식 윷놀이판 (외곽 20 + 대각선 4 + 중앙 1 + 중앙→도착 단축 3 + 예비 1):

        15  14  13  12  11  10
        16   24          22   9
        17       (28)         8
        18   23          21   7
        19                    6
        20   1   2   3   4    5
         (START/END)

룰:
  - 외곽 20칸을 반시계로 한 바퀴 도는 게 기본 (20 → 1 → 2 → ... → 19 → GOAL).
  - 모서리 5(우상), 10(좌상) 에 "정확히 도착" 했을 때만 대각선 지름길 선택 가능.
    지나가는 길에 있는 경우엔 무조건 외곽 진행.
  - 모서리 15(좌하) 는 표준 룰상 지름길 없음 — 외곽으로만.
  - 5 → 21 → 22 → (중앙 28) → 27 → 26 → GOAL  (대각선 1)
    10 → 23 → 24 → (중앙 28) → 27 → 26 → GOAL  (대각선 2)
  - 중앙(28) 진입 후엔 기본값으로 도착 방향(27 → 26 → GOAL) 직진.

자료구조:
  - NodeInfo: 각 노드마다 default_next + shortcut_next + is_corner_choice.
    그래프로 모델링해서 모든 경로 계산을 next_position 으로 통일.
  - compute_path(start, steps): steps 만큼 이동 시 거치는 노드 시퀀스. 양수면 전진,
    음수면 빽도. 시작점이 모서리면 i==0 에서 자동으로 지름길 진입 (편의 기본값).
  - prev_position: 빽도용 역행. 외곽은 인덱스 -1, 대각선은 _DIAG_PREV 테이블 lookup.
    중앙(28) 에서의 역행은 진입 경로 모호 → TR 쪽(22) 기본값 (정확한 추적은 piece 별
    이동 history 가 필요한데, 보통 게임 흐름상 거의 발생 X).

상수:
  - START = 20 (출발 = 도착 위치 공유)
  - GOAL = -1 (가상 노드, 완주한 말의 position)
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
    # 15 (왼쪽 아래 모서리) — 표준 윷놀이엔 이 모서리에 지름길이 없음. 외곽으로만 진행.
    15: NodeInfo(default_next=16),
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
        # 빽도 — 외곽이든 대각선이든 한 칸씩 들어온 길을 역행.
        for _ in range(-steps):
            nxt = prev_position(pos)
            if nxt == pos:
                # 역행 경로를 알 수 없는 자리 — 그대로 멈춤.
                break
            pos = nxt
            path.append(pos)
    return path


_OUTER_ORDER: Final = [20, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]

# 대각선 셀에서 빽도 시 "들어온 길" 한 칸 뒤. 사양:
#   "대각선 코스로 진입한 직후에서 백도가 나오면, 들어왔던 길을 역행하여 다시
#    모퉁이 방으로 돌아간다."
# 중앙(28)에서는 들어온 방향이 모호하지만 (TR 또는 TL) 일반적인 진입 경로인
# TR(22) 쪽으로 되돌아간다 — 정확한 추적은 향후 piece 별 이동 메모리 도입 필요.
_DIAG_PREV: Final = {
    21: 5,   # TR 대각 1st → TR 모퉁이
    22: 21,  # TR 대각 2nd → 1st
    23: 10,  # TL 대각 1st → TL 모퉁이
    24: 23,  # TL 대각 2nd → 1st
    28: 22,  # 중앙 → TR 대각 2nd (들어온 길 기본값)
    27: 28,  # 도착 직전 1 → 중앙
    26: 27,  # 도착 직전 2 → 1
}


def prev_position(pos: int) -> int:
    """1칸 역행. 외곽이면 외곽으로, 대각선이면 들어온 길을 따라."""
    if pos in _OUTER_ORDER:
        idx = _OUTER_ORDER.index(pos)
        return _OUTER_ORDER[(idx - 1) % len(_OUTER_ORDER)]
    return _DIAG_PREV.get(pos, pos)


def _prev_outer(pos: int) -> int:
    """이전 코드 호환용 — 새 코드는 prev_position 을 쓰세요."""
    return prev_position(pos)
