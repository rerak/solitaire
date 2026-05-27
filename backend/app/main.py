"""
Solitaire 백엔드 (FastAPI) 진입점.

실행:
  cd backend
  .\.venv\Scripts\activate                  # Windows
  uvicorn app.main:app --reload --port 8000

OpenAPI 문서: http://localhost:8000/docs
"""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .games.solitaire import daily_router as solitaire_daily
from .games.tetris_multi import router as tetris_multi_router
from .games.word_of_day import router as word_of_day_router
from .games.yutnori import router as yutnori_router
from .routers import achievements as achievements_router
from .routers import auth as auth_router
from .routers import character as character_router
from .routers import daily_missions as daily_missions_router
from .routers import friends as friends_router
from .routers import games as games_router
from .routers import leaderboards as leaderboards_router
from .routers import meta as meta_router
from .routers import notifications as notifications_router
from .routers import rooms as rooms_router
from .routers import rooms_ws as rooms_ws_router
from .routers import shop as shop_router
from .shared.config import CORS_ORIGINS
from .shared.database import init_db


@asynccontextmanager
async def lifespan(_: FastAPI):
    """앱 시작 시 DB 테이블을 만든다."""
    init_db()
    yield


app = FastAPI(
    title="Solitaire API",
    version="0.1.0",
    description="클론다이크 솔리테어 — 인증 / 테마 / 카드 디자인 / 사용자 설정",
    lifespan=lifespan,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", tags=["meta"])
def health() -> dict[str, str]:
    """서버가 살아있는지 확인하는 헬스 체크."""
    return {"status": "ok"}


app.include_router(auth_router.router)
app.include_router(games_router.router)
app.include_router(achievements_router.router)
app.include_router(solitaire_daily.router)
app.include_router(meta_router.router)
app.include_router(character_router.router)
app.include_router(daily_missions_router.router)
app.include_router(rooms_router.router)
app.include_router(leaderboards_router.router)
app.include_router(rooms_ws_router.ws_router)
app.include_router(notifications_router.router)
app.include_router(friends_router.router)
app.include_router(yutnori_router.router)
app.include_router(yutnori_router.ws_router)
app.include_router(tetris_multi_router.router)
app.include_router(tetris_multi_router.ws_router)
app.include_router(shop_router.router)
app.include_router(word_of_day_router.router)
