"""
오늘의 단어 — 게임 로직 (날짜 → 정답 단어, 추측 → 결과).

핵심:
  - 정답 선정: hash(YYYY-MM-DD) % len(targets) → 모든 사용자가 같은 날 같은 단어.
  - 날짜 기준: 한국 표준시(KST) 자정 = UTC 15:00 에 정답 교체 (실제 꼬맨틀과 동일).
  - 추측 결과: 유사도 (-1.0~1.0) + 순위 (top-1000 안에 있으면 그 순위, 아니면 null).
  - 정답 일치 검사: 정확한 string 매칭.
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone

from .embeddings import get_embeddings, get_target_words, get_top_n_cache

# 한국 표준시 — 정답은 KST 자정마다 교체.
KST = timezone(timedelta(hours=9))


def kst_today() -> date:
    """현재 KST 기준 날짜. 서버 timezone(UTC) 과 무관하게 일관."""
    return datetime.now(KST).date()


@dataclass
class GuessResult:
    word: str
    similarity: float  # 코사인 유사도 (-1.0 ~ 1.0)
    rank: int | None  # top-1000 안의 순위 (1=가장 가까움, None=1000위 밖)
    is_correct: bool


def target_for(d: date) -> str:
    """YYYY-MM-DD → 그 날의 정답 단어. 결정적."""
    targets = get_target_words()
    # SHA-256 으로 hash 분포 균등화 (Python 내장 hash 는 PYTHONHASHSEED 에 영향받음).
    key = d.isoformat().encode()
    h = int.from_bytes(hashlib.sha256(key).digest()[:8], "big")
    return targets[h % len(targets)]


def evaluate_guess(target: str, guess: str) -> GuessResult | None:
    """guess 단어가 어휘에 있으면 GuessResult, 없으면 None.

    None 반환 시 호출자가 "사전에 없는 단어" 안내.
    """
    embs = get_embeddings()
    if not embs.has(guess):
        return None

    is_correct = guess == target
    sim = embs.similarity(target, guess)
    if sim is None:
        return None

    top_n_map = get_top_n_cache(target, 1000)
    rank = top_n_map.get(guess)

    return GuessResult(
        word=guess,
        similarity=sim,
        rank=rank,
        is_correct=is_correct,
    )


def total_targets() -> int:
    return len(get_target_words())
