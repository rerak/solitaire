"""
테트리스 2인 멀티 — 방 + WebSocket 매니저.

게임 자체의 로직(보드, 조각, 충돌) 은 프론트에서만 돌린다 — 서버는 두 플레이어의
state 를 단순 relay 하기만 함.
백엔드의 역할:
  - 방 생성/참여 (4자 코드)
  - 같은 seed 발급 — 두 플레이어가 같은 조각 순서로 시작
  - 한 쪽 보드 변화 메시지 받으면 상대에게 broadcast
  - 한 쪽 게임오버 메시지 받으면 상대에게도 알림
  - 한 쪽 연결 끊기면 상대에게 알림
  - 채팅 메시지 relay + 최근 50개 히스토리 캐싱
  - 관전자 ws: 두 플레이어 보드를 동시에 받음, 채팅 가능

윷놀이 room 패턴 단순화 버전.
"""
from __future__ import annotations

import asyncio
import logging
import random
import string
import time
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket

log = logging.getLogger(__name__)

CHAT_HISTORY_MAX = 50
CHAT_TEXT_MAX = 200


def _gen_code() -> str:
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=4))


@dataclass
class TetrisPlayer:
    """방 안의 한 명. websocket 없으면 disconnected."""
    user_id: int
    name: str
    ws: WebSocket | None = None
    # 최근 보드 snapshot (상대에게 전달). 'board', 'score', 'lines', 'level',
    # 'is_game_over', 'current', 'next' 등 자유 JSON.
    last_state: dict[str, Any] = field(default_factory=dict)


@dataclass
class TetrisSpectator:
    """관전자. 보드를 수신만 하고 점수/공격은 보내지 않음. 채팅은 가능."""
    user_id: int
    name: str
    ws: WebSocket


@dataclass
class ChatMessage:
    sender: str  # display name
    text: str
    ts: float  # epoch seconds
    from_kind: str  # 'player' | 'spectator'

    def to_dict(self) -> dict[str, Any]:
        return {"sender": self.sender, "text": self.text, "ts": self.ts, "from_kind": self.from_kind}


@dataclass
class TetrisRoom:
    code: str
    seed: int
    players: list[TetrisPlayer] = field(default_factory=list)
    spectators: list[TetrisSpectator] = field(default_factory=list)
    chat_history: list[ChatMessage] = field(default_factory=list)
    # 'waiting' | 'playing' | 'finished'
    phase: str = "waiting"
    # 게임오버한 플레이어 idx (0/1) — 가장 먼저 게임오버한 사람이 짐.
    loser_idx: int | None = None
    # 재대전 요청 — 두 플레이어가 모두 요청하면 시드 재생성 후 재시작.
    rematch_requests: set[int] = field(default_factory=set)
    # 누적 매치 수 (한 방에서 여러 매치) — 통계용 데이터 X. UI 표시용.
    match_count: int = 1

    def reset_for_rematch(self) -> int:
        """방을 새 매치 상태로 초기화. 새 seed 반환."""
        import random
        new_seed = random.randint(1, 2**31 - 1)
        self.seed = new_seed
        self.phase = "playing"  # 재대전은 곧바로 카운트다운 → playing
        self.loser_idx = None
        self.rematch_requests = set()
        self.match_count += 1
        for p in self.players:
            p.last_state = {}
        return new_seed

    def add_player(self, user_id: int, name: str) -> int:
        """플레이어 추가 후 idx (0 또는 1) 반환. 꽉 차면 -1."""
        # 같은 user 가 이미 있으면 그 자리 재사용 (재접속)
        for i, p in enumerate(self.players):
            if p.user_id == user_id:
                p.name = name
                return i
        if len(self.players) >= 2:
            return -1
        self.players.append(TetrisPlayer(user_id=user_id, name=name))
        return len(self.players) - 1

    def is_full(self) -> bool:
        return len(self.players) >= 2

    def append_chat(self, sender: str, text: str, from_kind: str) -> ChatMessage:
        text = text.strip()
        if len(text) > CHAT_TEXT_MAX:
            text = text[:CHAT_TEXT_MAX]
        msg = ChatMessage(sender=sender, text=text, ts=time.time(), from_kind=from_kind)
        self.chat_history.append(msg)
        if len(self.chat_history) > CHAT_HISTORY_MAX:
            self.chat_history = self.chat_history[-CHAT_HISTORY_MAX:]
        return msg

    def public_view(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "seed": self.seed,
            "phase": self.phase,
            "loser_idx": self.loser_idx,
            "players": [
                {"idx": i, "name": p.name, "connected": p.ws is not None}
                for i, p in enumerate(self.players)
            ],
            "spectator_count": len(self.spectators),
            "rematch_requested_idx": sorted(self.rematch_requests),
            "match_count": self.match_count,
        }


