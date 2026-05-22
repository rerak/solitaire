"""
난이도 카탈로그.

서버에서는 주로 "유효성 검사" 와 "라벨 응답" 에 사용한다.
실제 게임 규칙(drawCount, recycleLimit) 은 프론트에서 동일 ID 기준으로 적용한다.
"""
from __future__ import annotations

from typing import Final, TypedDict


class DifficultyInfo(TypedDict):
    id: str
    name: str
    draw_count: int
    # -1 은 무제한
    recycle_limit: int
    description: str


DIFFICULTIES: Final[list[DifficultyInfo]] = [
    {
        "id": "easy",
        "name": "쉬움",
        "draw_count": 1,
        "recycle_limit": -1,
        "description": "스톡에서 1장씩 뽑고, 무제한 순환",
    },
    {
        "id": "normal",
        "name": "보통",
        "draw_count": 3,
        "recycle_limit": -1,
        "description": "스톡에서 3장씩 뽑고, 무제한 순환",
    },
    {
        "id": "hard",
        "name": "어려움",
        "draw_count": 3,
        "recycle_limit": 3,
        "description": "스톡에서 3장씩 뽑고, 3회까지 순환",
    },
    {
        "id": "expert",
        "name": "매우 어려움",
        "draw_count": 3,
        "recycle_limit": 1,
        "description": "스톡에서 3장씩 뽑고, 1회 순환만 허용",
    },
]

DIFFICULTY_IDS: Final[set[str]] = {d["id"] for d in DIFFICULTIES}

# 일일 챌린지는 항상 "보통" 난이도로 진행
DAILY_DIFFICULTY: Final[str] = "normal"


def is_valid_difficulty(value: str) -> bool:
    return value in DIFFICULTY_IDS
