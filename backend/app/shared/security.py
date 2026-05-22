"""
보안 유틸리티 — 비밀번호 해싱, JWT 발급/검증.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt

from .config import JWT_ALGORITHM, JWT_EXPIRE_MINUTES, JWT_SECRET_KEY


# ----- 비밀번호 -----

def hash_password(plain: str) -> str:
    """평문 비밀번호를 bcrypt 로 해싱한다.

    bcrypt 는 입력의 첫 72바이트만 사용한다. UI 레벨에서 128자 제한이 있지만
    그래도 안전을 위해 명시적으로 잘라 인코딩한다.
    """
    pw_bytes = plain.encode("utf-8")[:72]
    hashed = bcrypt.hashpw(pw_bytes, bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    """평문 비밀번호가 해시와 일치하는지 확인한다."""
    try:
        return bcrypt.checkpw(plain.encode("utf-8")[:72], hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


# ----- JWT -----

def create_access_token(*, subject: str | int) -> str:
    """주어진 subject (보통 user id) 를 담은 JWT 액세스 토큰을 발급한다."""
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=JWT_EXPIRE_MINUTES)
    payload: dict[str, Any] = {
        "sub": str(subject),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """JWT 를 디코딩한다. 유효하지 않으면 jwt.PyJWTError 가 발생한다."""
    return jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
