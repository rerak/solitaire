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

import logging
from typing import Any

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel, Field

from ..deps import CurrentUser, DbSession
from ..games.yutnori.logic import (
    end_turn_skip,
    move_piece,
    perform_throw,
    vote_rematch,
)
from ..games.yutnori.room import Connection, manager
from ..games.yutnori.schemas import state_to_dict
from ..models import Game


router = APIRouter(prefix="/api/yutnori", tags=["yutnori"])
ws_router = APIRouter(tags=["yutnori"])

log = logging.getLogger(__name__)


# ---------- REST ----------

class CreateRoomReq(BaseModel):
    host_name: str = Field(default="Player 1", max_length=20)
    max_players: int = Field(default=2, ge=2, le=4)


class CreateRoomResp(BaseModel):
    code: str
    your_player_idx: int
    max_players: int


@router.post("/rooms", response_model=CreateRoomResp, summary="윷놀이 방 만들기")
async def create_room(body: CreateRoomReq) -> CreateRoomResp:
    room = await manager.create_room(body.host_name.strip() or "Player 1", body.max_players)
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

    await room.broadcast({"type": "state", "state": state_to_dict(room.state)})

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
            manager.remove(code)


async def _handle_message(room, player_idx: int, msg: dict, ws: WebSocket) -> None:
    async with room.lock:
        mtype = msg.get("type")
        state = room.state

        if mtype == "hello":
            await ws.send_json({"type": "state", "state": state_to_dict(state)})
            return

        # 재대국은 finished 단계에서만 받음
        if mtype == "rematch":
            if state.phase != "finished":
                await ws.send_json({"type": "error", "message": "게임이 끝난 후에만 재대국할 수 있습니다."})
                return
            vote_rematch(state, player_idx)
            await room.broadcast({"type": "state", "state": state_to_dict(state)})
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
            await room.broadcast({"type": "state", "state": state_to_dict(state)})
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
            await room.broadcast({"type": "state", "state": state_to_dict(state)})
            return

        if mtype == "skip":
            end_turn_skip(state)
            await room.broadcast({"type": "state", "state": state_to_dict(state)})
            return

        await ws.send_json({"type": "error", "message": f"알 수 없는 메시지: {mtype}"})


# ---------- 통계 저장 ----------

async def _record_yutnori_results(room) -> None:
    """
    승리한 게임 결과를 모든 인증된 플레이어의 games 테이블에 기록.
    user_id=0 (익명) 인 플레이어는 건너뜀.
    """
    from ..database import SessionLocal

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
    except Exception as e:  # noqa: BLE001
        log.exception("Failed to record yutnori results: %s", e)
        db.rollback()
    finally:
        db.close()


# 사용하지 않는 의존성 흔적 — IDE 정리용
_ = CurrentUser
_ = DbSession
