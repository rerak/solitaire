"""
윷놀이 직렬화 — GameState 를 클라이언트가 받기 좋은 dict 로.
"""
from __future__ import annotations

from typing import Any

from .types import GameState


def piece_to_dict(p) -> dict[str, Any]:
    return {
        "id": p.id,
        "owner": p.owner,
        "position": p.position,
        "finished": p.finished,
    }


def player_to_dict(p) -> dict[str, Any]:
    return {
        "idx": p.idx,
        "name": p.name,
        "pieces": [piece_to_dict(pc) for pc in p.pieces],
        "finished_count": p.finished_count,
    }


def state_to_dict(s: GameState) -> dict[str, Any]:
    return {
        "room_code": s.room_code,
        "max_players": s.max_players,
        "players": [player_to_dict(pl) for pl in s.players],
        "current_player": s.current_player,
        "phase": s.phase,
        "pending_throws": [t.value for t in s.pending_throws],
        "last_throw": s.last_throw.value if s.last_throw else None,
        "winner": s.winner,
        "rematch_votes": sorted(list(s.rematch_votes)),
        "turn_deadline_epoch": s.turn_deadline_epoch,
    }
