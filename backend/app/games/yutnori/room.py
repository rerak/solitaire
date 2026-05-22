"""
윷놀이 Room 매니저 — 인메모리.

운영 환경에서 단일 워커 가정 (Render free tier 1 worker). 멀티 워커로
확장하면 Redis pub/sub 같은 백엔드가 필요해진다.
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from typing import Optional

from fastapi import WebSocket

from .logic import add_guest, new_room
from .types import GameState


@dataclass
class Connection:
    ws: WebSocket
    player_idx: int


@dataclass
class Room:
    state: GameState
    connections: dict[int, Connection] = field(default_factory=dict)
    user_ids: dict[int, int] = field(default_factory=dict)  # player_idx → user_id (0=익명)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    # 현재 활성 AFK 감시 task. 매 상태 변경 시 취소 후 재예약.
    afk_task: Optional[asyncio.Task] = None

    @property
    def code(self) -> str:
        return self.state.room_code

    async def broadcast(self, message: dict) -> None:
        """모든 연결된 플레이어에게 메시지 전송. 끊긴 연결은 무시."""
        for conn in list(self.connections.values()):
            try:
                await conn.ws.send_json(message)
            except Exception:
                # 끊긴 연결은 disconnect 핸들러가 정리할 것
                pass

    def cancel_afk_task(self) -> None:
        if self.afk_task is not None and not self.afk_task.done():
            self.afk_task.cancel()
        self.afk_task = None


class RoomManager:
    """모든 활성 방을 보관."""

    def __init__(self) -> None:
        self._rooms: dict[str, Room] = {}
        self._lock = asyncio.Lock()

    async def create_room(self, host_name: str, max_players: int = 2) -> Room:
        async with self._lock:
            # 코드 중복 시 재시도 (확률적으로 극히 낮음)
            for _ in range(8):
                state = new_room(host_name, max_players=max_players)
                if state.room_code not in self._rooms:
                    room = Room(state=state)
                    self._rooms[state.room_code] = room
                    return room
            raise RuntimeError("방 코드 생성 실패. 다시 시도해 주세요.")

    async def join_room(self, code: str, guest_name: str) -> Optional[int]:
        """게스트 참가 → 부여된 player_idx (0..max-1) 또는 None (자리 없음)."""
        async with self._lock:
            room = self._rooms.get(code.upper())
            if room is None:
                return None
            return add_guest(room.state, guest_name)

    def get(self, code: str) -> Optional[Room]:
        return self._rooms.get(code.upper())

    def remove(self, code: str) -> None:
        self._rooms.pop(code.upper(), None)


# 모듈 단위 전역 매니저 (FastAPI 앱 라이프타임 동안 유지)
manager = RoomManager()
