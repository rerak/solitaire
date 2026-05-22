"""
도전과제 카탈로그.

각 도전과제는 코드(고정 식별자) + 사람이 읽을 라벨 + 평가 함수로 구성된다.
평가 함수는 통계 + 게임 기록을 받아 "잠금 해제 조건 충족" 여부를 돌려준다.
"""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Final

from ...games.solitaire.difficulty import DIFFICULTIES


@dataclass(frozen=True)
class AchievementStats:
    """평가 함수에 넘기는 미리 집계된 사용자 통계."""

    # --- 솔리테어 ---
    total_games: int
    total_wins: int
    current_streak: int
    best_streak: int
    fastest_win_seconds: int | None
    won_difficulties: set[str]
    daily_attempt_count: int
    daily_consecutive_days: int  # 어제까지 연속 도전 일수 (오늘 포함)

    # --- 테트리스 ---
    tetris_total_games: int
    tetris_best_score: int | None
    tetris_best_lines: int | None
    tetris_highest_level: int | None

    # --- 윷놀이 ---
    yutnori_total_games: int
    yutnori_total_wins: int
    yutnori_max_player_count_won: int | None  # 이긴 게임 중 가장 인원 많았던 경기 인원수

    # --- 벽돌깨기 ---
    breakout_total_games: int
    breakout_total_wins: int  # 모든 스테이지 클리어한 게임 수
    breakout_best_score: int | None
    breakout_total_bricks: int
    breakout_total_items: int

    # --- FreeCell ---
    freecell_total_games: int
    freecell_total_wins: int
    freecell_fastest_win_seconds: int | None
    freecell_best_moves: int | None


@dataclass(frozen=True)
class Achievement:
    code: str
    name: str
    description: str
    # 잠금 해제 조건. True 면 잠금 해제.
    check: Callable[[AchievementStats], bool]
    # 순서/그룹 — 화면에서 정렬할 때 사용
    group: str = "general"
    sort_order: int = 0


