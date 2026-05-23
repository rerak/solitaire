"""
펫 라우터 — 펫(고양이) 진화 상태 조회.

츄르(treats) 누적은 게임 한 판마다 1개씩 자동 적립 (다른 라우터에서 grant_treat).
이 엔드포인트는 단순 조회만 — 클라가 사이드바에 진행 바, 펫 외형 결정 등에 사용.
"""
from __future__ import annotations

from fastapi import APIRouter

from ..shared.deps import CurrentUser
from ..shared.schemas import PetStatePublic
from ..shared.services.progression import PET_STAGE_THRESHOLDS, pet_stage_from_treats

router = APIRouter(prefix="/api/pet", tags=["pet"])


def _next_threshold(treats: int) -> int | None:
    for threshold, _name in PET_STAGE_THRESHOLDS:
        if treats < threshold:
            return threshold
    return None


@router.get("", response_model=PetStatePublic, summary="내 펫 상태")
def get_pet_state(user: CurrentUser) -> PetStatePublic:
    treats = int(user.pet_treats or 0)
    return PetStatePublic(
        treats=treats,
        stage=pet_stage_from_treats(treats),
        next_threshold=_next_threshold(treats),
    )
