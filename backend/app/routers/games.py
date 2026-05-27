"""
게임 기록 / 통계 라우터.

엔드포인트
- POST /api/games/complete    한 판 완료 보고 (자동 도전과제 평가)
- GET  /api/games/stats       내 통계 (솔리테어 + 테트리스 결합)
- GET  /api/games/recent      최근 20판
"""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import desc, select

from ..games.breakout import stats as breakout_stats
from ..games.freecell import stats as freecell_stats
from ..games.minesweeper import stats as minesweeper_stats
from ..games.solitaire import stats as solitaire_stats
from ..games.solitaire.difficulty import is_valid_difficulty
from ..games.sudoku import stats as sudoku_stats
from ..games.tetris import multi_stats as tetris_multi_stats
from ..games.tetris import stats as tetris_stats
from ..games.word_of_day import stats as wordoftheday_stats
from ..games.yutnori import stats as yutnori_stats
from ..shared.deps import CurrentUser, DbSession
from ..shared.models import Game
from ..shared.schemas import (
    AchievementPublic,
    BreakoutStatsPublic,
    CombinedStatsPublic,
    DifficultyStatsPublic,
    FreeCellStatsPublic,
    GameComplete,
    GameCompleteResponse,
    GamePublic,
    MinesweeperStatsPublic,
    ProgressionPublic,
    SolitaireStatsPublic,
    SudokuStatsPublic,
    TetrisMultiStatsPublic,
    TetrisStatsPublic,
    WordOfTheDayStatsPublic,
    XpRewardPublic,
    YutnoriStatsPublic,
)
from ..shared.services import achievements as achievement_svc
from ..shared.services import progression as progression_svc
from ..shared.services.stats_compose import to_achievement_stats

router = APIRouter(prefix="/api/games", tags=["games"])


def _solitaire_to_public(s: solitaire_stats.UserStats) -> SolitaireStatsPublic:
    return SolitaireStatsPublic(
        total_games=s.total_games,
        total_wins=s.total_wins,
        win_rate=s.win_rate,
        current_streak=s.current_streak,
        best_streak=s.best_streak,
        fastest_win_seconds=s.fastest_win_seconds,
        by_difficulty=[
            DifficultyStatsPublic(
                difficulty=d.difficulty,
                name=d.name,
                games=d.games,
                wins=d.wins,
                win_rate=d.win_rate,
                best_time_seconds=d.best_time_seconds,
                best_moves=d.best_moves,
            )
            for d in s.by_difficulty
        ],
        daily_attempt_count=s.daily_attempt_count,
        daily_won_count=s.daily_won_count,
        daily_consecutive_days=s.daily_consecutive_days,
    )


def _tetris_to_public(t: tetris_stats.TetrisStats) -> TetrisStatsPublic:
    return TetrisStatsPublic(
        total_games=t.total_games,
        best_score=t.best_score,
        average_score=t.average_score,
        total_lines=t.total_lines,
        best_lines=t.best_lines,
        highest_level=t.highest_level,
        longest_duration_seconds=t.longest_duration_seconds,
    )


def _yutnori_to_public(y: yutnori_stats.YutnoriStats) -> YutnoriStatsPublic:
    return YutnoriStatsPublic(
        total_games=y.total_games,
        total_wins=y.total_wins,
        win_rate=y.win_rate,
        best_player_count=y.best_player_count,
    )


def _breakout_to_public(b: breakout_stats.BreakoutStats) -> BreakoutStatsPublic:
    return BreakoutStatsPublic(
        total_games=b.total_games,
        total_wins=b.total_wins,
        best_score=b.best_score,
        average_score=b.average_score,
        total_bricks=b.total_bricks,
        best_bricks=b.best_bricks,
        highest_level=b.highest_level,
        total_items=b.total_items,
    )


def _freecell_to_public(f: freecell_stats.FreeCellStats) -> FreeCellStatsPublic:
    return FreeCellStatsPublic(
        total_games=f.total_games,
        total_wins=f.total_wins,
        win_rate=f.win_rate,
        fastest_win_seconds=f.fastest_win_seconds,
        best_moves=f.best_moves,
    )


def _minesweeper_to_public(m: minesweeper_stats.MinesweeperStats) -> MinesweeperStatsPublic:
    win_rate = (m.total_wins / m.total_games) if m.total_games > 0 else 0.0
    return MinesweeperStatsPublic(
        total_games=m.total_games,
        total_wins=m.total_wins,
        win_rate=win_rate,
        best_score=m.best_score,
        fastest_win_seconds=m.fastest_win_seconds,
        won_by_difficulty=sorted(m.won_by_difficulty),
    )


