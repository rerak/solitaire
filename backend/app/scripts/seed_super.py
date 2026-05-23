"""
운영자 슈퍼 계정 시드 — 모든 잠금해제 + 모든 도전과제 + 최고 레벨.

매 시작 시점에 idempotent 하게 동작 — 계정이 없으면 만들고, 있으면 보강만 한다.

자격증명: super@super.com / supersuper123!
  본 계정은 운영자 본인 전용. 비밀번호는 alembic_version, JWT_SECRET_KEY
  등과 동급으로 보호되어야 하며 (코드/저장소에 평문 노출 X) — bcrypt 해시만
  코드에 두고, 평문은 환경변수 SEED_SUPER_PASSWORD 로 받는 것이 정석.

  현재는 개발 편의를 위해 평문도 함께 둠. 운영에서 위험하다고 판단되면
  SEED_SUPER_PASSWORD 환경변수로 덮어쓰면 됨.
"""
from __future__ import annotations

import logging
import os
from datetime import UTC, date, datetime

from sqlalchemy.orm import Session

from ..shared.data.achievements import ACHIEVEMENTS
from ..shared.data.shop_catalog import SHOP_ITEMS
from ..shared.database import SessionLocal
from ..shared.models import AchievementUnlock, User, UserCharacter, UserUnlock
from ..shared.security import hash_password

log = logging.getLogger(__name__)

SUPER_EMAIL = "super@super.com"
SUPER_DEFAULT_PASSWORD = "supersuper123!"
SUPER_DISPLAY_NAME = "SUPER"
# 운영자 계정 — 코인/XP 를 의도적으로 매우 높게.
SUPER_COINS = 9_999_999
# Level 99 ≈ 50 * 98 * 99 = 485_100. 여유롭게 1_000_000 으로.
SUPER_TOTAL_XP = 1_000_000


def _get_password() -> str:
    return os.environ.get("SEED_SUPER_PASSWORD", SUPER_DEFAULT_PASSWORD)


def seed_super_account() -> None:
    """슈퍼 계정 보강. 어떤 상태에서 호출해도 안전 (idempotent)."""
    db: Session = SessionLocal()
    try:
        user = db.query(User).filter(User.email == SUPER_EMAIL).one_or_none()
        if user is None:
            user = User(
                email=SUPER_EMAIL,
                password_hash=hash_password(_get_password()),
                display_name=SUPER_DISPLAY_NAME,
                total_xp=SUPER_TOTAL_XP,
                coins=SUPER_COINS,
                login_streak=0,
                last_login_date=None,
            )
            db.add(user)
            db.flush()
            log.info("[seed_super] created user id=%s", user.id)
        else:
            # 이미 존재하면 보강만 — 비밀번호는 건드리지 않음 (운영자가 바꿨을
            # 수도 있음). 단 display_name / total_xp / coins 는 최소값을 보장.
            if not user.display_name:
                user.display_name = SUPER_DISPLAY_NAME
            if (user.total_xp or 0) < SUPER_TOTAL_XP:
                user.total_xp = SUPER_TOTAL_XP
            if (user.coins or 0) < SUPER_COINS:
                user.coins = SUPER_COINS

        # 모든 상점 아이템 잠금해제
        existing_unlocks = {
            row[0]
            for row in db.query(UserUnlock.item_id).filter(UserUnlock.user_id == user.id).all()
        }
        for item in SHOP_ITEMS:
            if item["id"] in existing_unlocks:
                continue
            db.add(
                UserUnlock(
                    user_id=user.id,
                    item_id=item["id"],
                    unlocked_at=datetime.now(UTC),
                )
            )

        # 모든 도전과제 해금
        existing_achievements = {
            row[0]
            for row in db.query(AchievementUnlock.code).filter(
                AchievementUnlock.user_id == user.id
            ).all()
        }
        for ach in ACHIEVEMENTS:
            if ach.code in existing_achievements:
                continue
            db.add(
                AchievementUnlock(
                    user_id=user.id,
                    code=ach.code,
                    unlocked_at=datetime.now(UTC),
                )
            )

        # 기본 캐릭터 row — 없으면 만든다 (외형은 default 사용)
        char = db.get(UserCharacter, user.id)
        if char is None:
            db.add(UserCharacter(user_id=user.id))

        db.commit()
        log.info(
            "[seed_super] OK user_id=%s unlocks=%s achievements=%s",
            user.id,
            len(SHOP_ITEMS),
            len(ACHIEVEMENTS),
        )
    except Exception:
        db.rollback()
        log.exception("[seed_super] failed")
    finally:
        db.close()
