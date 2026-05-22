"""
ORM 모델.
"""
from __future__ import annotations

from datetime import UTC, date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def _utcnow() -> datetime:
    return datetime.now(UTC)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    # RPG 진행: 누적 XP. 레벨은 코드에서 파생 (xp/level 공식은 services/progression).
    total_xp: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")

    def __repr__(self) -> str:  # pragma: no cover
        return f"<User id={self.id} email={self.email!r}>"


class Game(Base):
    """완료된 게임 한 판의 기록.

    게임 종류(`game_type`)별로 사용하는 컬럼이 다르다:
    - solitaire: difficulty, won, moves, is_daily, daily_date
    - tetris:    score, lines, tetris_level
    - yutnori:   yutnori_finished_pieces, yutnori_player_count

    공통: duration_seconds, completed_at.
    """

    __tablename__ = "games"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)

    # 'solitaire' | 'tetris'
    game_type: Mapped[str] = mapped_column(
        String(16), nullable=False, default="solitaire", index=True,
    )

    # --- 솔리테어 ---
    # 'easy' | 'normal' | 'hard' | 'expert' (테트리스는 'standard')
    difficulty: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    won: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    moves: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_daily: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    daily_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    # --- 테트리스 ---
    score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    lines: Mapped[int | None] = mapped_column(Integer, nullable=True)
    tetris_level: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # --- 윷놀이 ---
    # 게임 종료 시점의 본인 완주 말 개수 (0..4). 4 면 won=True.
    yutnori_finished_pieces: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # 그 게임의 총 플레이어 수 (2/3/4)
    yutnori_player_count: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # --- 벽돌깨기 ---
    # 한 게임 동안 줍은 아이템 개수.
    # 다른 컬럼은 공용으로 재활용: score=점수, lines=깬 벽돌 수, tetris_level=도달 스테이지.
    breakout_items_collected: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # --- 공통 ---
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    __table_args__ = (
        # 한 유저는 하루에 일일 챌린지 한 번만 — 부분 유니크 인덱스.
        # SQLite 와 Postgres 가 boolean 리터럴이 달라서(0/1 vs TRUE/FALSE)
        # 두 dialect 의 where 절을 모두 지정한다. 사용 안 되는 쪽은 자동으로 무시됨.
        Index(
            "ux_games_user_daily_date",
            "user_id",
            "daily_date",
            unique=True,
            sqlite_where=text("is_daily = 1"),
            postgresql_where=text("is_daily = TRUE"),
        ),
    )


class AchievementUnlock(Base):
    """잠금 해제된 도전과제 기록.

    카탈로그(이름/설명/조건)는 코드에 두고, DB에는 잠금 해제 사실만 저장한다.
    """

    __tablename__ = "achievement_unlocks"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "code", name="ux_unlocks_user_code"),
    )