def _tetris_multi_to_public(m: tetris_multi_stats.TetrisMultiStats) -> TetrisMultiStatsPublic:
    return TetrisMultiStatsPublic(
        total_games=m.total_games,
        total_wins=m.total_wins,
        win_rate=m.win_rate,
        best_score=m.best_score,
        best_lines=m.best_lines,
        current_streak=m.current_streak,
        best_streak=m.best_streak,
    )


def _sudoku_to_public(s: sudoku_stats.SudokuStats) -> SudokuStatsPublic:
    win_rate = (s.total_wins / s.total_games) if s.total_games > 0 else 0.0
    return SudokuStatsPublic(
        total_games=s.total_games,
        total_wins=s.total_wins,
        win_rate=win_rate,
        best_score=s.best_score,
        fastest_win_seconds=s.fastest_win_seconds,
        perfect_wins=s.perfect_wins,
        won_by_difficulty=sorted(s.won_by_difficulty),
    )


def _wordoftheday_to_public(w: wordoftheday_stats.WordOfTheDayStats) -> WordOfTheDayStatsPublic:
    return WordOfTheDayStatsPublic(
        total_wins=w.total_wins,
        best_guess_count=w.best_guess_count,
        average_guess_count=round(w.average_guess_count, 2),
        current_streak=w.current_streak,
        best_streak=w.best_streak,
    )


def _combined(db, user_id: int) -> CombinedStatsPublic:
    sol = solitaire_stats.compute_user_stats(db, user_id)
    tet = tetris_stats.compute_tetris_stats(db, user_id)
    yut = yutnori_stats.compute_yutnori_stats(db, user_id)
    brk = breakout_stats.compute_breakout_stats(db, user_id)
    fcl = freecell_stats.compute_freecell_stats(db, user_id)
    mns = minesweeper_stats.compute_minesweeper_stats(db, user_id)
    sdk = sudoku_stats.compute_sudoku_stats(db, user_id)
    tmt = tetris_multi_stats.compute_tetris_multi_stats(db, user_id)
    wod = wordoftheday_stats.compute_wordoftheday_stats(db, user_id)
    return CombinedStatsPublic(
        solitaire=_solitaire_to_public(sol),
        tetris=_tetris_to_public(tet),
        yutnori=_yutnori_to_public(yut),
        breakout=_breakout_to_public(brk),
        freecell=_freecell_to_public(fcl),
        minesweeper=_minesweeper_to_public(mns),
        sudoku=_sudoku_to_public(sdk),
        tetris_multi=_tetris_multi_to_public(tmt),
        wordoftheday=_wordoftheday_to_public(wod),
    )


