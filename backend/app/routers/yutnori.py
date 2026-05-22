"""
윷놀이 멀티플레이어 — REST 로 방 생성/참여, WebSocket 으로 게임 진행.

엔드포인트
- POST   /api/yutnori/rooms                    방 생성 (호스트 자동 등록)
- POST   /api/yutnori/rooms/{code}/join        방 참여 (게스트 등록)
- WS     /ws/yutnori/{code}?player={0|1}       실시간 게임 통신

WS 메시지 프로토콜 (JSON)
  Client → Server:
    {"type": "hello"}                              연결 확립 + 현재 상태 요청
    {"type": "throw"}                              내 차례에 윷 던지기
    {"type": "move", "piece_id": int, "throw_idx": int}
                                                   pending_throws[throw_idx] 만큼 piece_id 이동
    {"type": "skip"}                               이동 가능한 말 없을 때 throw 버리고 턴 넘기기

  Server → Client (broadcast):
    {"type": "state", "state": {...}}              전체 상태 (모든 변경 후)
    {"type": "yut_result", "thrower": int, "throw": "do"|...}   던진 직후
    {"type": "error", "message": str}              요청 실패 (해당 클라이언트에만)
    {"type": "opponent_left"}                      상대 연결 끊김
"""
from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel, Field

from ..games.yutnori.logic import end_turn_skip, move_piece, perform_throw
from ..games.yutnori.room import Connection, manager
from ..games.yutnori.schemas import state_to_dict
from ..games.yutnori.types import PlayerIdx


router = APIRouter(prefix="/api/yutnori", tags=["yutnori"])
ws_router = APIRouter(tags=["yutnori"])

log = logging.getLogger(__name__)


# ---------- REST ----------

class CreateRoomReq(BaseModel):
    host_name: str = Field(default="Player 1", max_length=20)


class CreateRoomResp(BaseModel):
    code: str
    your_player_idx: PlayerIdx = 0


@router.post("/rooms", response_model=CreateRoomResp, summary="윷놀이 방 만들기")
async def create_room(body: CreateRoomReq) -> CreateRoomResp:
    room = await manager.create_room(body.host_name.strip() or "Player 1")
    return CreateRoomResp(code=room.code, your_player_idx=0)


class JoinRoomReq(BaseModel):
    guest_name: str = Field(default="Player 2", max_length=20)


class JoinRoomResp(BaseModel):
    code: str
    your_player_idx: PlayerIdx = 1


@router.post("/rooms/{code}/join", response_model=JoinRoomResp, summary="윷놀이 방 참여")
async def join_room(code: str, body: JoinRoomReq) -> JoinRoomResp:
    room = await manager.join_room(code, body.guest_name.strip() or "Player 2")
    if room is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="방을 찾을 수 없거나 이미 가득 찼습니다.",
        )
    return JoinRoomResp(code=room.code, your_player_idx=1)


# ---------- WebSocket ----------

@ws_router.websocket("/ws/yutnori/{code}")
async def yutnori_socket(
    websocket: WebSocket,
    code: str,
    player: int = Query(..., ge=0, le=1),
):
    """
    플레이어가 자기 자리를 점유하면서 실시간 게임 메시지를 주고받는다.
    Query 의 player 는 join 시 받은 your_player_idx 와 일치해야 한다.
    """
    await websocket.accept()

    room = manager.get(code)
    if room is None:
        await websocket.send_json({"type": "error", "message": "방이 존재하지 않습니다."})
        await websocket.close()
        return

    player_idx: PlayerIdx = 0 if player == 0 else 1
    # 이미 그 자리에 다른 연결이 있으면 거부
    if player_idx in room.connections:
        await websocket.send_json({"type": "error", "message": "이 자리는 이미 다른 클라이언트가 사용 중입니다."})
        await websocket.close()
        return

    # 해당 인덱스의 플레이어가 게임 상태에 등록되어 있어야 한다
    if player_idx >= len(room.state.players):
        await websocket.send_json({"type": "error", "message": "아직 참여하지 않은 자리입니다."})
        await websocket.close()
        return

    room.connections[player_idx] = Connection(ws=websocket, player_idx=player_idx)

    # 입장 직후 전체 상태 송신
    await room.broadcast({"type": "state", "state": state_to_dict(room.state)})

    try:
        while True:
            msg: dict[str, Any] = await websocket.receive_json()
            await _handle_message(room, player_idx, msg, websocket)
    except WebSocketDisconnect:
        pass
    except Exception as e:  # noqa: BLE001
        log.exception("WS error in room %s: %s", code, e)
    finally:
        room.connections.pop(player_idx, None)
        # 상대에게 알림
        await room.broadcast({"type": "opponent_left", "player_idx": player_idx})
        # 모두 떠나면 방 정리
        if not room.connections:
            manager.remove(code)


async def _handle_message(room, player_idx: PlayerIdx, msg: dict, ws: WebSocket) -> None:
    async with room.lock:
        mtype = msg.get("type")
        state = room.state

        # 본인 차례 검증 (hello 제외)
        if mtype != "hello" and state.current_player != player_idx:
            await ws.send_json({"type": "error", "message": "지금은 당신의 차례가 아닙니다."})
            return

        if mtype == "hello":
            await ws.send_json({"type": "state", "state": state_to_dict(state)})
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
            if not ok and info.startswith("지금은") or info.startswith("잘못") or info.startswith("이동할") or info.startswith("출발선"):
                # 에러성 메시지면 해당 클라에만
                await ws.send_json({"type": "error", "message": info})
                return
            await room.broadcast({"type": "state", "state": state_to_dict(state)})
            return

        if mtype == "skip":
            end_turn_skip(state)
            await room.broadcast({"type": "state", "state": state_to_dict(state)})
            return

        await ws.send_json({"type": "error", "message": f"알 수 없는 메시지: {mtype}"})