ACHIEVEMENTS: Final[list[Achievement]] = [
    # --- 누적 승리 ---
    Achievement(
        code="first_win",
        name="첫 승리",
        description="첫 게임을 승리로 끝내세요.",
        check=lambda s: s.total_wins >= 1,
        group="wins",
        sort_order=1,
    ),
    Achievement(
        code="win_5",
        name="5승",
        description="누적 5게임 승리.",
        check=lambda s: s.total_wins >= 5,
        group="wins",
        sort_order=2,
    ),
    Achievement(
        code="win_25",
        name="25승",
        description="누적 25게임 승리.",
        check=lambda s: s.total_wins >= 25,
        group="wins",
        sort_order=3,
    ),
    Achievement(
        code="win_100",
        name="센추리",
        description="누적 100게임 승리.",
        check=lambda s: s.total_wins >= 100,
        group="wins",
        sort_order=4,
    ),
    # --- 연승 ---
    Achievement(
        code="streak_5",
        name="5연승",
        description="5번 연속 승리.",
        check=lambda s: s.best_streak >= 5,
        group="streaks",
        sort_order=10,
    ),
    Achievement(
        code="streak_10",
        name="10연승",
        description="10번 연속 승리.",
        check=lambda s: s.best_streak >= 10,
        group="streaks",
        sort_order=11,
    ),
    # --- 스피드 ---
    Achievement(
        code="speed_60",
        name="스피드런",
        description="60초 이내로 승리.",
        check=lambda s: s.fastest_win_seconds is not None and s.fastest_win_seconds <= 60,
        group="speed",
        sort_order=20,
    ),
    # --- 난이도 ---
    Achievement(
        code="expert_win",
        name="엑스퍼트 마스터",
        description="매우 어려움 난이도에서 승리.",
        check=lambda s: "expert" in s.won_difficulties,
        group="difficulty",
        sort_order=30,
    ),
    Achievement(
        code="all_difficulties",
        name="전 난이도 정복",
        description="모든 난이도에서 1회 이상 승리.",
        check=lambda s: s.won_difficulties.issuperset({d["id"] for d in DIFFICULTIES}),
        group="difficulty",
        sort_order=31,
    ),
    # --- 일일 챌린지 ---
    Achievement(
        code="daily_7",
        name="주간 챌린저",
        description="일일 챌린지 7일 연속 도전.",
        check=lambda s: s.daily_consecutive_days >= 7,
        group="daily",
        sort_order=40,
    ),
    # --- 테트리스 ---
    Achievement(
        code="tetris_first_game",
        name="첫 블록",
        description="테트리스 한 판을 끝까지 플레이.",
        check=lambda s: s.tetris_total_games >= 1,
        group="tetris",
        sort_order=50,
    ),
    Achievement(
        code="tetris_score_1k",
        name="천 점 돌파",
        description="한 게임에서 1,000점 이상 획득.",
        check=lambda s: s.tetris_best_score is not None and s.tetris_best_score >= 1000,
        group="tetris",
        sort_order=51,
    ),
    Achievement(
        code="tetris_score_5k",
        name="오천 점 돌파",
        description="한 게임에서 5,000점 이상 획득.",
        check=lambda s: s.tetris_best_score is not None and s.tetris_best_score >= 5000,
        group="tetris",
        sort_order=52,
    ),
    Achievement(
        code="tetris_score_10k",
        name="만 점 돌파",
        description="한 게임에서 10,000점 이상 획득.",
        check=lambda s: s.tetris_best_score is not None and s.tetris_best_score >= 10000,
        group="tetris",
        sort_order=53,
    ),
    Achievement(
        code="tetris_lines_10",
        name="라인 클리어 마스터",
        description="한 게임에서 10라인 이상 클리어.",
        check=lambda s: s.tetris_best_lines is not None and s.tetris_best_lines >= 10,
        group="tetris",
        sort_order=54,
    ),
    Achievement(
        code="tetris_level_5",
        name="가속의 시대",
        description="한 게임에서 레벨 5 도달.",
        check=lambda s: s.tetris_highest_level is not None and s.tetris_highest_level >= 5,
        group="tetris",
        sort_order=55,
    ),
    # --- 윷놀이 ---
    Achievement(
        code="yutnori_first_game",
        name="첫 윷판",
        description="윷놀이 한 판을 끝까지 플레이.",
        check=lambda s: s.yutnori_total_games >= 1,
        group="yutnori",
        sort_order=60,
    ),
    Achievement(
        code="yutnori_first_win",
        name="윷잡이",
        description="윷놀이에서 처음으로 승리.",
        check=lambda s: s.yutnori_total_wins >= 1,
        group="yutnori",
        sort_order=61,
    ),
    Achievement(
        code="yutnori_win_5",
        name="5승 — 가문의 자랑",
        description="윷놀이 누적 5승.",
        check=lambda s: s.yutnori_total_wins >= 5,
        group="yutnori",
        sort_order=62,
    ),
    Achievement(
        code="yutnori_family_size",
        name="대가족 챔피언",
        description="4인 윷놀이에서 승리.",
        check=lambda s: s.yutnori_max_player_count_won is not None
        and s.yutnori_max_player_count_won >= 4,
        group="yutnori",
        sort_order=63,
    ),
    # --- 벽돌깨기 ---
    Achievement(
        code="breakout_first_game",
        name="첫 발사",
        description="벽돌깨기 한 판을 끝까지 플레이.",
        check=lambda s: s.breakout_total_games >= 1,
        group="breakout",
        sort_order=70,
    ),
    Achievement(
        code="breakout_score_1k",
        name="천 점 돌파",
        description="벽돌깨기 한 게임에서 1,000점 이상 획득.",
        check=lambda s: s.breakout_best_score is not None and s.breakout_best_score >= 1000,
        group="breakout",
        sort_order=71,
    ),
    Achievement(
        code="breakout_all_stages",
        name="스테이지 마스터",
        description="3 스테이지를 모두 클리어해 한 게임을 끝까지 깨세요.",
        check=lambda s: s.breakout_total_wins >= 1,
        group="breakout",
        sort_order=72,
    ),
    Achievement(
        code="breakout_item_hunter",
        name="아이템 헌터",
        description="누적 50개의 아이템을 줍기.",
        check=lambda s: s.breakout_total_items >= 50,
        group="breakout",
        sort_order=73,
    ),
    # --- FreeCell ---
    Achievement(
        code="freecell_first_win",
        name="첫 프리셀 클리어",
        description="FreeCell 한 판을 성공적으로 끝까지 풀기.",
        check=lambda s: s.freecell_total_wins >= 1,
        group="freecell",
        sort_order=80,
    ),
    Achievement(
        code="freecell_win_10",
        name="10승 - 자유의 달인",
        description="FreeCell 누적 10승.",
        check=lambda s: s.freecell_total_wins >= 10,
        group="freecell",
        sort_order=81,
    ),
    Achievement(
        code="freecell_speedrun",
        name="번개 같은 손",
        description="FreeCell 을 3분 이내에 클리어.",
        check=lambda s: s.freecell_fastest_win_seconds is not None
        and s.freecell_fastest_win_seconds <= 180,
        group="freecell",
        sort_order=82,
    ),
    Achievement(
        code="freecell_efficient",
        name="효율의 미학",
        description="100수 이내로 FreeCell 클리어.",
        check=lambda s: s.freecell_best_moves is not None and s.freecell_best_moves <= 100,
        group="freecell",
        sort_order=83,
    ),
]


ACHIEVEMENT_BY_CODE: Final[dict[str, Achievement]] = {a.code: a for a in ACHIEVEMENTS}
