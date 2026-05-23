"""
상점 카탈로그 — 코인으로 잠금 해제 가능한 아이템 정의.

기본 아이템 (free)은 카탈로그에 없음 — 누구나 사용 가능.
이 카탈로그는 잠금 해제 대상만 나열.
"""
from __future__ import annotations

from typing import Final, TypedDict


class ShopItemDef(TypedDict):
    id: str
    category: str  # 'card_design' | 'accessory' | 'theme'
    name: str
    cost: int
    preview_icon: str | None
    preview_color: str | None


SHOP_ITEMS: Final[list[ShopItemDef]] = [
    # === 카드 디자인 ===
    {
        "id": "card_neon",
        "category": "card_design",
        "name": "네온 글로우",
        "cost": 300,
        "preview_icon": "♠",
        "preview_color": "linear-gradient(135deg, #06b6d4, #a855f7)",
    },
    {
        "id": "card_minimal_ink",
        "category": "card_design",
        "name": "미니멀 잉크",
        "cost": 250,
        "preview_icon": "♣",
        "preview_color": "#f4f1ea",
    },
    {
        "id": "card_retro_arcade",
        "category": "card_design",
        "name": "레트로 아케이드",
        "cost": 500,
        "preview_icon": "♥",
        "preview_color": "linear-gradient(135deg, #fb923c, #f43f5e)",
    },
    {
        "id": "card_galaxy",
        "category": "card_design",
        "name": "갤럭시",
        "cost": 800,
        "preview_icon": "✦",
        "preview_color": "linear-gradient(135deg, #1e1b4b, #312e81, #6366f1)",
    },
    # === 캐릭터 액세서리 ===
    {
        "id": "acc_crown",
        "category": "accessory",
        "name": "왕관",
        "cost": 500,
        "preview_icon": "👑",
        "preview_color": "#fef3c7",
    },
    {
        "id": "acc_wizard",
        "category": "accessory",
        "name": "마법사 모자",
        "cost": 350,
        "preview_icon": "🧙",
        "preview_color": "#ddd6fe",
    },
    {
        "id": "acc_sunglasses",
        "category": "accessory",
        "name": "선글라스",
        "cost": 200,
        "preview_icon": "🕶️",
        "preview_color": "#e5e7eb",
    },
    # === 테마 ===
    {
        "id": "theme_sakura",
        "category": "theme",
        "name": "벚꽃 (Sakura)",
        "cost": 400,
        "preview_icon": "🌸",
        "preview_color": "#fce7f3",
    },
    {
        "id": "theme_midnight",
        "category": "theme",
        "name": "미드나잇",
        "cost": 400,
        "preview_icon": "🌙",
        "preview_color": "#0f172a",
    },
    {
        "id": "theme_ocean",
        "category": "theme",
        "name": "오션",
        "cost": 350,
        "preview_icon": "🌊",
        "preview_color": "linear-gradient(180deg, #0891b2, #1e3a8a)",
    },
]

ITEM_BY_ID: Final[dict[str, ShopItemDef]] = {item["id"]: item for item in SHOP_ITEMS}
