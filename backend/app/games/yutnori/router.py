"""
윷놀이 멀티플레이어 — REST 로 방 생성/참여, WebSocket 으로 게임 진행.

엔드포인트
- POST   /api/yutnori/rooms                          방 생성 (호스트 자동 등록)
- POST   /api/yutnori/rooms/{code}/join              방 참여 (게스트 등록)
- GET    /api/yutnori/rooms/{code}                   방 정보 조회 (재연결 시 활용)
- WS     /ws/yutnori/{code}?player={idx}&user_id=N   실시간 게임 통신

WS 메시지 프로토콜 (JSON)
  Client → Server:
    {"type": "hello"}                              연결 확립 + 현재 상태 요청
    {"type": "throw"}                              내 차례에 윷 던지기
    {"type": "move", "piece_id": int, "throw_idx": int}
                                                   pending_throws[throw_idx] 만큼 piece_id 이동
    {"type": "skip"}                               이동 가능한 말 없을 때 throw 버리고 턴 넘기기
    {"type": "rematch"}                            게임 종료 후 재대국 동의

  Server → Client (broadcast 또는 개별):
    {"type": "state", "state": {...}}              전체 상태 (모든 변경 후)
    {"type": "yut_result", "thrower": int, "throw": "do"|...}   던진 직후
    {"type": "error", "message": str}              요청 실패 (해당 클라이언트에만)
    {"type": "opponent_left", "player_idx": int}   상대 연결 끊김
    {"type": "player_joined", "player_idx": int, "name": str}
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel, Field

from ...shared.deps import CurrentUser, DbSession
from ...shared.models import Game
from .logic import (
    choose_bot_move,
    end_turn_skip,
    force_afk_skip,
    has_any_valid_move,
    move_piece,
    perform_throw,
    vote_rematch,
)
from .room import Connection, Room, manager
from .schemas import state_to_dict

router = APIRouter(prefix="/api/yutnori", tags=["yutnori"])
ws_router = APIRouter(tags=["yutnori"])

log = logging.getLogger(__name__)


# ---------- REST ----------

class CreateRoomReq(BaseModel):
    host_name: str = Field(default="Player 1", max_length=20)
    max_players: int = Field(default=2, ge=2, le=4)
    vs_bot: bool = Field(default=False, description="True 면 빈 자리를 봇으로 채워 즉시 시작")
    bot_difficulty: str = Field(
        default="normal", description="'easy' | 'normal' | 'hard' — vs_bot 일 때만 적용",
    )


class CreateRoomResp(BaseModel):
    code: str
    your_player_idx: int
    max_players: int


@router.post("/rooms", response_model=CreateRoomResp, summary="윷놀이 방 만들기")
async def create_room(body: CreateRoomReq) -> CreateRoomResp:
    room = await manager.create_room(
        body.host_name.strip() or "Player 1",
        body.max_players,
        vs_bot=body.vs_bot,
        bot_difficulty=body.bot_difficulty if body.bot_difficulty in ("easy", "normal", "hard") else "normal",
    )
    return CreateRoomResp(code=room.code, your_player_idx=0, max_players=room.state.max_players)


class JoinRoomReq(BaseModel):
    guest_name: str = Field(default="Player", max_length=20)


class JoinRoomResp(BaseModel):
    code: str
    your_player_idx: int
    max_players: int


@router.post("/rooms/{code}/join", response_model=JoinRoomResp, summary="윷놀이 방 참여")
async def join_room(code: str, body: JoinRoomReq) -> JoinRoomResp:
    name_fallback = "Player"
    idx = await manager.join_room(code, body.guest_name.strip() or name_fallback)
    if idx is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="방을 찾을 수 없거나 이미 가득 찼습니다.",
        )
    room = manager.get(code)
    assert room is not None
    return JoinRoomResp(code=room.code, your_player_idx=idx, max_players=room.state.max_players)


class RoomInfoResp(BaseModel):
    code: str
    max_players: int
    player_count: int


@router.get("/rooms/{code}", response_model=RoomInfoResp, summary="방 정보 조회 (재연결용)")
async def get_room_info(code: str) -> RoomInfoResp:
    room = manager.get(code)
    if room is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="방이 존재하지 않습니다.")
    return RoomInfoResp(
        code=room.code,
        max_players=room.state.max_players,
        player_count=len(room.state.players),
    )


# ---------- WebSocket ----------

@ws_router.websocket("/ws/yutnori/{code}")
async def yutnori_socket(
    websocket: WebSocket,
    code: str,
    player: int = Query(..., ge=0, le=3),
    user_id: int = Query(0, ge=0),
):
    """
    플레이어가 자기 자리를 점유하면서 실시간 게임 메시지를 주고받는다.
    Query 의 player 는 join 시 받은 your_player_idx 와 일치해야 한다.

    재연결 처리: 같은 player_idx 로 이미 연결이 있으면 그 연결을 끊고 새 연결로
    교체한다 (탭 두 개로 같은 자리에 들어가지 못함; 새로고침은 정상 동작).

    user_id 는 게임이 끝나면 games 테이블 저장에 사용. 0 이면 익명 게스트.
    """
    await websocket.accept()

    room = manager.get(code)
    if room is None:
        await websocket.send_json({"type": "error", "message": "방이 존재하지 않습니다."})
        await websocket.close()
        return

    if player >= len(room.state.players):
        await websocket.send_json({"type": "error", "message": "아직 참여하지 않은 자리입니다."})
        await websocket.close()
        return

    # 같은 자리에 기존 연결이 있으면 종료 (새 탭이 우선권) — 새로고침 재연결 지원
    old = room.connections.get(player)
    if old is not None:
        try:
            await old.ws.close()
        except Exception:
            pass
        room.connections.pop(player, None)

    room.connections[player] = Connection(ws=websocket, player_idx=player)
    # 사용자별 user_id 도 보관 (통계 저장용). 0 이면 익명.
    room.user_ids[player] = user_id

    await _broadcast_state(room)

    try:
        while True:
            msg: dict[str, Any] = await websocket.receive_json()
            await _handle_message(room, player, msg, websocket)
    except WebSocketDisconnect:
        pass
    except Exception as e:  # noqa: BLE001
        log.exception("WS error in room %s: %s", code, e)
    finally:
        # 새 연결로 교체된 경우엔 이미 사라진 상태 — 본인이 등록된 그 ws 인지 확인
        if room.connections.get(player) is not None and room.connections[player].ws is websocket:
            room.connections.pop(player, None)
            await room.broadcast({"type": "opponent_left", "player_idx": player})
        # 모두 떠나고 게임도 끝났으면 방 정리
        if not room.connections and room.state.phase == "finished":
            room.cancel_afk_task()
            manager.remove(code)


async def _handle_message(room, player_idx: int, msg: dict, ws: WebSocket) -> None:
    async with room.lock:
        mtype = msg.get("type")
        state = room.state

        if mtype == "hello":
            # 개별 응답 — AFK 타이머는 다시 잡지 않음 (그대로 두면 됨).
            await ws.send_json({"type": "state", "state": state_to_dict(state)})
            return

        # 재대국은 finished 단계에서만 받음
        if mtype == "rematch":
            if state.phase != "finished":
                await ws.send_json({"type": "error", "message": "게임이 끝난 후에만 재대국할 수 있습니다."})
                return
            vote_rematch(state, player_idx)
            await _broadcast_state(room)
            return

        # 이동/던지기는 본인 차례만
        if state.current_player != player_idx:
            await ws.send_json({"type": "error", "message": "지금은 당신의 차례가 아닙니다."})
            return

        if mtype == "throw":
            try:
                result = perform_throw(state)
            except ValueError as e:
                await ws.send_json({"type": "error", "message": str(e)})
                return
            await room.broadcast({
                "type": "yut_result",
                "thrower": player_idx,
                "throw": result.value,
            })
            await _broadcast_state(room)
            return

        if mtype == "move":
            piece_id = msg.get("piece_id")
            throw_idx = msg.get("throw_idx")
            if not isinstance(piece_id, int) or not isinstance(throw_idx, int):
                await ws.send_json({"type": "error", "message": "piece_id, throw_idx 가 필요합니다."})
                return
            ok, info = move_piece(state, piece_id, throw_idx)
            if not ok and (info.startswith("지금은") or info.startswith("잘못") or info.startswith("이동할") or info.startswith("출발선")):
                await ws.send_json({"type": "error", "message": info})
                return
            # 승리 직후 통계 기록 (한 번만)
            if state.phase == "finished" and not state.stats_recorded:
                await _record_yutnori_results(room)
                state.stats_recorded = True
            await _broadcast_state(room)
            return

        if mtype == "skip":
            end_turn_skip(state)
            await _broadcast_state(room)
            return

        await ws.send_json({"type": "error", "message": f"알 수 없는 메시지: {mtype}"})


# ---------- 상태 broadcast + AFK 감시 ----------

async def _broadcast_state(room: Room) -> None:
    """모든 클라이언트에 현재 상태를 보내고 AFK 타이머 + 봇 턴을 다시 잡는다."""
    await room.broadcast({"type": "state", "state": state_to_dict(room.state)})
    _reschedule_afk(room)
    _reschedule_bot(room)


def _reschedule_bot(room: Room) -> None:
    """현재 차례가 봇이고 게임이 진행 중이면 봇 턴 task 예약."""
    room.cancel_bot_task()
    state = room.state
    if state.phase not in ("throw", "move"):
        return
    cur = state.players[state.current_player] if state.players else None
    if cur is None or not cur.is_bot:
        return
    room.bot_task = asyncio.create_task(_run_bot_turn(room))


async def _run_bot_turn(room: Room) -> None:
    """봇이 자기 턴을 진행 — throw / move 한 번씩 실행 후 broadcast."""
    try:
        await asyncio.sleep(0.9)  # "생각하는" 시간
    except asyncio.CancelledError:
        return
    async with room.lock:
        state = room.state
        if state.phase not in ("throw", "move"):
            return
        cur = state.players[state.current_player] if state.players else None
        if cur is None or not cur.is_bot:
            return

        if state.phase == "throw":
            result = perform_throw(state)
            await room.broadcast({
                "type": "yut_result",
                "thrower": cur.idx,
                "throw": result.value,
            })
            await _broadcast_state(room)
            return  # 다음 task 가 재예약 — throw 한 번 더 또는 move 단계로

        if state.phase == "move":
            # 이동 가능한 게 있는지 먼저 확인
            if not has_any_valid_move(state):
                end_turn_skip(state)
                await room.broadcast({"type": "bot_skip", "player_idx": cur.idx})
                await _broadcast_state(room)
                return
            choice = choose_bot_move(state, difficulty=room.bot_difficulty)
            if choice is None:
                end_turn_skip(state)
                await _broadcast_state(room)
                return
            piece_id, throw_idx = choice
            move_piece(state, piece_id, throw_idx)
            await _broadcast_state(room)


def _reschedule_afk(room: Room) -> None:
    """현재 deadline 으로 AFK 감시 task 를 (재)예약. 기존 task 는 취소."""
    room.cancel_afk_task()
    deadline = room.state.turn_deadline_epoch
    if deadline is None:
        return
    delay = max(0.0, deadline - time.time())
    room.afk_task = asyncio.create_task(_afk_watcher(room, delay))


async def _afk_watcher(room: Room, delay: float) -> None:
    """delay 초 대기 후 deadline 이 여전히 지났으면 자동 패스."""
    try:
        await asyncio.sleep(delay)
    except asyncio.CancelledError:
        return
    async with room.lock:
        # 다른 액션이 와서 deadline 이 미뤄졌으면 (혹은 None 이면) 그냥 종료 —
        # 새 action 시 _broadcast_state 가 다시 예약했을 것.
        d = room.state.turn_deadline_epoch
        if d is None or time.time() < d:
            return
        afk_idx = force_afk_skip(room.state)
        if afk_idx is None:
            return
        await room.broadcast({"type": "afk_skip", "player_idx": afk_idx})
        await _broadcast_state(room)


# ---------- 통계 저장 ----------

async def _record_yutnori_results(room) -> None:
    """
    승리한 게임 결과를 모든 인증된 플레이어의 games 테이블에 기록하고,
    플레이어별로 도전과제도 재평가해 잠금 해제한다.
    user_id=0 (익명) 인 플레이어는 건너뜀.
    """
    from ...games.solitaire import stats as solitaire_stats
    from ...games.tetris import stats as tetris_stats
    from ...games.yutnori import stats as yutnori_stats
    from ...shared.database import SessionLocal
    from ...shared.services import achievements as achievement_svc
    from ...shared.services.stats_compose import to_achievement_stats

    state = room.state
    if state.winner is None:
        return

    db = SessionLocal()
    try:
        for p in state.players:
            uid = room.user_ids.get(p.idx, 0)
            if not uid:
                continue
            game = Game(
                user_id=uid,
                game_type="yutnori",
                difficulty="multi",  # placeholder — 윷놀이는 난이도 없음
                won=(state.winner == p.idx),
                moves=0,
                duration_seconds=0,
                is_daily=False,
                daily_date=None,
                yutnori_finished_pieces=p.finished_count,
                yutnori_player_count=len(state.players),
            )
            db.add(game)
        db.commit()

        # 모든 인증 플레이어에 대해 도전과제 재평가 + XP 적립.
        from ...games.breakout import stats as breakout_stats
        from ...games.freecell import stats as freecell_stats
        from ...shared.models import User
        from ...shared.services import progression as progression_svc

        for p in state.players:
            uid = room.user_ids.get(p.idx, 0)
            if not uid:
                continue
            sol = solitaire_stats.compute_user_stats(db, uid)
            tet = tetris_stats.compute_tetris_stats(db, uid)
            yut = yutnori_stats.compute_yutnori_stats(db, uid)
            brk = breakout_stats.compute_breakout_stats(db, uid)
            fcl = freecell_stats.compute_freecell_stats(db, uid)
            won_diffs = solitaire_stats.compute_won_difficulties(db, uid)
            ach_stats = to_achievement_stats(sol, tet, yut, brk, fcl, won_diffs)
            achievement_svc.evaluate_and_unlock(db, uid, ach_stats)
            # XP — 윷놀이 종료, 승리/패배에 따라 80/20
            user = db.get(User, uid)
            if user is not None:
                amount, src = progression_svc.xp_for_game(
                    "yutnori", won=(state.winner == p.idx)
                )
                progression_svc.grant_xp(db, user, amount, src)
                progression_svc.grant_treat(db, user, 1)
        db.commit()
    except Exception as e:  # noqa: BLE001
        log.exception("Failed to record yutnori results: %s", e)
        db.rollback()
    finally:
        db.close()


# 사용하지 않는 의존성 흔적 — IDE 정리용
_ = CurrentUser
_ = DbSession
