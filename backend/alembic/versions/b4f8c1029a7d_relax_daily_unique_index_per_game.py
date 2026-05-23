"""relax daily unique index — per (user, game, date) instead of (user, date)

Revision ID: b4f8c1029a7d
Revises: a15721112b20
Create Date: 2026-05-23 23:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import text


revision: str = 'b4f8c1029a7d'
down_revision: Union[str, Sequence[str], None] = 'a15721112b20'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 기존: (user_id, daily_date) 유니크 — 하루 한 게임만 가능
    # 변경: (user_id, game_type, daily_date) — 하루에 게임 종류별 한 번씩 가능
    op.drop_index('ux_games_user_daily_date', table_name='games')
    bind = op.get_bind()
    dialect = bind.dialect.name
    if dialect == 'postgresql':
        op.execute(
            "CREATE UNIQUE INDEX ux_games_user_game_daily_date "
            "ON games (user_id, game_type, daily_date) "
            "WHERE is_daily = TRUE"
        )
    else:
        # SQLite (테스트/로컬)
        op.execute(
            "CREATE UNIQUE INDEX ux_games_user_game_daily_date "
            "ON games (user_id, game_type, daily_date) "
            "WHERE is_daily = 1"
        )


def downgrade() -> None:
    op.drop_index('ux_games_user_game_daily_date', table_name='games')
    bind = op.get_bind()
    dialect = bind.dialect.name
    if dialect == 'postgresql':
        op.execute(
            "CREATE UNIQUE INDEX ux_games_user_daily_date "
            "ON games (user_id, daily_date) "
            "WHERE is_daily = TRUE"
        )
    else:
        op.execute(
            "CREATE UNIQUE INDEX ux_games_user_daily_date "
            "ON games (user_id, daily_date) "
            "WHERE is_daily = 1"
        )
