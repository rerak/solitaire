"""
요청/응답 Pydantic 스키마.

- DB 모델(User) 은 SQLAlchemy 클래스이고, 외부로 노출되는 형태는 따로 정의한다.
- 비밀번호 해시는 절대 응답에 포함하지 않는다.
"""
from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

# ----- 요청 -----

class UserRegister(BaseModel):
    """회원가입 요청."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128, description="8 ~ 128자")


class UserLogin(BaseModel):
    """로그인 요청."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserProfileUpdate(BaseModel):
    """내 프로필 부분 수정 — 현재는 닉네임만."""

    display_name: str | None = Field(default=None, min_length=2, max_length=20)


# ----- 응답 -----

class ProgressionPublic(BaseModel):
    """사용자 진행 — 레벨/XP."""
    total_xp: int
    level: int
    xp_into_level: int
    xp_needed: int


class XpRewardPublic(BaseModel):
    """게임 끝마다 얻은 XP 정보 — 클라이언트가 토스트로 표시."""
    amount: int
    source: str
    leveled_up: bool
    new_level: int


class UserPublic(BaseModel):
    """외부로 안전하게 노출되는 사용자 정보."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    created_at: datetime
    # 닉네임 — 없으면 클라이언트가 email 앞부분을 표시.
    display_name: str | None = None
    # 진행 상태는 항상 함께 — 클라이언트가 사이드바 등에서 즉시 사용.
    progression: ProgressionPublic | None = None
    # 상점 통화 — 게임플레이로 적립.
    coins: int = 0
    # 잠금해제한 아이템 ID 목록 — 카드/테마/액세서리 선택 시 검증용.
    unlocked_items: list[str] = []
    # 연속 로그인 일수 (오늘 포함).
    login_streak: int = 0


class Token(BaseModel):
    """로그인 / 회원가입 성공 시 반환되는 액세스 토큰."""

    access_token: str
    token_type: str = "bearer"
    user: UserPublic


# ----- 게임 -----

from datetime import date  # noqa: E402


class GameComplete(BaseModel):
    """게임 한 판 완료 보고.

    game_type 에 따라 필요한 필드가 다르다 — 라우터에서 분기 검증한다.
    """

    game_type: str = Field(
        description=(
            "solitaire | tetris | tetris-multi | breakout | freecell | g2048 | "
            "match3 | minesweeper | sudoku"
        )
    )
    duration_seconds: int = Field(ge=0)

    # --- 솔리테어 전용 (game_type == 'solitaire' 일 때 필수) ---
    difficulty: str | None = Field(default=None, description="easy/normal/hard/expert")
    won: bool | None = None
    moves: int | None = Field(default=None, ge=0)
    is_daily: bool = False
    daily_date: date | None = None

    # --- 테트리스 / 벽돌깨기 공용 (점수·라인·레벨) ---
    score: int | None = Field(default=None, ge=0)
    lines: int | None = Field(default=None, ge=0)
    level: int | None = Field(default=None, ge=1)

    # --- 벽돌깨기 전용 ---
    items_collected: int | None = Field(default=None, ge=0)


class GamePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    game_type: str
    difficulty: str
    won: bool
    moves: int
    duration_seconds: int
    is_daily: bool
    daily_date: date | None
    score: int | None
    lines: int | None
    tetris_level: int | None
    yutnori_finished_pieces: int | None = None
    yutnori_player_count: int | None = None
    breakout_items_collected: int | None = None
    completed_at: datetime


class DifficultyStatsPublic(BaseModel):
    difficulty: str
    name: str
    games: int
    wins: int
    win_rate: float
    best_time_seconds: int | None
    best_moves: int | None


class SolitaireStatsPublic(BaseModel):
    total_games: int
    total_wins: int
    win_rate: float
    current_streak: int
    best_streak: int
    fastest_win_seconds: int | None
    by_difficulty: list[DifficultyStatsPublic]
    daily_attempt_count: int
    daily_won_count: int
    daily_consecutive_days: int


# 하위 호환을 위한 별칭. 기존 코드/엔드포인트가 UserStatsPublic 을 참조.
UserStatsPublic = SolitaireStatsPublic


class TetrisStatsPublic(BaseModel):
    total_games: int
    best_score: int | None
    average_score: float
    total_lines: int
    best_lines: int | None
    highest_level: int | None
    longest_duration_seconds: int | None


class YutnoriStatsPublic(BaseModel):
    total_games: int
    total_wins: int
    win_rate: float
    best_player_count: int | None


class BreakoutStatsPublic(BaseModel):
    total_games: int
    total_wins: int
    best_score: int | None
    average_score: float
    total_bricks: int
    best_bricks: int | None
    highest_level: int | None
    total_items: int


class FreeCellStatsPublic(BaseModel):
    total_games: int
    total_wins: int
    win_rate: float
    fastest_win_seconds: int | None
    best_moves: int | None


class MinesweeperStatsPublic(BaseModel):
    total_games: int
    total_wins: int
    win_rate: float
    best_score: int | None
    fastest_win_seconds: int | None
    won_by_difficulty: list[str]


class SudokuStatsPublic(BaseModel):
    total_games: int
    total_wins: int
    win_rate: float
    best_score: int | None
    fastest_win_seconds: int | None
    perfect_wins: int
    won_by_difficulty: list[str]


class TetrisMultiStatsPublic(BaseModel):
    total_games: int
    total_wins: int
    win_rate: float
    best_score: int | None
    best_lines: int | None
    current_streak: int
    best_streak: int


class WordOfTheDayStatsPublic(BaseModel):
    total_wins: int
    best_guess_count: int | None
    average_guess_count: float
    current_streak: int
    best_streak: int


class CombinedStatsPublic(BaseModel):
    solitaire: SolitaireStatsPublic
    tetris: TetrisStatsPublic
    yutnori: YutnoriStatsPublic
    breakout: BreakoutStatsPublic
    freecell: FreeCellStatsPublic
    minesweeper: MinesweeperStatsPublic | None = None
    sudoku: SudokuStatsPublic | None = None
    tetris_multi: TetrisMultiStatsPublic | None = None
    wordoftheday: WordOfTheDayStatsPublic | None = None


# ----- 도전과제 -----

class AchievementPublic(BaseModel):
    code: str
    name: str
    description: str
    group: str
    unlocked: bool
    unlocked_at: datetime | None = None


class AchievementsResponse(BaseModel):
    achievements: list[AchievementPublic]
    unlocked_count: int
    total_count: int


# ----- 게임 완료 응답 -----

class GameCompleteResponse(BaseModel):
    game: GamePublic
    stats: CombinedStatsPublic
    newly_unlocked: list[AchievementPublic]
    xp_reward: XpRewardPublic | None = None
    progression: ProgressionPublic | None = None


# ----- 난이도 카탈로그 -----

class DifficultyPublic(BaseModel):
    id: str
    name: str
    draw_count: int
    recycle_limit: int  # -1 = 무제한
    description: str


# ----- 일일 챌린지 -----

class DailyChallengePublic(BaseModel):
    """오늘의 일일 챌린지 상태."""

    date: date
    seed: int
    difficulty: str
    attempted: bool
    won: bool
    duration_seconds: int | None
    moves: int | None


# ----- 캐릭터 (3D 허브 아바타) -----

class CharacterPublic(BaseModel):
    """3D 허브 캐릭터의 외형 설정."""

    model_config = ConfigDict(from_attributes=True)

    skin_color: str
    hair_color: str
    top_color: str
    bottom_color: str
    hair_style: str
    accessory: str


class CharacterUpdate(BaseModel):
    """캐릭터 외형 일부/전체 수정."""

    skin_color: str | None = Field(default=None, max_length=16)
    hair_color: str | None = Field(default=None, max_length=16)
    top_color: str | None = Field(default=None, max_length=16)
    bottom_color: str | None = Field(default=None, max_length=16)
    hair_style: str | None = Field(default=None, max_length=16)
    accessory: str | None = Field(default=None, max_length=16)


# ----- 일일 미션 -----

class DailyMissionPublic(BaseModel):
    """오늘의 게임별 미션. "한 판 플레이" 같은 가벼운 목표 — 누구든 클리어 가능."""

    game_type: str
    label: str
    threshold: int
    current: int
    completed: bool


# ----- 마이룸 / 친구 방문 -----

class LeaderboardEntry(BaseModel):
    """리더보드 한 줄 — 게임 종류별 베스트 점수."""

    rank: int
    user_id: int
    display_name: str
    level: int
    value: int  # 점수 / 시간(초) / 등 — 카테고리 별 의미 다름


class LeaderboardCategory(BaseModel):
    """카테고리 (게임+측정값) 별 상위 N 명."""

    game_type: str
    metric: str  # 'best_score' | 'fastest_win'
    label: str
    higher_is_better: bool
    # 본인의 순위 (TOP N 밖이라도) — 없으면 None.
    my_rank: int | None = None
    my_value: int | None = None
    # 총 참가자 수 (해당 메트릭으로 한 번이라도 기록한 유저).
    total_players: int = 0
    entries: list[LeaderboardEntry]


class LeaderboardsResponse(BaseModel):
    categories: list[LeaderboardCategory]


class FurnitureItem(BaseModel):
    """방 가구 한 개. kind 는 프론트의 카탈로그 키. 색상은 선택값."""
    id: str
    kind: str
    x: float
    y: float
    color: str | None = None


class RoomLayout(BaseModel):
    """방 배치 — 가구 리스트."""
    items: list[FurnitureItem] = Field(default_factory=list)


class RoomLayoutUpdate(BaseModel):
    """본인 방 배치 저장. items 최대 50개로 제한."""
    items: list[FurnitureItem] = Field(default_factory=list, max_length=50)


class FriendPublic(BaseModel):
    """친구 한 명 — 룸 코드(=user_id) + 표시명 + 레벨."""

    model_config = ConfigDict(from_attributes=True)

    user_id: int
    display_name: str
    level: int
    added_at: datetime


class NotificationPublic(BaseModel):
    """통합 알림."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str  # 'guestbook' | 'achievement' | 'level_up' | 'room_visit' | ...
    message: str
    data: str  # JSON 문자열
    created_at: datetime
    seen: bool


class GuestbookEntryPublic(BaseModel):
    """방명록 한 줄."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    visitor_id: int
    visitor_name: str  # 이메일 prefix
    message: str
    created_at: datetime


class GuestbookCreate(BaseModel):
    """방명록 쓰기 요청."""
    message: str = Field(min_length=1, max_length=280)


class RoomPublic(BaseModel):
    """다른 유저의 마이룸 공개 정보 — 친구가 방문해서 볼 수 있는 안전한 슬라이스.

    이메일이나 게임 통계는 노출하지 않음. 룸 코드 = user_id (간단함).
    """

    model_config = ConfigDict(from_attributes=True)

    room_code: int  # = user_id, 친구가 입력하는 코드
    display_name: str  # 이메일 prefix
    level: int
    # 캐릭터 외형 (없으면 기본값 적용)
    skin_color: str
    hair_color: str
    top_color: str
    bottom_color: str
    hair_style: str
    accessory: str
