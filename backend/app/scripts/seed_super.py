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
import traceback
from datetime import UTC, datetime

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


def _log_step(step: str, log_fn=log.info) -> None:
    log_fn("[seed_super] step=%s", step)


def seed_super_account() -> None:
    """슈퍼 계정 보강. 어떤 상태에서 호출해도 안전 (idempotent).

    단계별 로깅 + 트레이스백 한 줄 출력 — Render 검색에서 원인 식별 용이.
    """
    db: Session = SessionLocal()
    current_step = "start"
    try:
        current_step = "lookup_user"
        _log_step(current_step)
        user = db.query(User).filter(User.email == SUPER_EMAIL).one_or_none()

        if user is None:
            current_step = "create_user"
            _log_step(current_step)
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
            current_step = "update_user"
            _log_step(current_step)
            if not user.display_name:
                user.display_name = SUPER_DISPLAY_NAME
            if (user.total_xp or 0) < SUPER_TOTAL_XP:
                user.total_xp = SUPER_TOTAL_XP
            if (user.coins or 0) < SUPER_COINS:
                user.coins = SUPER_COINS

        current_step = "unlocks_query"
        _log_step(current_step)
        # 같은 commit 안에서도 카탈로그 내부 중복으로 두 번 INSERT 하지 않도록,
        # DB 조회 결과로 시작한 set 을 동적으로 갱신.
        seen_unlocks: set[str] = {
            row[0]
            for row in db.query(UserUnlock.item_id).filter(UserUnlock.user_id == user.id).all()
        }

        current_step = "unlocks_insert"
        _log_step(current_step)
        for item in SHOP_ITEMS:
            item_id = item["id"]
            if item_id in seen_unlocks:
                continue
            db.add(
                UserUnlock(
                    user_id=user.id,
                    item_id=item_id,
                    unlocked_at=datetime.now(UTC),
                )
            )
            seen_unlocks.add(item_id)

        current_step = "achievements_query"
        _log_step(current_step)
        # 카탈로그(ACHIEVEMENTS) 가 같은 code 를 두 번 등록할 수도 있으므로 (실제
        # 운영 카탈로그에서 그런 케이스가 발견됨), seen 을 동적으로 갱신해
        # unique (user_id, code) 위반을 예방.
        seen_achievements: set[str] = {
            row[0]
            for row in db.query(AchievementUnlock.code).filter(
                AchievementUnlock.user_id == user.id
            ).all()
        }

        current_step = "achievements_insert"
        _log_step(current_step)
        for ach in ACHIEVEMENTS:
            code = getattr(ach, "code", None) or (ach.get("code") if isinstance(ach, dict) else None)
            if code is None or code in seen_achievements:
                continue
            db.add(
                AchievementUnlock(
                    user_id=user.id,
                    code=code,
                    unlocked_at=datetime.now(UTC),
                )
            )
            seen_achievements.add(code)

        current_step = "character_check"
        _log_step(current_step)
        char = db.get(UserCharacter, user.id)
        if char is None:
            db.add(UserCharacter(user_id=user.id))

        current_step = "commit"
        _log_step(current_step)
        db.commit()

        # commit 후 실제 DB 에 들어간 row 개수를 다시 조회해 보고 (truth source).
        actual_unlocks = db.query(UserUnlock).filter(UserUnlock.user_id == user.id).count()
        actual_achievements = db.query(AchievementUnlock).filter(
            AchievementUnlock.user_id == user.id
        ).count()
        log.info(
            "[seed_super] OK user_id=%s db_unlocks=%s/%s db_achievements=%s/%s coins=%s xp=%s",
            user.id,
            actual_unlocks,
            len(SHOP_ITEMS),
            actual_achievements,
            len(ACHIEVEMENTS),
            user.coins,
            user.total_xp,
        )
    except Exception as exc:
        db.rollback()
        # Render 의 압축된 로그 검색에서도 한 줄에 보이도록 traceback 도 한 줄로.
        tb_one_line = " | ".join(traceback.format_exc().splitlines())
        log.error(
            "[seed_super] FAILED at step=%s err=%s | trace=%s",
            current_step,
            repr(exc),
            tb_one_line,
        )
    finally:
        db.close()
