"""
XP 상점 라우터 — 코인으로 카드 디자인 / 액세서리 / 테마 잠금 해제.

엔드포인트
- GET  /api/shop            카탈로그 + 보유 코인 + 잠금해제 상태
- POST /api/shop/purchase   아이템 구매 (코인 차감)
"""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select

from ..shared.data.shop_catalog import ITEM_BY_ID, SHOP_ITEMS
from ..shared.deps import CurrentUser, DbSession
from ..shared.models import UserUnlock

router = APIRouter(prefix="/api/shop", tags=["shop"])


class ShopItemPublic(BaseModel):
    id: str
    category: str
    name: str
    cost: int
    owned: bool
    preview_icon: str | None
    preview_color: str | None


class ShopCatalog(BaseModel):
    coins: int
    items: list[ShopItemPublic]


class PurchaseRequest(BaseModel):
    item_id: str


def _build_catalog(user, db) -> ShopCatalog:
    owned_ids = set(
        db.scalars(select(UserUnlock.item_id).where(UserUnlock.user_id == user.id))
    )
    return ShopCatalog(
        coins=user.coins or 0,
        items=[
            ShopItemPublic(
                id=item["id"],
                category=item["category"],
                name=item["name"],
                cost=item["cost"],
                owned=item["id"] in owned_ids,
                preview_icon=item.get("preview_icon"),
                preview_color=item.get("preview_color"),
            )
            for item in SHOP_ITEMS
        ],
    )


@router.get("", response_model=ShopCatalog, summary="상점 카탈로그")
def get_catalog(user: CurrentUser, db: DbSession) -> ShopCatalog:
    return _build_catalog(user, db)


@router.post("/purchase", response_model=ShopCatalog, summary="아이템 구매")
def purchase(payload: PurchaseRequest, user: CurrentUser, db: DbSession) -> ShopCatalog:
    item = ITEM_BY_ID.get(payload.item_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="존재하지 않는 아이템입니다.")
    # 이미 보유?
    existing = db.execute(
        select(UserUnlock).where(
            UserUnlock.user_id == user.id, UserUnlock.item_id == payload.item_id,
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="이미 보유한 아이템입니다.")
    # 코인 부족?
    cost = int(item["cost"])
    if (user.coins or 0) < cost:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="코인이 부족합니다.")
    user.coins = (user.coins or 0) - cost
    db.add(UserUnlock(user_id=user.id, item_id=payload.item_id, unlocked_at=datetime.now(UTC)))
    db.commit()
    db.refresh(user)
    return _build_catalog(user, db)
