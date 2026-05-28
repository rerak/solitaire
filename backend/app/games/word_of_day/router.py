"""
오늘의 단어 — REST API.

엔드포인트 (모두 인증 불필요 — 게스트도 플레이 가능):
  GET  /api/word-of-day/today          → 오늘 정답의 메타 (단어는 비공개)
  POST /api/word-of-day/guess          → 단어 추측 → 유사도 / 순위
  GET  /api/word-of-day/give-up        → 정답 공개 (날짜 query 로 백 날짜도 가능)
  GET  /api/word-of-day/hint           → 일정 순위의 유사도 컷오프 (감 잡기용)

상태는 서버에 저장 X — 클라이언트가 localStorage 로 추측 이력 보관.
"""
from __future__ import annotations

from datetime import date as date_type
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import logic

router = APIRouter(prefix="/api/word-of-day", tags=["word-of-day"])


class TodayResponse(BaseModel):
    date: str  # YYYY-MM-DD
    total_targets: int  # 정답 후보 풀 크기 (안내용)
    vocab_size: int  # 추측 가능한 어휘 크기


class GuessRequest(BaseModel):
    word: str = Field(min_length=1, max_length=20)
    date: Optional[str] = None  # YYYY-MM-DD, 비우면 오늘


class GuessResponse(BaseModel):
    word: str
    similarity: float  # -1.0 ~ 1.0
    rank: Optional[int]  # 1..1000 또는 null
    is_correct: bool


class GiveUpResponse(BaseModel):
    date: str
    word: str


class HintResponse(BaseModel):
    date: str
    # 특정 순위의 유사도 — 사용자가 "5위면 유사도가 얼마쯤 되는지" 감 잡기용.
    hints: list[dict]  # [{ rank: 1, similarity: 0.85 }, ...]


class NearestResponse(BaseModel):
    date: str
    # 정답에 가장 가까운 상위 N개 단어 (rank 1 = 정답 자신).
    words: list[dict]  # [{ rank: 1, word: "달러", similarity: 1.0 }, ...]


def _parse_date(s: Optional[str]) -> date_type:
    if not s:
        return date_type.today()
    try:
        return date_type.fromisoformat(s)
    except ValueError:
        raise HTTPException(status_code=400, detail="잘못된 날짜 형식 (YYYY-MM-DD)")


@router.get("/today", response_model=TodayResponse)
def today() -> TodayResponse:
    from .embeddings import get_embeddings

    today_d = date_type.today()
    embs = get_embeddings()
    return TodayResponse(
        date=today_d.isoformat(),
        total_targets=logic.total_targets(),
        vocab_size=len(embs.words),
    )


@router.post("/guess", response_model=GuessResponse)
def guess(req: GuessRequest) -> GuessResponse:
    d = _parse_date(req.date)
    target = logic.target_for(d)
    word = req.word.strip()
    if not word:
        raise HTTPException(status_code=400, detail="단어를 입력해 주세요.")
    result = logic.evaluate_guess(target, word)
    if result is None:
        # 어휘에 없는 단어 — 404 가 의미상 맞지만, 클라이언트에서 처리 편의 위해
        # 400 + 메시지로 통일. 호출자가 alert / 토스트로 보여줌.
        raise HTTPException(
            status_code=400, detail=f"'{word}' 은(는) 사전에 없는 단어입니다."
        )
    return GuessResponse(
        word=result.word,
        similarity=result.similarity,
        rank=result.rank,
        is_correct=result.is_correct,
    )


@router.get("/give-up", response_model=GiveUpResponse)
def give_up(date: Optional[str] = None) -> GiveUpResponse:
    d = _parse_date(date)
    return GiveUpResponse(date=d.isoformat(), word=logic.target_for(d))


@router.get("/hint", response_model=HintResponse)
def hint(date: Optional[str] = None) -> HintResponse:
    """순위 1, 10, 100, 1000 위의 유사도 컷오프. 절대 정답을 공개하지 않음."""
    from .embeddings import get_embeddings, get_top_n_cache

    d = _parse_date(date)
    target = logic.target_for(d)
    embs = get_embeddings()
    top_map = get_top_n_cache(target, 1000)
    # rank → word 역인덱스
    rank_to_word: dict[int, str] = {r: w for w, r in top_map.items()}
    hints = []
    for rank in (2, 10, 100, 1000):  # 1위는 target 자신이라 제외
        word = rank_to_word.get(rank)
        if word is None:
            continue
        sim = embs.similarity(target, word)
        if sim is None:
            continue
        hints.append({"rank": rank, "similarity": round(sim, 4)})
    return HintResponse(date=d.isoformat(), hints=hints)


@router.get("/nearest", response_model=NearestResponse)
def nearest(date: Optional[str] = None) -> NearestResponse:
    """정답에 가장 가까운 상위 10개 단어 (rank 1 = 정답 자신).

    정답을 직접 노출하므로 클라이언트는 게임 종료(정답/포기) 후에만 호출한다.
    (이미 /give-up 으로 정답이 공개되는 흐름이라 노출 수준 동일.)
    """
    from .embeddings import get_embeddings

    d = _parse_date(date)
    target = logic.target_for(d)
    embs = get_embeddings()
    pairs = embs.top_n_similar_to(target, n=10)
    words = [
        {"rank": i + 1, "word": w, "similarity": round(sim, 4)}
        for i, (w, sim) in enumerate(pairs)
    ]
    return NearestResponse(date=d.isoformat(), words=words)
