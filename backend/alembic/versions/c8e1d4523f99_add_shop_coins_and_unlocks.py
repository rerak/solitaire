"""add users.coins + user_unlocks table

Revision ID: c8e1d4523f99
Revises: b4f8c1029a7d
Create Date: 2026-05-23 23:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c8e1d4523f99'
down_revision: Union[str, Sequence[str], None] = 'b4f8c1029a7d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('coins', sa.Integer(), nullable=False, server_default='0'),
    )
    op.create_table(
        'user_unlocks',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False, index=True),
        sa.Column('item_id', sa.String(length=64), nullable=False),
        sa.Column('unlocked_at', sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint('user_id', 'item_id', name='ux_user_unlocks_user_item'),
    )


def downgrade() -> None:
    op.drop_table('user_unlocks')
    op.drop_column('users', 'coins')
