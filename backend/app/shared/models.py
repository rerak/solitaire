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
    # 사용자 표시명 — 비어있으면 email 의 앞부분을 fallback 으로 사용.
    display_name: Mapped[str | None] = mapped_column(String(40), nullable=True)
    # RPG 진행: 누적 XP. 레벨은 코드에서 파생 (xp/level 공식은 services/progression).
    total_xp: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    # 상점 통화 — 게임 완료 시 적립, 잠금 해제 시 차감.
    coins: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    # 로그인 streak — 매일 첫 /me 호출 시 갱신.
    login_streak: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    last_login_date: Mapped[date | None] = mapped_column(Date, nullable=True)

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
        # 한 유저는 하루에 게임 종류별로 일일 챌린지 한 번씩 — 부분 유니크 인덱스.
        # SQLite 와 Postgres 가 boolean 리터럴이 달라서(0/1 vs TRUE/FALSE)
        # 두 dialect 의 where 절을 모두 지정한다.
        Index(
            "ux_games_user_game_daily_date",
            "user_id",
            "game_type",
            "daily_date",
            unique=True,
            sqlite_where=text("is_daily = 1"),
            postgresql_where=text("is_daily = TRUE"),
        ),
    )


class UserCharacter(Base):
    """플레이어 아바타 — 3D 허브에서 걸어다니는 보셀 캐릭터의 외형 설정.

    한 유저당 한 캐릭터(1:1). 행이 없으면 기본값 사용.
    Phase 1 에서는 기본값 그대로 쓰고, Phase 3 에서 커스터마이즈 UI 추가 시
    실제 값을 채워 넣는다.
    """

    __tablename__ = "user_characters"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    # 피부/머리/옷/바지 색 (CSS hex 문자열)
    skin_color: Mapped[str] = mapped_column(String(16), nullable=False, default="#fcd5b5", server_default="#fcd5b5")
    hair_color: Mapped[str] = mapped_column(String(16), nullable=False, default="#3a2a1a", server_default="#3a2a1a")
    top_color: Mapped[str] = mapped_column(String(16), nullable=False, default="#3b82f6", server_default="#3b82f6")
    bottom_color: Mapped[str] = mapped_column(String(16), nullable=False, default="#1f2937", server_default="#1f2937")
    # 머리 모양: 'short' | 'long' | 'cap'
    hair_style: Mapped[str] = mapped_column(String(16), nullable=False, default="short", server_default="short")
    # 액세서리: 'none' | 'wizard' | 'crown' (레벨로도 잠금 해제 가능 — 클라가 판단)
    accessory: Mapped[str] = mapped_column(String(16), nullable=False, default="none", server_default="none")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class UserRoomLayout(Base):
    """사용자의 MyRoom 가구 배치 — JSON 직렬화된 layout 문자열."""

    __tablename__ = "user_room_layouts"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    # JSON 문자열 — { items: [{id, kind, x, y, color?}, ...] }
    layout: Mapped[str] = mapped_column(String(8192), nullable=False, default="{\"items\":[]}", server_default="{\"items\":[]}")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class UserFriend(Base):
    """양방향 친구 관계 — A 와 B 가 친구이면 (A→B) 와 (B→A) 두 row 가 모두 존재.

    친구 요청을 수락하면 두 row 를 함께 insert, 친구 해제 시 두 row 를 함께 delete.
    조회 (예: '내 친구 목록') 는 user_id == 나 만 보면 됨.
    """

    __tablename__ = "user_friends"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True, index=True)
    friend_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class FriendRequest(Base):
    """친구 요청 — A 가 B 에게 '친구 하자' 보냈고 아직 응답 대기.

    상태:
      - 'pending'   요청 보냄, 응답 대기
      - 'accepted'  수락됨 (UserFriend 두 row 가 함께 생성됨)
      - 'rejected'  거절됨
      - 'cancelled' 보낸 사람이 취소

    한 쌍 (from, to) 당 pending row 는 1개. 응답 후엔 history 로 남아도 무방.
    """

    __tablename__ = "friend_requests"

    id: Mapped[int] = mapped_column(primary_key=True)
    from_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    to_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="pending", server_default="pending"
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Notification(Base):
    """통합 알림 — 사용자에게 보여줄 이벤트 (방명록 / 방 방문 / 도전과제 / 레벨업 등).

    kind 가 종류, data 는 종류별로 다른 JSON 페이로드.
    seen_at 이 채워지면 읽음 처리.
    """

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    # 짧은 메시지 — 클라에 그대로 표시 가능
    message: Mapped[str] = mapped_column(String(280), nullable=False)
    # 종류별 추가 데이터 — 예: 방명록은 visitor_id, 도전과제는 code 등. JSON 문자열.
    data: Mapped[str] = mapped_column(String(512), nullable=False, default="{}", server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RoomGuestbookEntry(Base):
    """다른 유저의 방명록에 남긴 메시지.

    room_owner_id 의 방에 visitor_id 가 남긴 글. 본인 방에도 가능.
    """

    __tablename__ = "room_guestbook"

    id: Mapped[int] = mapped_column(primary_key=True)
    room_owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    visitor_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    message: Mapped[str] = mapped_column(String(280), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class UserUnlock(Base):
    """상점에서 잠금해제한 아이템 — 카드 디자인 / 액세서리 / 테마."""

    __tablename__ = "user_unlocks"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    item_id: Mapped[str] = mapped_column(String(64), nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "item_id", name="ux_user_unlocks_user_item"),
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