@router.post("/complete", response_model=GameCompleteResponse, summary="게임 완료 보고")
def complete_game(
    payload: GameComplete,
    user: CurrentUser,
    db: DbSession,
) -> GameCompleteResponse:
    """한 판 종료 후 호출. game_type 에 따라 분기.

    - 'solitaire': 기존 로직 (난이도/승패/일일챌린지) + 도전과제 평가
    - 'tetris':    score/lines/level 저장. 도전과제 평가 안 함 (현재는 솔리테어 전용).
    """
    if payload.game_type == "solitaire":
        game = _record_solitaire(payload, user, db)
    elif payload.game_type == "tetris":
        game = _record_tetris(payload, user, db)
    elif payload.game_type == "breakout":
        game = _record_breakout(payload, user, db)
    elif payload.game_type == "freecell":
        game = _record_freecell(payload, user, db)
    elif payload.game_type == "g2048":
        game = _record_2048(payload, user, db)
    elif payload.game_type == "match3":
        game = _record_match3(payload, user, db)
    elif payload.game_type == "minesweeper":
        game = _record_minesweeper(payload, user, db)
    elif payload.game_type == "sudoku":
        game = _record_sudoku(payload, user, db)
    elif payload.game_type == "tetris-multi":
        game = _record_tetris_multi(payload, user, db)
    elif payload.game_type == "wordoftheday":
        game = _record_wordoftheday(payload, user, db)
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"알 수 없는 게임 종류입니다: {payload.game_type}",
        )

    # 도전과제 평가 — 어떤 게임이든 완료 시점에 모든 게임 통계로 평가
    sol = solitaire_stats.compute_user_stats(db, user.id)
    tet = tetris_stats.compute_tetris_stats(db, user.id)
    yut = yutnori_stats.compute_yutnori_stats(db, user.id)
    brk = breakout_stats.compute_breakout_stats(db, user.id)
    fcl = freecell_stats.compute_freecell_stats(db, user.id)
    mns = minesweeper_stats.compute_minesweeper_stats(db, user.id)
    sdk = sudoku_stats.compute_sudoku_stats(db, user.id)
    tmt = tetris_multi_stats.compute_tetris_multi_stats(db, user.id)
    wod = wordoftheday_stats.compute_wordoftheday_stats(db, user.id)
    won_diffs = solitaire_stats.compute_won_difficulties(db, user.id)
    ach_stats = to_achievement_stats(
        sol, tet, yut, brk, fcl, won_diffs, mns, sdk, tmt, wod
    )
    newly = achievement_svc.evaluate_and_unlock(db, user.id, ach_stats)

    # XP 적립 — 게임 종류에 따라 amount 결정
    xp_amount, xp_source = progression_svc.xp_for_game(
        payload.game_type,
        won=bool(payload.won),
        score=payload.score,
        is_daily=payload.is_daily,
        breakout_level=payload.level if payload.game_type == "breakout" else None,
    )
    reward = progression_svc.grant_xp(db, user, xp_amount, xp_source)

    # 알림 — 도전과제 해금 + 레벨업
    from .notifications import create_notification
    from ..shared.models import UserFriend
    from ..shared.services.display_name import display_name_for

    # 친구가 나를 친구로 등록한 사람들에게 일부 이벤트 (도전과제/데일리 우승/레벨업)
    # 알림을 보낸다 — 일방향 follow 시스템이므로 "내 팔로워" 에 해당.
    followers = list(
        db.scalars(select(UserFriend.user_id).where(UserFriend.friend_id == user.id))
    )
    actor_name = display_name_for(user.display_name, user.email, user.id)

    for a in newly:
        create_notification(
            db,
            user_id=user.id,
            kind="achievement",
            message=f"도전과제 해금 — {a.name}",
            data={"code": a.code, "name": a.name},
        )
        # 친구들에게 — 너무 자주 울리지 않도록 first-time 해금만 (newly 가 이미 그것).
        for fid in followers:
            create_notification(
                db,
                user_id=fid,
                kind="friend_achievement",
                message=f"{actor_name} 님이 '{a.name}' 도전과제를 달성했어요",
                data={
                    "actor_id": user.id,
                    "actor_name": actor_name,
                    "achievement_code": a.code,
                    "achievement_name": a.name,
                },
            )
    if reward.leveled_up:
        create_notification(
            db,
            user_id=user.id,
            kind="level_up",
            message=f"레벨 {reward.new_level} 달성!",
            data={"level": reward.new_level},
        )
        for fid in followers:
            create_notification(
                db,
                user_id=fid,
                kind="friend_level_up",
                message=f"{actor_name} 님이 레벨 {reward.new_level} 을 달성했어요",
                data={
                    "actor_id": user.id,
                    "actor_name": actor_name,
                    "level": reward.new_level,
                },
            )

    # 데일리 챌린지 우승 알림 — 솔리테어 승리 또는 2048 도달 시.
    if payload.is_daily and bool(payload.won):
        for fid in followers:
            create_notification(
                db,
                user_id=fid,
                kind="friend_daily_win",
                message=f"{actor_name} 님이 오늘의 {payload.game_type} 데일리에서 우승했어요",
                data={
                    "actor_id": user.id,
                    "actor_name": actor_name,
                    "game_type": payload.game_type,
                },
            )

    db.commit()
    db.refresh(game)
    db.refresh(user)

    now = datetime.now(UTC)
    newly_public = [
        AchievementPublic(
            code=a.code,
            name=a.name,
            description=a.description,
            group=a.group,
            unlocked=True,
            unlocked_at=now,
        )
        for a in newly
    ]

    snap = progression_svc.ProgressionSnapshot.from_xp(user.total_xp or 0)
    progression_public = ProgressionPublic(
        total_xp=snap.total_xp,
        level=snap.level,
        xp_into_level=snap.xp_into_level,
        xp_needed=snap.xp_needed,
    )
    xp_reward = XpRewardPublic(
        amount=reward.amount,
        source=reward.source,
        leveled_up=reward.leveled_up,
        new_level=reward.new_level,
    )

    return GameCompleteResponse(
        game=GamePublic.model_validate(game),
        stats=_combined(db, user.id),
        newly_unlocked=newly_public,
        xp_reward=xp_reward,
        progression=progression_public,
    )


