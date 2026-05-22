"""
환경 설정.

우선순위:
  1. OS 환경변수 (Render/Vercel 등 운영 환경)
  2. `backend/.env` 파일 (로컬 개발 시 비밀값 임시 저장)
  3. 코드에 적힌 기본값 (dev 전용)

운영 환경에서는 반드시 `JWT_SECRET_KEY` 와 `DATABASE_URL` 을 OS 환경변수로
설정하세요.
"""
from __future__ import annotations

import os
import secrets
from pathlib import Path

from dotenv import load_dotenv


# 백엔드 루트 (backend/) 디렉토리
BACKEND_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_ROOT / ".data"
DATA_DIR.mkdir(exist_ok=True)

# backend/.env 가 있으면 자동 로드 (없으면 무시).
# 운영 환경에서는 OS 환경변수가 우선이므로 영향 없음.
load_dotenv(BACKEND_ROOT / ".env")


# JWT 서명에 쓰이는 비밀 키.
# 환경 변수가 없으면 매 실행마다 새로 생성한다 (dev 전용 — 재시작 시 토큰 무효화).
JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY") or secrets.token_urlsafe(48)

JWT_ALGORITHM: str = "HS256"

# 액세스 토큰 만료 시간 (분). 기본 7일.
JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", str(60 * 24 * 7)))

# DB 연결 문자열.
# - 환경변수가 있으면 그걸 사용 (Neon Postgres 등)
# - 없으면 로컬 SQLite 파일을 fallback 으로 사용
DATABASE_URL: str = os.getenv(
    "DATABASE_URL",
    f"sqlite:///{(DATA_DIR / 'solitaire.db').as_posix()}",
)

# CORS 허용 origin 목록. 쉼표로 구분된 환경변수로 덮어쓸 수 있다 (운영용).
_default_cors = "http://localhost:5173,http://127.0.0.1:5173"
CORS_ORIGINS: list[str] = [
    o.strip() for o in os.getenv("CORS_ORIGINS", _default_cors).split(",") if o.strip()
]
