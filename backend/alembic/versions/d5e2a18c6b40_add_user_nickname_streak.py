"""add users.display_name, login_streak, last_login_date

Revision ID: d5e2a18c6b40
Revises: c8e1d4523f99
Create Date: 2026-05-24 00:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd5e2a18c6b40'
down_revision: Union[str, Sequence[str], None] = 'c8e1d4523f99'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('display_name', sa.String(length=40), nullable=True),
    )
    op.add_column(
        'users',
        sa.Column('login_streak', sa.Integer(), nullable=False, server_default='0'),
    )
    op.add_column(
        'users',
        sa.Column('last_login_date', sa.Date(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column('users', 'last_login_date')
    op.drop_column('users', 'login_streak')
    op.drop_column('users', 'display_name')
