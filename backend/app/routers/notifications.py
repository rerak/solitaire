"""
통합 알림 라우터 — 방명록, 도전과제 해금, 레벨업 등을 한 곳에서 조회.

엔드포인트
- GET  /api/notifications          최근 30개 알림
- GET  /api/notifications/unread   안 읽은 알림 개수
- POST /api/notifications/seen     모든 알림을 읽음 처리
"""
from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter
from sqlalchemy import func, select, update

from ..shared.deps import CurrentUser, DbSession
from ..shared.models import Notification
from ..shared.schemas import NotificationPublic

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def _to_public(n: Notification) -> NotificationPublic:
    return NotificationPublic(
        id=n.id,
        kind=n.kind,
        message=n.message,
        data=n.data,
        created_at=n.created_at,
        seen=n.seen_at is not None,
    )


@router.get("", response_model=list[NotificationPublic], summary="최근 알림 30개")
def list_notifications(user: CurrentUser, db: DbSession) -> list[NotificationPublic]:
    rows = db.execute(
        select(Notification)
        .where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
    ).scalars().all()
    return [_to_public(n) for n in rows]


@router.get("/unread", summary="안 읽은 알림 개수")
def unread_count(user: CurrentUser, db: DbSession) -> dict[str, int]:
    cnt = db.execute(
        select(func.count(Notification.id)).where(
            Notification.user_id == user.id,
            Notification.seen_at.is_(None),
        )
    ).scalar_one()
    return {"count": int(cnt or 0)}


@router.post("/seen", summary="모든 알림 읽음 처리")
def mark_all_seen(user: CurrentUser, db: DbSession) -> dict[str, int]:
    now = datetime.now(UTC)
    result = db.execute(
        update(Notification)
        .where(Notification.user_id == user.id, Notification.seen_at.is_(None))
        .values(seen_at=now)
    )
    db.commit()
    return {"marked": int(result.rowcount or 0)}


# ---------- 헬퍼 — 다른 라우터에서 알림 생성 ----------

def create_notification(
    db,
    user_id: int,
    kind: str,
    message: str,
    data: dict | None = None,
) -> Notification:
    """다른 모듈에서 호출 — 알림 한 건 추가. commit 은 호출자가 책임."""
    import json
    n = Notification(
        user_id=user_id,
        kind=kind,
        message=message,
        data=json.dumps(data or {}, ensure_ascii=False),
    )
    db.add(n)
    return n
