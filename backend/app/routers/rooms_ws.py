"""
방 룸 실시간 동기화 — 같은 방에 있는 친구들의 캐릭터 위치를 공유.

엔드포인트
- WS /ws/rooms/{room_code}?user_id=N   같은 방 내 위치 공유

메시지 프로토콜 (JSON)
  Client → Server:
    {"type": "hello", "appearance": {...}}            연결 확립 + 외형 전달
    {"type": "move", "x": float, "y": float, "facing": "down|up|left|right"}

  Server → Client (broadcast 또는 개별):
    {"type": "presence", "visitors": [{user_id, name, level, x, y, facing, appearance}]}
    {"type": "joined", "visitor": {...}}
    {"type": "left", "user_id": int}
"""
from __future__ import annotations

import asyncio
import json
import logging
from dataclasses import dataclass, field
from typing import Any

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from ..shared.database import SessionLocal
from ..shared.models import User, UserCharacter
from ..shared.services.display_name import display_name_for
from ..shared.services.progression import ProgressionSnapshot

ws_router = APIRouter(tags=["rooms"])

log = logging.getLogger(__name__)


@dataclass
class Visitor:
    user_id: int
    name: str
    level: int
    appearance: dict[str, str]
    ws: WebSocket
    x: float = 200.0
    y: float = 380.0
    facing: str = "down"

    def public_dict(self) -> dict[str, Any]:
        return {
            "user_id": self.user_id,
            "name": self.name,
            "level": self.level,
            "appearance": self.appearance,
            "x": self.x,
            "y": self.y,
            "facing": self.facing,
        }


@dataclass
class Room:
    code: int
    visitors: dict[int, Visitor] = field(default_factory=dict)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class Manager:
    def __init__(self) -> None:
        self.rooms: dict[int, Room] = {}
        self.lock = asyncio.Lock()

    async def get_or_create(self, code: int) -> Room:
        async with self.lock:
            r = self.rooms.get(code)
            if r is None:
                r = Room(code=code)
                self.rooms[code] = r
            return r

    async def remove_if_empty(self, code: int) -> None:
        async with self.lock:
            r = self.rooms.get(code)
            if r is not None and not r.visitors:
                self.rooms.pop(code, None)


manager = Manager()


def _build_visitor(user: User, char: UserCharacter | None, ws: WebSocket) -> Visitor:
    snap = ProgressionSnapshot.from_xp(user.total_xp or 0)
    name = display_name_for(user.display_name, user.email, user.id)
    if char is None:
        appearance = {
            "skin_color": "#fcd5b5",
            "hair_color": "#3a2a1a",
            "top_color": "#3b82f6",
            "bottom_color": "#1f2937",
            "hair_style": "short",
            "accessory": "none",
        }
    else:
        appearance = {
            "skin_color": char.skin_color,
            "hair_color": char.hair_color,
            "top_color": char.top_color,
            "bottom_color": char.bottom_color,
            "hair_style": char.hair_style,
            "accessory": char.accessory,
        }
    return Visitor(
        user_id=user.id,
        name=name,
        level=snap.level,
        appearance=appearance,
        ws=ws,
    )


async def _send(ws: WebSocket, payload: dict[str, Any]) -> None:
    try:
        await ws.send_text(json.dumps(payload))
    except Exception:
        # 연결 끊김 — 호출부에서 정리
        pass


async def _broadcast(room: Room, payload: dict[str, Any], exclude_user: int | None = None) -> None:
    for v in list(room.visitors.values()):
        if exclude_user is not None and v.user_id == exclude_user:
            continue
        await _send(v.ws, payload)


@ws_router.websocket("/ws/rooms/{room_code}")
async def room_ws(
    ws: WebSocket,
    room_code: int,
    user_id: int = Query(...),
) -> None:
    await ws.accept()

    # 유저/캐릭터 조회 (DB 동기 호출 — to_thread 로 우회)
    def _load() -> tuple[User | None, UserCharacter | None]:
        with SessionLocal() as db:
            user = db.get(User, user_id)
            char = db.get(UserCharacter, user_id) if user else None
            return user, char

    user, char = await asyncio.to_thread(_load)
    if user is None:
        await _send(ws, {"type": "error", "message": "unknown user"})
        await ws.close()
        return

    room = await manager.get_or_create(room_code)
    visitor = _build_visitor(user, char, ws)

    async with room.lock:
        # 같은 user_id 가 이미 있으면 옛 연결 정리
        prev = room.visitors.pop(user_id, None)
        if prev is not None:
            try:
                await prev.ws.close()
            except Exception:
                pass
        room.visitors[user_id] = visitor

    # 첫 응답: 현재 방의 visitors 전체 목록 (자기 자신 포함)
    await _send(ws, {
        "type": "presence",
        "visitors": [v.public_dict() for v in room.visitors.values()],
    })
    # 나머지에게 joined 알림
    await _broadcast(room, {"type": "joined", "visitor": visitor.public_dict()}, exclude_user=user_id)

    try:
        while True:
            text = await ws.receive_text()
            try:
                msg = json.loads(text)
            except json.JSONDecodeError:
                continue
            mtype = msg.get("type")
            if mtype == "move":
                # 위치 갱신 + 브로드캐스트
                x = float(msg.get("x", visitor.x))
                y = float(msg.get("y", visitor.y))
                facing = str(msg.get("facing", visitor.facing))
                visitor.x = x
                visitor.y = y
                visitor.facing = facing
                await _broadcast(
                    room,
                    {
                        "type": "move",
                        "user_id": user_id,
                        "x": x,
                        "y": y,
                        "facing": facing,
                    },
                    exclude_user=user_id,
                )
            elif mtype == "hello":
                # 클라이언트가 외형 업데이트를 보낼 수 있음
                ap = msg.get("appearance")
                if isinstance(ap, dict):
                    visitor.appearance.update({k: v for k, v in ap.items() if isinstance(v, str)})
                await _broadcast(
                    room,
                    {"type": "joined", "visitor": visitor.public_dict()},
                    exclude_user=user_id,
                )
            elif mtype == "chat":
                # 채팅 — 빈 메시지/너무 긴 메시지 무시
                raw = msg.get("message")
                if not isinstance(raw, str):
                    continue
                text_msg = raw.strip()
                if not text_msg or len(text_msg) > 200:
                    continue
                # 모든 참가자 (본인 포함) 에게 broadcast — 본인 채팅이 채팅창에 보이도록.
                await _broadcast(
                    room,
                    {
                        "type": "chat",
                        "user_id": user_id,
                        "name": visitor.name,
                        "message": text_msg,
                    },
                )
    except WebSocketDisconnect:
        pass
    except Exception as e:
        log.warning("room ws error user=%s room=%s: %s", user_id, room_code, e)
    finally:
        async with room.lock:
            room.visitors.pop(user_id, None)
        await _broadcast(room, {"type": "left", "user_id": user_id})
        await manager.remove_if_empty(room_code)
        try:
            await ws.close()
        except Exception:
            pass
