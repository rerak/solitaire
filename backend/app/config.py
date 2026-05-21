"""
환경 설정.

운영 환경에서는 환경 변수로 `JWT_SECRET_KEY` 를 반드시 덮어쓰세요.
"""
from __future__ import annotations

import os
import secrets
from pathlib import Path


# 백엔드 루트 (backend/) 디렉토리
BACKEND_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_ROOT / ".data"
DATA_DIR.mkdir(exist_ok=True)


# JWT 서명에 쓰이는 비밀 키.
# 환경 변수가 없으면 매 실행마다 새로 생성한다 (dev 전용 — 재시작 시 토큰 무효화).
JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY") or secrets.token_urlsafe(48)

JWT_ALGORITHM: str = "HS256"

# 액세스 토큰 만료 시간 (분). 기본 7일.
JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", str(60 * 24 * 7)))

# SQLite DB 파일 경로
DATABASE_URL: str = os.getenv(
    "DATABASE_URL",
    f"sqlite:///{(DATA_DIR / 'solitaire.db').as_posix()}",
)

# Vite dev 서버 origin (CORS 허용 대상)
CORS_ORIGINS: list[str] = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
