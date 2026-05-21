"""
FastAPI 의존성 모음.

- `get_db` : 요청마다 DB 세션
- `get_current_user` : Authorization: Bearer <token> 검증 후 User 반환
"""
from __future__ import annotations

from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import User
from .security import decode_access_token


# auto_error=False 로 두어, 헤더 누락 시에도 우리가 직접 401 을 발급한다.
# (기본 동작은 403 이지만 우리는 "인증 필요" 의 의미로 401 을 쓰고 싶다.)
bearer_scheme = HTTPBearer(auto_error=False)


DbSession = Annotated[Session, Depends(get_db)]
"""라우터 시그니처에서 `db: DbSession` 로 받기 위한 헬퍼 타입."""


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: DbSession,
) -> User:
    """현재 인증된 사용자를 돌려준다.

    헤더가 없거나 토큰이 유효하지 않으면 401 Unauthorized.
    """
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="인증되지 않은 사용자입니다.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if credentials is None:
        raise unauthorized

    try:
        payload = decode_access_token(credentials.credentials)
        user_id_raw = payload.get("sub")
        if user_id_raw is None:
            raise unauthorized
        user_id = int(user_id_raw)
    except (jwt.PyJWTError, ValueError):
        raise unauthorized from None

    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
"""라우터 시그니처에서 `user: CurrentUser` 로 받기 위한 헬퍼 타입."""
