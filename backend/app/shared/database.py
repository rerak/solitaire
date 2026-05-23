"""
SQLAlchemy 2.0 동기 엔진 + 세션 설정.

`init_db()` 는 앱 시작 시 한 번 호출되어 alembic 마이그레이션을 적용한다.
"""
from __future__ import annotations

from pathlib import Path

from sqlalchemy import create_engine, inspect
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


# alembic.ini 는 backend/ 루트에 있다. database.py 는 backend/app/shared/ 에 있으므로
# parent.parent.parent = backend/.
_ALEMBIC_INI = Path(__file__).resolve().parent.parent.parent / "alembic.ini"


def init_db() -> None:
    """alembic 마이그레이션을 head 까지 적용.

    동작:
    - 깨끗한 DB: 모든 마이그레이션을 처음부터 적용해 스키마 구축.
    - 이미 alembic 으로 관리 중인 DB: 누락된 새 마이그레이션만 적용.
    - alembic 도입 전부터 운영 중이던 DB (테이블은 있는데 alembic_version 없음):
      먼저 head 로 stamp 만 찍어 "현재 상태가 이미 head" 라고 표시한 뒤 종료.
      이후 추가될 마이그레이션부터는 정상 적용됨.
    """
    # alembic.config / command 는 import 비용이 있어 init 시점에만 로드.
    from alembic.config import Config

    from alembic import command

    # 모델 모듈을 import 해야 메타데이터에 등록됨 (alembic env.py 도 import 하지만
    # 안전을 위해 이중 보장).
    from . import models  # noqa: F401

    cfg = Config(str(_ALEMBIC_INI))

    inspector = inspect(engine)
    has_alembic_version = inspector.has_table("alembic_version")
    has_app_tables = inspector.has_table("users")

    if has_app_tables and not has_alembic_version:
        # 운영 환경에서 alembic 도입 전부터 살아있던 DB — 현재 스키마를 baseline
        # 으로 가정하고 stamp 만 찍는다. 컬럼이 부족한 경우는 별도 마이그레이션이
        # 필요 — 이 stopgap 은 그래서 _ensure_legacy_columns 로 보강.
        _ensure_legacy_columns()
        command.stamp(cfg, "head")
    else:
        command.upgrade(cfg, "head")

    # 운영자 슈퍼 계정 — 매 시작마다 idempotent 하게 보강.
    try:
        from ..scripts.seed_super import seed_super_account
        seed_super_account()
    except Exception:
        # 시드 실패가 앱 시작을 막아서는 안 됨 — 그냥 로깅하고 진행.
        import logging
        logging.getLogger(__name__).exception("[init_db] seed_super failed")


# alembic 도입 이전에 모델에 추가됐던 컬럼들을 위한 일회성 안전망.
# baseline migration 은 "현재 모델 = 현재 스키마" 라고 가정하므로, 운영 DB 가
# 이전 deploy 의 컬럼만 가지고 있다면 stamp 후에도 컬럼 부족으로 query 실패함.
# 한 번 stamp 가 찍히면 이후 deploy 부터는 새 alembic 마이그레이션을 통해
# 컬럼을 추가하는 게 정석이지만, 운영 DB 의 첫 번째 stamp 시점에 한해 보조.
_LEGACY_COLUMNS: list[tuple[str, str, str]] = [
    ("games", "game_type", "VARCHAR(16) NOT NULL DEFAULT 'solitaire'"),
    ("games", "score", "INTEGER NULL"),
    ("games", "lines", "INTEGER NULL"),
    ("games", "tetris_level", "INTEGER NULL"),
    ("games", "yutnori_finished_pieces", "INTEGER NULL"),
    ("games", "yutnori_player_count", "INTEGER NULL"),
]


def _ensure_legacy_columns() -> None:
    """stamp 이전의 prod DB 에 누락된 컬럼이 있으면 채워준다. idempotent."""
    from sqlalchemy import text

    dialect = engine.dialect.name
    inspector = inspect(engine)
    with engine.begin() as conn:
        for table, column, col_def in _LEGACY_COLUMNS:
            if not inspector.has_table(table):
                continue
            existing = {c["name"] for c in inspector.get_columns(table)}
            if column in existing:
                continue
            if dialect == "postgresql":
                conn.execute(
                    text(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {column} {col_def}")
                )
            else:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}"))


def get_db() -> Session:
    """FastAPI 의존성으로 사용. 요청마다 새 세션을 열고 끝나면 닫는다."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
