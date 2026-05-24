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

from ...shared.deps import CurrentUser, DbSession
from ...shared.models import User, UserFriend
from ...shared.services.display_name import display_name_for
from sqlalchemy import select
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


class InviteFriendReq(BaseModel):
    friend_id: int


class InviteFriendResp(BaseModel):
    code: str
    seed: int


@router.post(
    "/invite",
    response_model=InviteFriendResp,
    summary="친구를 테트리스 대전에 초대",
)
async def invite_friend(
    payload: InviteFriendReq, user: CurrentUser, db: DbSession,
) -> InviteFriendResp:
    """방을 만들고 친구에게 알림으로 코드 전송. 친구는 알림 클릭으로 입장."""
    # 친구 관계 확인 (양방향 mutual)
    rel = db.execute(
        select(UserFriend).where(
            UserFriend.user_id == user.id,
            UserFriend.friend_id == payload.friend_id,
        )
    ).scalar_one_or_none()
    if rel is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="친구가 아닙니다. 친구 추가 후 초대해 주세요.",
        )
    friend = db.get(User, payload.friend_id)
    if friend is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="친구가 없습니다.")

    # 방 만들기
    host_name = display_name_for(user.display_name, user.email, user.id)
    room = await manager.create(user.id, host_name)

    # 알림 보내기
    from ...routers.notifications import create_notification
    create_notification(
        db,
        user_id=friend.id,
        kind="tetris_invite",
        message=f"{host_name} 님이 테트리스 대전에 초대했어요 — 방 {room.code}",
        data={
            "room_code": room.code,
            "from_user_id": user.id,
            "from_name": host_name,
        },
    )
    db.commit()
    return InviteFriendResp(code=room.code, seed=room.seed)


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
    # 채팅 히스토리 — 재접속/지각 입장 시 이전 대화 보여주기
    if room.chat_history:
        await websocket.send_json({
            "type": "chat_history",
            "history": [c.to_dict() for c in room.chat_history],
        })

    # 두 명 다 모이면 카운트다운 후 playing 전환.
    # 카운트다운은 백엔드에서 broadcast — 두 클라이언트 시계가 거의 동시에.
    if room.is_full() and room.phase == "waiting":
        room.phase = "playing"
        await manager.broadcast(code, {"type": "room", "room": room.public_view()})
        import asyncio as _asyncio
        async def _countdown() -> None:
            for s in (3, 2, 1):
                await manager.broadcast(code, {"type": "countdown", "secs": s})
                await _asyncio.sleep(1)
            await manager.broadcast(code, {"type": "start"})
        _asyncio.create_task(_countdown())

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
            elif mtype == "attack_lines":
                # 공격 라인 — 상대에게 그대로 relay (관전자는 제외)
                count = int(msg.get("count") or 0)
                if count > 0:
                    await manager.broadcast(
                        code,
                        {"type": "attack_lines", "count": count, "from_idx": my_idx},
                        except_user_id=user_id,
                        include_spectators=False,
                    )
            elif mtype == "chat":
                text = str(msg.get("text") or "").strip()
                if text:
                    sender_name = room.players[my_idx].name
                    chat = room.append_chat(sender_name, text, "player")
                    await manager.broadcast(
                        code,
                        {"type": "chat", "chat": chat.to_dict()},
                    )
            elif mtype == "rematch":
                # 경기 끝난 상태에서만 의미 있음.
                if room.phase != "finished":
                    continue
                room.rematch_requests.add(my_idx)
                await manager.broadcast(
                    code,
                    {"type": "room", "room": room.public_view()},
                )
                # 양쪽 모두 요청했으면 재시작.
                if room.is_full() and {0, 1}.issubset(room.rematch_requests):
                    new_seed = room.reset_for_rematch()
                    await manager.broadcast(
                        code,
                        {"type": "rematch_start", "seed": new_seed, "match_count": room.match_count},
                    )
                    await manager.broadcast(code, {"type": "room", "room": room.public_view()})
                    # 카운트다운 다시.
                    import asyncio as _asyncio
                    async def _rematch_countdown() -> None:
                        for s in (3, 2, 1):
                            await manager.broadcast(code, {"type": "countdown", "secs": s})
                            await _asyncio.sleep(1)
                        await manager.broadcast(code, {"type": "start"})
                    _asyncio.create_task(_rematch_countdown())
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


@ws_router.websocket("/ws/tetris-multi/{code}/spectate")
async def tetris_spectate_ws(
    websocket: WebSocket,
    code: str,
    user_id: int = Query(...),
    name: str = Query("관전자"),
) -> None:
    """관전자 WS — 두 플레이어 보드 + 채팅 수신, 채팅만 송신 가능."""
    await websocket.accept()
    room = await manager.attach_spectator(code, user_id, name, websocket)
    if room is None:
        await websocket.send_json({"type": "error", "message": "방을 찾을 수 없습니다."})
        await websocket.close()
        return

    # 초기 방 + 두 플레이어의 최근 보드 + 채팅 히스토리.
    # last_state 는 캐싱된 스냅샷이고, 그 사이에 새 state 가 broadcast 됐을 수 있으므로
    # 관전자가 곧 그 새 state 도 받음 — 순서만 보장하면 됨 (TCP).
    await websocket.send_json({"type": "room", "room": room.public_view()})
    if room.chat_history:
        await websocket.send_json({
            "type": "chat_history",
            "history": [c.to_dict() for c in room.chat_history],
        })
    for i, p in enumerate(room.players):
        if p.last_state:
            await websocket.send_json(
                {"type": "opponent_state", "state": p.last_state, "from_idx": i},
            )
    # 게임이 이미 끝난 방이면 결과도 즉시 알림 — 늦게 들어온 관전자가 verdict 본다.
    if room.phase == "finished" and room.loser_idx is not None:
        await websocket.send_json(
            {"type": "opponent_game_over", "loser_idx": room.loser_idx},
        )
    # 방에 관전자 들어왔다고 알림 (전체 broadcast — spectator_count 갱신용)
    await manager.broadcast(code, {"type": "room", "room": room.public_view()})

    try:
        while True:
            msg = await websocket.receive_json()
            mtype = msg.get("type")
            if mtype == "chat":
                text = str(msg.get("text") or "").strip()
                if text:
                    chat = room.append_chat(name, text, "spectator")
                    await manager.broadcast(
                        code,
                        {"type": "chat", "chat": chat.to_dict()},
                    )
            elif mtype == "ping":
                await websocket.send_json({"type": "pong"})
            # 그 외 (state/game_over/attack) 는 관전자가 보내도 무시
    except WebSocketDisconnect:
        await manager.detach_spectator(code, user_id)
        room2 = manager.get(code)
        if room2:
            await manager.broadcast(code, {"type": "room", "room": room2.public_view()})
    except Exception:
        log.exception("[tetris-multi spectate ws] unexpected error")
        try:
            await websocket.close()
        except Exception:
            pass
