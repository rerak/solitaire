"""
사용자 RPG 진행 — 누적 XP → 레벨.

레벨 공식: `xp_for_level(L) = 50 * (L-1) * L`
  - L=1: 0 (시작)
  - L=2: 100
  - L=3: 300
  - L=4: 600
  - L=5: 1000
  - L=10: 4500
  - L=20: 19000

게임당 XP 는 `xp_for_game()` 에서 계산.
"""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy.orm import Session

from ..models import User


def xp_for_level(level: int) -> int:
    """주어진 레벨 도달에 필요한 누적 XP 임계값."""
    if level <= 1:
        return 0
    return 50 * (level - 1) * level


def level_from_xp(xp: int) -> int:
    """누적 XP 에서 현재 레벨을 도출. 최소 1."""
    if xp < 100:
        return 1
    # L*(L-1) <= xp/50 → L = floor((1 + sqrt(1 + 4*xp/50)) / 2)
    import math

    return int((1 + math.sqrt(1 + 4 * xp / 50)) / 2)


@dataclass(frozen=True)
class ProgressionSnapshot:
    """현재 진행 상태 — API 응답에 사용."""
    total_xp: int
    level: int
    xp_into_level: int  # 현재 레벨 시작점부터의 XP
    xp_needed: int  # 다음 레벨까지 필요한 XP 총량 (xp_into_level + remaining = xp_needed)

    @classmethod
    def from_xp(cls, total_xp: int) -> ProgressionSnapshot:
        level = level_from_xp(total_xp)
        floor = xp_for_level(level)
        ceil = xp_for_level(level + 1)
        return cls(
            total_xp=total_xp,
            level=level,
            xp_into_level=total_xp - floor,
            xp_needed=ceil - floor,
        )


@dataclass(frozen=True)
class XpReward:
    """게임 종료로 얻은 보상 — API 응답에 포함되어 클라이언트가 토스트로 표시."""
    amount: int
    source: str  # 'solitaire-win', 'tetris-score', ...
    leveled_up: bool
    new_level: int  # 적립 후의 현재 레벨


def xp_for_game(
    game_type: str,
    *,
    won: bool = False,
    score: int | None = None,
    is_daily: bool = False,
    breakout_level: int | None = None,
) -> tuple[int, str]:
    """게임 종료 paylod 로 얻을 XP 양과 source 라벨을 반환.

    의도적으로 게임 종류별 균형을 다르게:
    - 솔리테어/FreeCell: 승리시 큰 XP, 패배도 소폭
    - 일일 챌린지 승리: 보너스
    - 테트리스: 점수 비례 (cap)
    - 윷놀이: 인원 무관 승리 80, 패배 20
    - 벽돌깨기: 클리어한 스테이지 × 30 + 완전 클리어 보너스
    """
    if game_type == "solitaire":
        if is_daily and won:
            return 100, "solitaire-daily-win"
        if won:
            return 50, "solitaire-win"
        return 10, "solitaire-loss"
    if game_type == "freecell":
        if won:
            return 60, "freecell-win"
        return 15, "freecell-loss"
    if game_type == "tetris":
        # 점수 100당 1 XP, 최대 200
        base = min(200, (score or 0) // 100)
        return max(5, base), "tetris-score"
    if game_type == "tetris-multi":
        # 대전 승리는 큰 보상, 패배는 노력값. 점수도 약간 반영.
        score_bonus = min(80, (score or 0) // 200)
        if won:
            return 120 + score_bonus, "tetris-multi-win"
        return 30 + score_bonus, "tetris-multi-loss"
    if game_type == "g2048":
        # 2048 점수 ~ 20000 범위. 점수 200당 1 XP. 우승 (2048 달성) 보너스 80.
        base = min(150, (score or 0) // 200)
        if won:
            base += 80
        return max(5, base), "2048-score"
    if game_type == "match3":
        # Match-3 — 25 moves 라 점수는 보통 500~5000 범위. 점수 50당 1 XP, cap 150.
        base = min(150, (score or 0) // 50)
        if won:
            base += 30
        return max(5, base), "match3-score"
    if game_type == "yutnori":
        return (80, "yutnori-win") if won else (20, "yutnori-loss")
    if game_type == "breakout":
        # 도달 스테이지마다 30, 모두 클리어 시 50 보너스
        base = max(1, breakout_level or 1) * 30
        if won:
            base += 50
        return base, "breakout-run"
    if game_type == "minesweeper":
        # 승리 시 50, 패배 시 5
        return (60, "minesweeper-win") if won else (5, "minesweeper-loss")
    if game_type == "sudoku":
        # 승리 시 점수 비례 + 보너스. 패배는 거의 없음 (시간만 흐름).
        if won:
            base = min(120, (score or 0) // 40)
            return max(40, base), "sudoku-win"
        return 5, "sudoku-loss"
    if game_type == "wordoftheday":
        # 정답까지의 추측 횟수가 적을수록 보상 ↑. 항상 won=True 로 호출됨.
        # 1-3회: 200, 4-7회: 150, 8-15회: 100, 16-30회: 60, 31+: 40.
        # 추측 횟수는 score 가 아니라 별도 인자가 없으므로 default base 40 + 보너스 hard-cap.
        # (정확한 횟수는 다른 경로로 보고 — 여기선 일률 80).
        return 80, "wordoftheday-win"
    return 0, "unknown"


def grant_xp(db: Session, user: User, amount: int, source: str) -> XpReward:
    """user 의 total_xp 를 amount 만큼 증가시키고, 레벨업 여부 보고.

    동시에 코인을 적립한다 — XP 의 ~30% (소수 절상). 게임플레이가 코인 적립의
    유일한 경로이므로 비율을 보수적으로.
    """
    if amount <= 0:
        return XpReward(amount=0, source=source, leveled_up=False, new_level=level_from_xp(user.total_xp))
    before_level = level_from_xp(user.total_xp)
    user.total_xp = (user.total_xp or 0) + amount
    after_level = level_from_xp(user.total_xp)
    # 코인 적립 — XP 의 30%, 최소 1
    coins_earned = max(1, (amount * 3) // 10)
    user.coins = (user.coins or 0) + coins_earned
    db.flush()
    return XpReward(
        amount=amount,
        source=source,
        leveled_up=after_level > before_level,
        new_level=after_level,
    )


