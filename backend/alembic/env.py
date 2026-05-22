"""Alembic 환경 — 프로젝트의 Base.metadata 와 DATABASE_URL 을 그대로 사용."""
from __future__ import annotations

from logging.config import fileConfig

from alembic import context

# 프로젝트 메타데이터 + 엔진 import — alembic 가 모델을 인식해 autogenerate 가능.
from app.shared import models  # noqa: F401  (모델 등록 부수효과 필요)
from app.shared.config import DATABASE_URL
from app.shared.database import Base, engine

config = context.config

# .ini 의 sqlalchemy.url 값은 무시하고 런타임 DATABASE_URL 을 사용.
config.set_main_option("sqlalchemy.url", DATABASE_URL)

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """SQL 만 출력. 보통 CI/CD 디버깅용."""
    context.configure(
        url=DATABASE_URL,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """실제 DB 에 마이그레이션 적용."""
    with engine.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            # 컬럼 타입 변경도 감지 (예: Integer → BigInteger).
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