class TetrisRoomManager:
    """In-memory 방 저장소 + broadcast 헬퍼. 서버 재시작 시 사라짐."""

    def __init__(self) -> None:
        self._rooms: dict[str, TetrisRoom] = {}
        self._lock = asyncio.Lock()

    async def create(self, host_id: int, host_name: str) -> TetrisRoom:
        async with self._lock:
            # 충돌 시 재시도
            for _ in range(10):
                code = _gen_code()
                if code not in self._rooms:
                    break
            else:
                code = _gen_code() + _gen_code()[:1]
            seed = random.randint(1, 2**31 - 1)
            room = TetrisRoom(code=code, seed=seed)
            room.add_player(host_id, host_name)
            self._rooms[code] = room
            return room

    async def join(self, code: str, user_id: int, name: str) -> tuple[TetrisRoom, int] | None:
        async with self._lock:
            room = self._rooms.get(code.upper())
            if room is None:
                return None
            idx = room.add_player(user_id, name)
            if idx == -1:
                return None
            return room, idx

    def get(self, code: str) -> TetrisRoom | None:
        return self._rooms.get(code.upper())

    async def remove(self, code: str) -> None:
        async with self._lock:
            self._rooms.pop(code.upper(), None)

    async def attach_ws(self, code: str, user_id: int, ws: WebSocket) -> tuple[TetrisRoom, int] | None:
        async with self._lock:
            room = self._rooms.get(code.upper())
            if room is None:
                return None
            for i, p in enumerate(room.players):
                if p.user_id == user_id:
                    p.ws = ws
                    return room, i
            return None

    async def detach_ws(self, code: str, user_id: int) -> None:
        async with self._lock:
            room = self._rooms.get(code.upper())
            if room is None:
                return
            for p in room.players:
                if p.user_id == user_id:
                    p.ws = None

    async def broadcast(
        self,
        code: str,
        payload: dict[str, Any],
        *,
        except_user_id: int | None = None,
        include_spectators: bool = True,
    ) -> None:
        room = self._rooms.get(code.upper())
        if room is None:
            return
        for p in room.players:
            if except_user_id is not None and p.user_id == except_user_id:
                continue
            if p.ws is None:
                continue
            try:
                await p.ws.send_json(payload)
            except Exception:
                # 끊긴 ws — 다음에 정리
                pass
        if include_spectators:
            for sp in room.spectators:
                if except_user_id is not None and sp.user_id == except_user_id:
                    continue
                try:
                    await sp.ws.send_json(payload)
                except Exception:
                    pass

    async def attach_spectator(
        self, code: str, user_id: int, name: str, ws: WebSocket,
    ) -> TetrisRoom | None:
        """관전자 등록. 게임 진행에 영향 주지 않음. 한 user 가 두 번 attach 하면 새 ws 로 교체."""
        async with self._lock:
            room = self._rooms.get(code.upper())
            if room is None:
                return None
            # 같은 user 의 기존 관전자 ws 가 있으면 교체
            for sp in room.spectators:
                if sp.user_id == user_id:
                    sp.ws = ws
                    sp.name = name
                    return room
            room.spectators.append(TetrisSpectator(user_id=user_id, name=name, ws=ws))
            return room

    async def detach_spectator(self, code: str, user_id: int) -> None:
        async with self._lock:
            room = self._rooms.get(code.upper())
            if room is None:
                return
            room.spectators = [sp for sp in room.spectators if sp.user_id != user_id]


manager = TetrisRoomManager()
