"""
SQLAlchemy 2.0 동기 엔진 + 세션 설정.

`init_db()` 는 앱 시작 시 한 번 호출해 테이블을 생성한다.
"""
from __future__ import annotations

from sqlalchemy import create_engine, inspect, text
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
    """모델에 등록된 모든 테이블을 생성한다 (이미 존재하면 무시).
    그 뒤 누락된 컬럼이 있으면 ALTER TABLE 로 추가 — create_all 은 새 테이블만
    만들고 컬럼 추가를 못 하기 때문에, 마이그레이션 도구 도입 전까지의 임시
    안전장치.
    """
    # 모델 모듈을 import 해야 Base.metadata 에 등록된다
    from . import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    _ensure_columns()


# 운영 DB 에 누락된 컬럼을 모델 정의 기준으로 추가. 이미 존재하면 no-op.
# alembic 도입 전 임시 — 컬럼 추가는 안전하지만 컬럼 삭제/타입 변경은 해 주지 않음.
_REQUIRED_COLUMNS: list[tuple[str, str, str]] = [
    # (table, column, postgres_type)
    ("games", "game_type", "VARCHAR(16) NOT NULL DEFAULT 'solitaire'"),
    ("games", "score", "INTEGER NULL"),
    ("games", "lines", "INTEGER NULL"),
    ("games", "tetris_level", "INTEGER NULL"),
    ("games", "yutnori_finished_pieces", "INTEGER NULL"),
    ("games", "yutnori_player_count", "INTEGER NULL"),
]


def _ensure_columns() -> None:
    """누락 컬럼 추가. Postgres 는 ADD COLUMN IF NOT EXISTS, SQLite 는 inspect 로 체크."""
    dialect = engine.dialect.name
    inspector = inspect(engine)
    with engine.begin() as conn:
        for table, column, col_def in _REQUIRED_COLUMNS:
            if not inspector.has_table(table):
                continue
            existing = {c["name"] for c in inspector.get_columns(table)}
            if column in existing:
                continue
            if dialect == "postgresql":
                conn.execute(
                    text(f'ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {column} {col_def}')
                )
            elif dialect == "sqlite":
                # SQLite 는 NOT NULL + DEFAULT 둘 다 있으면 받아줌. DEFAULT 만 있으면 NULL 채움.
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}"))
            else:
                # 알 수 없는 dialect — 시도만 함.
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}"))


def get_db() -> Session:
    """FastAPI 의존성으로 사용. 요청마다 새 세션을 열고 끝나면 닫는다."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
