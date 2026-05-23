"""add friend_requests table + mirror existing UserFriend rows to be mutual

Revision ID: e3c91f24a5d8
Revises: d5e2a18c6b40
Create Date: 2026-05-24 01:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'e3c91f24a5d8'
down_revision: Union[str, Sequence[str], None] = 'd5e2a18c6b40'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 새 friend_requests 테이블
    op.create_table(
        'friend_requests',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('from_user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('to_user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column(
            'status', sa.String(length=16), nullable=False, server_default='pending',
        ),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('resolved_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index('ix_friend_requests_from', 'friend_requests', ['from_user_id'])
    op.create_index('ix_friend_requests_to', 'friend_requests', ['to_user_id'])

    # 같은 (from, to) 에 pending 이 둘 있으면 안 됨 — 부분 unique index.
    bind = op.get_bind()
    dialect = bind.dialect.name
    if dialect == 'postgresql':
        op.execute(
            "CREATE UNIQUE INDEX ux_friend_requests_pending "
            "ON friend_requests (from_user_id, to_user_id) "
            "WHERE status = 'pending'"
        )
    else:
        op.execute(
            "CREATE UNIQUE INDEX ux_friend_requests_pending "
            "ON friend_requests (from_user_id, to_user_id) "
            "WHERE status = 'pending'"
        )

    # 기존 단방향 UserFriend rows 를 mutual 로 보강 — A→B 만 있으면 B→A 도 추가.
    # 이미 양쪽 있으면 INSERT 가 PK 충돌로 무시 (ON CONFLICT DO NOTHING).
    if dialect == 'postgresql':
        op.execute(
            """
            INSERT INTO user_friends (user_id, friend_id, added_at)
            SELECT uf.friend_id, uf.user_id, uf.added_at
            FROM user_friends uf
            ON CONFLICT (user_id, friend_id) DO NOTHING
            """
        )
    else:
        # SQLite — INSERT OR IGNORE
        op.execute(
            """
            INSERT OR IGNORE INTO user_friends (user_id, friend_id, added_at)
            SELECT uf.friend_id, uf.user_id, uf.added_at
            FROM user_friends uf
            """
        )


def downgrade() -> None:
    op.drop_index('ux_friend_requests_pending', table_name='friend_requests')
    op.drop_index('ix_friend_requests_to', table_name='friend_requests')
    op.drop_index('ix_friend_requests_from', table_name='friend_requests')
    op.drop_table('friend_requests')
