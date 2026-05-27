"""
한국어 단어 임베딩 로딩 + 코사인 유사도 계산.

데이터 출처: Facebook FastText `cc.ko.300.vec.gz` (CC BY-SA 3.0) 의 상위 2만 명사를
추출한 사전계산 파일. 12MB float16 numpy + words.json.

런타임 동작:
  - 서버 첫 요청 시 lazy load (numpy memmap 으로 OS 페이지 캐시 활용)
  - L2-정규화한 벡터를 저장 → 코사인 유사도 = 단순 내적
  - 가장 가까운 N개 추출: np.argpartition 로 O(V) (정렬 X, 빠름)

메모리: ~12MB float16 + 20k 단어 set 등 → 총 ~15MB.
"""
from __future__ import annotations

import json
import logging
from functools import lru_cache
from pathlib import Path

import numpy as np

log = logging.getLogger(__name__)

DATA_DIR = Path(__file__).resolve().parent / "data"
VECTORS_PATH = DATA_DIR / "vectors.npy"
WORDS_PATH = DATA_DIR / "words.json"
TARGETS_PATH = DATA_DIR / "targets.json"


class Embeddings:
    """단어 → 벡터 매핑 + 유사도 / 랭킹 쿼리."""

    def __init__(self, vectors: np.ndarray, words: list[str]) -> None:
        # L2 정규화 (코사인 유사도 = 내적 으로 단순화). float32 로 변환해 정확도 ↑.
        self.words: list[str] = words
        self.word_to_idx: dict[str, int] = {w: i for i, w in enumerate(words)}
        v32 = vectors.astype(np.float32)
        norms = np.linalg.norm(v32, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        self.vectors: np.ndarray = v32 / norms  # shape (V, D), L2-normalized

    def has(self, word: str) -> bool:
        return word in self.word_to_idx

    def similarity(self, a: str, b: str) -> float | None:
        """두 단어의 코사인 유사도. 둘 중 하나라도 어휘에 없으면 None."""
        ia = self.word_to_idx.get(a)
        ib = self.word_to_idx.get(b)
        if ia is None or ib is None:
            return None
        return float(self.vectors[ia] @ self.vectors[ib])

    def top_n_similar_to(self, target: str, n: int = 1000) -> list[tuple[str, float]]:
        """target 과 가장 유사한 상위 n개. target 자신은 1위로 포함됨.

        argpartition + sort 로 전체 정렬 없이 빠르게 추출.
        """
        idx = self.word_to_idx.get(target)
        if idx is None:
            return []
        sims = self.vectors @ self.vectors[idx]  # (V,)
        # 상위 n+1 개 (target 본인 포함될 수 있음) 인덱스를 부분 정렬로 추출
        if n + 1 >= len(sims):
            top_idx = np.argsort(-sims)
        else:
            partial = np.argpartition(-sims, n + 1)[: n + 1]
            top_idx = partial[np.argsort(-sims[partial])]
        return [(self.words[i], float(sims[i])) for i in top_idx[:n]]


@lru_cache(maxsize=1)
def get_embeddings() -> Embeddings:
    """프로세스당 1회 로드 (lazy). 모듈 import 시점엔 로드 X."""
    log.info("[word_of_day] loading embeddings from %s", VECTORS_PATH)
    vectors = np.load(VECTORS_PATH)
    with open(WORDS_PATH, encoding="utf-8") as f:
        words = json.load(f)
    log.info("[word_of_day] loaded %d words, %s", len(words), vectors.shape)
    return Embeddings(vectors, words)


@lru_cache(maxsize=1)
def get_target_words() -> list[str]:
    """매일 정답 후보 단어 풀."""
    with open(TARGETS_PATH, encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=64)
def get_top_n_cache(target: str, n: int = 1000) -> dict[str, int]:
    """target 의 top-N 이웃을 `word → rank(1-indexed)` 딕셔너리로.

    매일 같은 target 으로 수많은 guess 가 들어오므로 한 번 계산해 캐싱.
    rank=1 은 target 자기 자신 (가장 닮은 단어 = 본인).
    """
    embs = get_embeddings()
    pairs = embs.top_n_similar_to(target, n=n)
    return {w: i + 1 for i, (w, _) in enumerate(pairs)}