def _record_solitaire(payload: GameComplete, user, db) -> Game:
    if not payload.difficulty or not is_valid_difficulty(payload.difficulty):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"알 수 없는 난이도입니다: {payload.difficulty}",
        )
    if payload.won is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="솔리테어 게임은 won 필드가 필요합니다.",
        )

    if payload.is_daily:
        if payload.daily_date is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="일일 챌린지는 daily_date 가 필요합니다.",
            )
        existing = db.execute(
            select(Game).where(
                Game.user_id == user.id,
                Game.is_daily.is_(True),
                Game.daily_date == payload.daily_date,
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="오늘 일일 챌린지는 이미 시도하셨습니다.",
            )

    game = Game(
        user_id=user.id,
        game_type="solitaire",
        difficulty=payload.difficulty,
        won=payload.won,
        moves=payload.moves or 0,
        duration_seconds=payload.duration_seconds,
        is_daily=payload.is_daily,
        daily_date=payload.daily_date if payload.is_daily else None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_tetris(payload: GameComplete, user, db) -> Game:
    if payload.score is None or payload.lines is None or payload.level is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="테트리스 게임은 score/lines/level 이 필요합니다.",
        )

    if payload.is_daily:
        if payload.daily_date is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="일일 챌린지는 daily_date 가 필요합니다.",
            )
        existing = db.execute(
            select(Game).where(
                Game.user_id == user.id,
                Game.game_type == "tetris",
                Game.is_daily.is_(True),
                Game.daily_date == payload.daily_date,
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="오늘 테트리스 일일 챌린지는 이미 시도하셨습니다.",
            )

    game = Game(
        user_id=user.id,
        game_type="tetris",
        difficulty="standard",  # 테트리스는 난이도 미사용 — placeholder
        won=False,
        moves=0,
        duration_seconds=payload.duration_seconds,
        score=payload.score,
        lines=payload.lines,
        tetris_level=payload.level,
        is_daily=payload.is_daily,
        daily_date=payload.daily_date if payload.is_daily else None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_freecell(payload: GameComplete, user, db) -> Game:
    """FreeCell — won/moves/duration 만 기록. 점수 시스템 없음.
    score/lines/tetris_level 같은 다른 게임 컬럼은 사용하지 않음."""
    if payload.won is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="FreeCell 게임은 won 필드가 필요합니다.",
        )
    game = Game(
        user_id=user.id,
        game_type="freecell",
        difficulty="standard",
        won=bool(payload.won),
        moves=payload.moves or 0,
        duration_seconds=payload.duration_seconds,
        is_daily=False,
        daily_date=None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_2048(payload: GameComplete, user, db) -> Game:
    """2048 — score 점수, lines 컬럼은 최고 타일 값 재활용, won=2048 도달 여부."""
    if payload.score is None or payload.lines is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="2048 게임은 score 와 highest_tile (lines) 이 필요합니다.",
        )
    if payload.is_daily:
        if payload.daily_date is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="일일 챌린지는 daily_date 가 필요합니다.",
            )
        existing = db.execute(
            select(Game).where(
                Game.user_id == user.id,
                Game.game_type == "g2048",
                Game.is_daily.is_(True),
                Game.daily_date == payload.daily_date,
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="오늘 2048 일일 챌린지는 이미 시도하셨습니다.",
            )
    game = Game(
        user_id=user.id,
        game_type="g2048",
        difficulty="standard",
        won=bool(payload.won),
        moves=0,
        duration_seconds=payload.duration_seconds,
        score=payload.score,
        lines=payload.lines,  # = highest tile
        is_daily=payload.is_daily,
        daily_date=payload.daily_date if payload.is_daily else None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_match3(payload: GameComplete, user, db) -> Game:
    """Match-3 — score 점수 한 가지가 핵심 지표. won 은 1000점 이상.
    daily 챌린지 지원."""
    if payload.score is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Match-3 게임은 score 가 필요합니다.",
        )
    if payload.is_daily:
        if payload.daily_date is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="일일 챌린지는 daily_date 가 필요합니다.",
            )
        existing = db.execute(
            select(Game).where(
                Game.user_id == user.id,
                Game.game_type == "match3",
                Game.is_daily.is_(True),
                Game.daily_date == payload.daily_date,
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="오늘 Match-3 일일 챌린지는 이미 시도하셨습니다.",
            )
    game = Game(
        user_id=user.id,
        game_type="match3",
        difficulty="standard",
        won=bool(payload.won),
        moves=0,
        duration_seconds=payload.duration_seconds,
        score=payload.score,
        is_daily=payload.is_daily,
        daily_date=payload.daily_date if payload.is_daily else None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_breakout(payload: GameComplete, user, db) -> Game:
    if payload.score is None or payload.lines is None or payload.level is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="벽돌깨기 게임은 score/lines/level 이 필요합니다.",
        )
    game = Game(
        user_id=user.id,
        game_type="breakout",
        difficulty="standard",
        won=bool(payload.won),
        moves=0,
        duration_seconds=payload.duration_seconds,
        score=payload.score,
        lines=payload.lines,  # 깬 벽돌 수
        tetris_level=payload.level,  # 도달 스테이지 (필드 이름이 tetris_level 이지만 공용)
        breakout_items_collected=payload.items_collected or 0,
        is_daily=False,
        daily_date=None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_minesweeper(payload: GameComplete, user, db) -> Game:
    """지뢰찾기 — score (보정), lines=칸수, won 만 필수. difficulty 권장."""
    if payload.won is None or payload.score is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="지뢰찾기 게임은 won 과 score 가 필요합니다.",
        )
    game = Game(
        user_id=user.id,
        game_type="minesweeper",
        difficulty=payload.difficulty or "easy",
        won=bool(payload.won),
        moves=0,
        duration_seconds=payload.duration_seconds,
        score=payload.score,
        lines=payload.lines,
        tetris_level=payload.level,
        is_daily=False,
        daily_date=None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_tetris_multi(payload: GameComplete, user, db) -> Game:
    """테트리스 멀티(2인 대전) — 매 매치마다 양쪽 모두 본인 결과를 보고한다.
    won=내가 이겼는가, score/lines/level=내 매치 최종값."""
    if payload.won is None or payload.score is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="테트리스 멀티는 won/score 가 필요합니다.",
        )
    game = Game(
        user_id=user.id,
        game_type="tetris-multi",
        difficulty="versus",
        won=bool(payload.won),
        moves=0,
        duration_seconds=payload.duration_seconds,
        score=payload.score,
        lines=payload.lines,
        tetris_level=payload.level,
        is_daily=False,
        daily_date=None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_sudoku(payload: GameComplete, user, db) -> Game:
    """스도쿠 — score (보정), lines=실수 수, won 필수."""
    if payload.won is None or payload.score is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="스도쿠 게임은 won 과 score 가 필요합니다.",
        )
    game = Game(
        user_id=user.id,
        game_type="sudoku",
        difficulty=payload.difficulty or "easy",
        won=bool(payload.won),
        moves=0,
        duration_seconds=payload.duration_seconds,
        score=payload.score,
        lines=payload.lines,
        is_daily=False,
        daily_date=None,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


def _record_wordoftheday(payload: GameComplete, user, db) -> Game:
    """오늘의 단어 — 정답 맞췄을 때만 호출. moves=추측 횟수, 1일 1회 unique.

    daily_date 필수 (오늘 또는 백날짜). 같은 user_id + 같은 daily_date 중복 기록 차단.
    """
    if payload.daily_date is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="오늘의 단어는 daily_date 가 필요합니다.",
        )
    if payload.moves is None or payload.moves <= 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="추측 횟수 (moves) 가 필요합니다.",
        )
    existing = db.execute(
        select(Game).where(
            Game.user_id == user.id,
            Game.game_type == "wordoftheday",
            Game.daily_date == payload.daily_date,
        )
    ).scalar_one_or_none()
    if existing is not None:
        # 이미 그 날 기록이 있으면 그대로 반환 — 중복 보고 시 클라이언트 에러 X.
        return existing
    game = Game(
        user_id=user.id,
        game_type="wordoftheday",
        difficulty="standard",
        won=True,  # 정답 맞췄을 때만 보고됨
        moves=payload.moves,
        duration_seconds=payload.duration_seconds,
        is_daily=True,
        daily_date=payload.daily_date,
        completed_at=datetime.now(UTC),
    )
    db.add(game)
    db.flush()
    return game


@router.get("/stats", response_model=CombinedStatsPublic, summary="내 통계 (게임별)")
def get_stats(user: CurrentUser, db: DbSession) -> CombinedStatsPublic:
    return _combined(db, user.id)


@router.get("/recent", response_model=list[GamePublic], summary="최근 20판")
def recent_games(user: CurrentUser, db: DbSession) -> list[GamePublic]:
    rows = list(
        db.scalars(
            select(Game)
            .where(Game.user_id == user.id)
            .order_by(desc(Game.completed_at))
            .limit(20)
        )
    )
    return [GamePublic.model_validate(g) for g in rows]
