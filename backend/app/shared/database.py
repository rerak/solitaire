"""
SQLAlchemy 2.0 동기 엔진 + 세션 설정.

`init_db()` 는 앱 시작 시 한 번 호출해 테이블을 생성한다.
"""
from __future__ import annotations

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import DATABASE_URL


# SQLite 멀티스레드 안전을 위해 check_same_thread=False
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
    echo=False,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class Base(DeclarativeBase):
    """모든 ORM 모델의 베이스 클래스."""

    pass


def init_db() -> None:
    """모델에 등록된 모든 테이블을 생성한다 (이미 존재하면 무시)."""
    # 모델 모듈을 import 해야 Base.metadata 에 등록된다
    from . import models  # noqa: F401

    Base.metadata.create_all(bind=engine)


def get_db() -> Session:
    """FastAPI 의존성으로 사용. 요청마다 새 세션을 열고 끝나면 닫는다."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
