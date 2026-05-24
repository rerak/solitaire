"""
테트리스 2인 멀티 — REST + WebSocket.

REST:
  POST /api/tetris-multi/rooms        새 방 만들기 → {code, seed, your_idx}
  POST /api/tetris-multi/rooms/{code}/join → 방 참여 → {code, seed, your_idx}
  GET  /api/tetris-multi/rooms/{code} → 방 공개 정보

WebSocket:
  /ws/tetris-multi/{code}?user_id=N
  C → S:
    {"type":"hello"}                          연결 확립
    {"type":"state", "state": {...}}          내 보드 snapshot — 상대에게 relay
    {"type":"game_over"}                      내 게임오버 알림
    {"type":"ready"}                          (선택) 준비 신호
  S → C:
    {"type":"room", "room": {...}}            방 공개 정보 (양쪽 변화 시)
    {"type":"opponent_state", "state": {...}} 상대 보드 snapshot
    {"type":"opponent_game_over"}             상대가 졌어요 (= 내가 이김)
    {"type":"opponent_left"}                  상대 연결 끊김
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel

from ...shared.deps import CurrentUser
from ...shared.services.display_name import display_name_for
from .room import manager

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tetris-multi", tags=["tetris-multi"])
ws_router = APIRouter(tags=["tetris-multi"])


class CreateRoomResp(BaseModel):
    code: str
    seed: int
    your_idx: int


class JoinRoomResp(BaseModel):
    code: str
    seed: int
    your_idx: int


@router.post("/rooms", response_model=CreateRoomResp, summary="2인 방 만들기")
async def create_room(user: CurrentUser) -> CreateRoomResp:
    name = display_name_for(user.display_name, user.email, user.id)
    room = await manager.create(user.id, name)
    return CreateRoomResp(code=room.code, seed=room.seed, your_idx=0)


@router.post("/rooms/{code}/join", response_model=JoinRoomResp, summary="방 참여")
async def join_room(code: str, user: CurrentUser) -> JoinRoomResp:
    name = display_name_for(user.display_name, user.email, user.id)
    result = await manager.join(code, user.id, name)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="해당 방을 찾을 수 없거나 이미 꽉 찼습니다.",
        )
    room, idx = result
    return JoinRoomResp(code=room.code, seed=room.seed, your_idx=idx)


@router.get("/rooms/{code}", summary="방 공개 정보")
async def get_room(code: str, _: CurrentUser) -> dict:
    room = manager.get(code)
    if room is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="존재하지 않는 방입니다.")
    return room.public_view()


@ws_router.websocket("/ws/tetris-multi/{code}")
async def tetris_ws(websocket: WebSocket, code: str, user_id: int = Query(...)) -> None:
    await websocket.accept()
    attached = await manager.attach_ws(code, user_id, websocket)
    if attached is None:
        await websocket.send_json({"type": "error", "message": "방에 입장하지 못했습니다."})
        await websocket.close()
        return
    room, my_idx = attached

    # 첫 방 정보 전송 + 상대에게 join 알림
    await websocket.send_json({"type": "room", "room": room.public_view()})
    await manager.broadcast(code, {"type": "room", "room": room.public_view()}, except_user_id=user_id)

    # 두 명 다 모이면 phase=playing 자동 전환
    if room.is_full() and room.phase == "waiting":
        room.phase = "playing"
        await manager.broadcast(code, {"type": "room", "room": room.public_view()})

    try:
        while True:
            msg = await websocket.receive_json()
            mtype = msg.get("type")
            if mtype == "state":
                # 내 보드 snapshot 을 상대에게 relay
                state = msg.get("state") or {}
                # 방에 캐싱 (재접속 시 즉시 보여주기 위함)
                room.players[my_idx].last_state = state
                await manager.broadcast(
                    code,
                    {"type": "opponent_state", "state": state, "from_idx": my_idx},
                    except_user_id=user_id,
                )
            elif mtype == "game_over":
                # 내가 졌다 — 상대에게 win 알림
                if room.loser_idx is None:
                    room.loser_idx = my_idx
                    room.phase = "finished"
                    await manager.broadcast(
                        code,
                        {"type": "opponent_game_over", "loser_idx": my_idx},
                        except_user_id=user_id,
                    )
                    await manager.broadcast(code, {"type": "room", "room": room.public_view()})
            elif mtype == "ping":
                await websocket.send_json({"type": "pong"})
            else:
                # 알 수 없는 타입 무시
                pass
    except WebSocketDisconnect:
        await manager.detach_ws(code, user_id)
        await manager.broadcast(
            code,
            {"type": "opponent_left", "from_idx": my_idx},
            except_user_id=user_id,
        )
        # 방의 양쪽 다 disconnected 면 방 제거
        room2 = manager.get(code)
        if room2 and all(p.ws is None for p in room2.players):
            await manager.remove(code)
    except Exception:
        log.exception("[tetris-multi ws] unexpected error")
        try:
            await websocket.close()
        except Exception:
            pass
