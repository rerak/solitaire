"""
사용자 표시명 — 닉네임이 있으면 그것, 없으면 email 의 앞부분.

모든 위치 (리더보드 / 친구 목록 / 방명록 / 룸 공개 정보) 에서 일관된 규칙을 쓰기 위해
한 곳에서 정의.
"""
from __future__ import annotations


def display_name_for(nickname: str | None, email: str | None, user_id: int) -> str:
    if nickname:
        return nickname
    if email:
        return email.split("@", 1)[0]
    return f"player-{user_id}"
