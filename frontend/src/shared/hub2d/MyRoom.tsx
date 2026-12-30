/**
 * MyRoom — 자기 방 또는 친구 방을 방문해서 보는 페이지.
 *
 * own 모드: 자기 룸 코드 표시 + 친구 코드 입력으로 방문 가능.
 * visiting 모드: 친구의 룸에 들어와 그 사람 캐릭터/방을 구경.
 *
 * 데코레이션은 v1 에선 고정 (소파, 식물, 책상, 카펫). 다음 단계에서
 * 사용자 커스터마이즈 가능하게 확장 예정.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { useCharacter } from '../character/CharacterContext';
import {
  fetchGuestbook,
  fetchRoom,
  fetchRoomLayout,
  postGuestbook,
  saveRoomLayout,
  type GuestbookEntry,
  type RoomPublic,
} from '../api/rooms';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/Button';
import { RoomSocket, type ChatMessage, type Visitor } from './roomSocket';
import { playBgm } from '../fx/sound';
import {
  HiOutlinePencilSquare,
  HiOutlineCheckCircle,
  HiOutlineMoon,
  HiOutlineSun,
  HiOutlineCamera,
  HiOutlineSwatch,
  HiOutlineTrash,
  HiOutlineChatBubbleOvalLeft,
  HiOutlineStar,
} from 'react-icons/hi2';
import { HiStar } from 'react-icons/hi2';
import { checkFriend, removeFriend, sendFriendRequest } from '../api/friends';
import {
  ALL_KINDS,
  DEFAULT_LAYOUT_ITEMS,
  FURNITURE_CATALOG,
  renderFurniture,
  type FurnitureItem,
  type FurnitureKind,
} from './furniture';

const ROOM_W = 1000;
const ROOM_H = 580;
const MOVE_SPEED = 220;

type Props = {
  /** 방문할 룸 코드. null = 내 방. */
  visitingRoomCode: number | null;
  onVisit: (roomCode: number) => void;
  onBackHome: () => void;
  onBackToHub: () => void;
};


export function MyRoom({ visitingRoomCode, onVisit, onBackHome, onBackToHub }: Props) {
  const { user, isGuest } = useAuth();
  const { appearance: myAppearance } = useCharacter();

  useEffect(() => {
    playBgm('myroom');
  }, []);

  // 친구 방을 방문할 땐 그 룸 정보를 fetch
  const visitQuery = useQuery({
    queryKey: ['room', visitingRoomCode],
    queryFn: () => fetchRoom(visitingRoomCode!),
    enabled: visitingRoomCode !== null,
  });

  const isOwn = visitingRoomCode === null;
  const room: RoomPublic | null = isOwn
    ? user
      ? {
          room_code: user.id,
          display_name: (user.email ?? '').split('@')[0] || '내 캐릭터',
          level: user.progression?.level ?? 1,
          ...myAppearance,
        }
      : null
    : (visitQuery.data ?? null);

  return (
    <div className="ds-page">
      <div className="ds-page__inner" style={{ maxWidth: 1200 }}>
        <PageHeader
          eyebrow={isOwn ? '내 방' : '친구 방 방문 중'}
          title={room ? `${room.display_name} 의 방` : '로딩 중…'}
          actions={
            <>
              {!isOwn && room && !isGuest && (
                <FavoriteButton roomCode={room.room_code} />
              )}
              {!isOwn && (
                <Button variant="secondary" onClick={onBackHome}>
                  내 방으로
                </Button>
              )}
              <Button variant="primary" onClick={onBackToHub}>
                게임 목록
              </Button>
            </>
          }
        />

        {!isOwn && visitQuery.isError && (
          <ErrorPanel onBack={onBackHome} />
        )}

        {room && <RoomCanvas room={room} onUseComputer={onBackToHub} />}
        {room && !isGuest && <GuestbookPanel roomCode={room.room_code} isOwn={isOwn} />}

        {isOwn && !isGuest && room && (
          <OwnRoomFooter myRoomCode={room.room_code} onVisit={onVisit} />
        )}

        {isOwn && isGuest && (
          <p className="ds-caption" style={{ marginTop: 16 }}>
            게스트는 친구 방을 방문할 수 없습니다. 회원가입 후 이용해주세요.
          </p>
        )}
      </div>
    </div>
  );
}

function ErrorPanel({ onBack }: { onBack: () => void }) {
  return (
    <div
      className="p-5 ds-myroom__error"
      style={{
        background: 'rgba(220, 38, 38, 0.1)',
        border: '1px solid rgba(220, 38, 38, 0.4)',
        borderRadius: 8,
        marginBottom: 16,
        marginTop: 16,
      }}
    >
      <div className="ds-eyebrow" style={{ color: '#fca5a5' }}>
        룸을 찾을 수 없습니다
      </div>
      <p className="ds-caption" style={{ marginTop: 6 }}>
        룸 코드가 잘못되었거나 해당 사용자가 존재하지 않습니다.
      </p>
      <div style={{ marginTop: 12 }}>
        <Button variant="secondary" onClick={onBack}>
          내 방으로
        </Button>
      </div>
    </div>
  );
}

function OwnRoomFooter({
  myRoomCode,
  onVisit,
}: {
  myRoomCode: number;
  onVisit: (roomCode: number) => void;
}) {
  const [codeInput, setCodeInput] = useState('');
  const [copied, setCopied] = useState(false);

  function copyCode() {
    void navigator.clipboard.writeText(String(myRoomCode));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function handleVisit(e: FormEvent) {
    e.preventDefault();
    const n = Number(codeInput.trim());
    if (!Number.isFinite(n) || n <= 0) return;
    onVisit(n);
  }

  return (
    <div className="ds-myroom__footer" style={{ marginTop: 16 }}>
      <div className="ds-myroom__share">
        <div className="ds-eyebrow">내 룸 코드</div>
        <div className="ds-myroom__code">
          <code>{myRoomCode}</code>
          <Button variant="secondary" onClick={copyCode}>
            {copied ? '복사됨!' : '복사'}
          </Button>
        </div>
        <p className="ds-caption" style={{ marginTop: 4, fontSize: 11 }}>
          친구에게 이 코드를 알려주세요 — 친구가 코드로 내 방을 방문할 수 있습니다.
        </p>
      </div>

      <form className="ds-myroom__visit" onSubmit={handleVisit}>
        <div className="ds-eyebrow">친구 방 방문</div>
        <div className="ds-myroom__visit-row">
          <input
            type="number"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="친구의 룸 코드"
            min={1}
            className="ds-myroom__input"
          />
          <Button type="submit" variant="primary" disabled={!codeInput.trim()}>
            방문하기
          </Button>
        </div>
      </form>
    </div>
  );
}

type Vec2 = { x: number; y: number };

/**
 * 방 캔버스 — 인테리어 + 모든 방문자 캐릭터.
 *
 * WebSocket 으로 같은 방 모든 참가자의 위치를 실시간 공유.
 * 내 입력은 즉시 로컬 렌더 + 서버 broadcast.
 */
function RoomCanvas({
  room,
  onUseComputer,
}: {
  room: RoomPublic;
  onUseComputer?: () => void;
}) {
  const { appearance: myAppearance } = useCharacter();
  const { user } = useAuth();

  // 모든 방문자 (자기 포함). user_id 키, 다른 사람들은 서버 message 로 갱신, 자기는 로컬.
  const [visitors, setVisitors] = useState<Record<number, Visitor>>({});
  const visitorsRef = useRef(visitors);
  visitorsRef.current = visitors;

  // 자기 위치는 별도 ref + state — 매 프레임 로컬 업데이트.
  const myPosRef = useRef<Vec2>({ x: 200, y: 380 });
  const [myPos, setMyPos] = useState<Vec2>(myPosRef.current);
  const [myFacing, setMyFacing] = useState<'down' | 'up' | 'left' | 'right'>('down');
  const myFacingRef = useRef(myFacing);
  myFacingRef.current = myFacing;
  const keysRef = useRef({ up: false, down: false, left: false, right: false });

  const sockRef = useRef<RoomSocket | null>(null);
  const lastSentAtRef = useRef(0);
  const SEND_INTERVAL = 100; // ms — ~10Hz

  // 채팅 메시지 (최근 50개) + 캐릭터 머리 위 말풍선 (user_id → 최근 메시지 + 만료 시각)
  const [chatLog, setChatLog] = useState<ChatMessage[]>([]);
  const [bubbles, setBubbles] = useState<Record<number, { text: string; expires: number }>>({});

  // 디스코 모드 — 본인 방에서만 토글 가능, 모든 방문자 같이 봄 (로컬만 — 추후 broadcast 가능)
  const [disco, setDisco] = useState(false);

  // SVG ref — 가구 드래그 시 좌표 변환과 스크린샷에 모두 사용 (선언 순서 주의: 아래의
  // svg 요소들이 모두 이 ref 를 사용함).
  const svgRef = useRef<SVGSVGElement>(null);

  // === 가구 배치 ===
  const isOwnerRoom = user?.id === room.room_code;
  const [layoutItems, setLayoutItems] = useState<FurnitureItem[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const draggingRef = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  // 룸 진입 / 변경 시 layout 로드
  useEffect(() => {
    let cancelled = false;
    fetchRoomLayout(room.room_code)
      .then((data) => {
        if (cancelled) return;
        // 빈 배치면 기본 가구 배치 사용 (본인 방인 경우만)
        if (data.items.length === 0 && isOwnerRoom) {
          setLayoutItems(DEFAULT_LAYOUT_ITEMS);
        } else {
          setLayoutItems(
            data.items.map((it) => ({
              id: it.id,
              kind: it.kind as FurnitureKind,
              x: it.x,
              y: it.y,
              color: it.color ?? undefined,
            })),
          );
        }
      })
      .catch(() => {
        if (!cancelled && isOwnerRoom) setLayoutItems(DEFAULT_LAYOUT_ITEMS);
      });
    return () => {
      cancelled = true;
    };
  }, [room.room_code, isOwnerRoom]);

  // 저장 — debounced (500ms)
  function scheduleSave(items: FurnitureItem[]) {
    if (!isOwnerRoom) return;
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveRoomLayout(items.map((it) => ({ ...it, color: it.color ?? null }))).catch(() => {});
    }, 500);
  }

  function updateLayout(updater: (cur: FurnitureItem[]) => FurnitureItem[]) {
    setLayoutItems((cur) => {
      const next = updater(cur);
      scheduleSave(next);
      return next;
    });
  }

  function addFurniture(kind: FurnitureKind) {
    const id = `f-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const spec = FURNITURE_CATALOG[kind];
    updateLayout((cur) => [
      ...cur,
      { id, kind, x: ROOM_W / 2, y: 380, color: spec.defaultColor },
    ]);
    setSelectedItemId(id);
  }

  function deleteSelected() {
    if (!selectedItemId) return;
    updateLayout((cur) => cur.filter((it) => it.id !== selectedItemId));
    setSelectedItemId(null);
  }

  function cycleColor() {
    if (!selectedItemId) return;
    updateLayout((cur) =>
      cur.map((it) => {
        if (it.id !== selectedItemId) return it;
        const spec = FURNITURE_CATALOG[it.kind];
        const idx = spec.colorOptions.indexOf(it.color ?? spec.defaultColor);
        const next = spec.colorOptions[(idx + 1) % spec.colorOptions.length];
        return { ...it, color: next };
      }),
    );
  }

  // 드래그 — SVG 좌표계로 변환
  function svgPoint(e: React.MouseEvent | MouseEvent, svg: SVGSVGElement): { x: number; y: number } {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const loc = pt.matrixTransform(ctm.inverse());
    return { x: loc.x, y: loc.y };
  }

  function onFurniturePointerDown(e: React.PointerEvent, item: FurnitureItem) {
    if (!editMode || !isOwnerRoom) {
      // 편집 모드 아닐 때: 가구 액션 (컴퓨터 클릭 = 허브로)
      if (item.kind === 'computer-desk') {
        onUseComputer?.();
      } else if (item.kind === 'couch' || item.kind === 'chair' || item.kind === 'bed') {
        teleport(item.x, item.y + 20, 'down');
      }
      return;
    }
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    // pointer capture 로 손가락이 가구 밖으로 나가도 드래그 유지.
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const pt = svgPoint(e, svg);
    setSelectedItemId(item.id);
    draggingRef.current = {
      id: item.id,
      offsetX: pt.x - item.x,
      offsetY: pt.y - item.y,
    };
  }

  // pointer 이동 / 떼기 — window 레벨로 잡아서 빠른 드래그도 따라가도록.
  // PointerEvents 는 mouse + touch + pen 통합.
  useEffect(() => {
    if (!editMode) return;
    function onMove(e: PointerEvent) {
      const drag = draggingRef.current;
      if (!drag || !svgRef.current) return;
      // 터치 드래그 중 페이지 스크롤 방지
      if (e.cancelable) e.preventDefault();
      const pt = svgPoint(e, svgRef.current);
      updateLayout((cur) =>
        cur.map((it) =>
          it.id === drag.id
            ? {
                ...it,
                x: Math.max(60, Math.min(ROOM_W - 60, pt.x - drag.offsetX)),
                y: Math.max(160, Math.min(ROOM_H - 60, pt.y - drag.offsetY)),
              }
            : it,
        ),
      );
    }
    function onUp() {
      draggingRef.current = null;
    }
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editMode]);

  // 가구 클릭 → 캐릭터 워프 (이동 모드 — 기존 로직 유지하기 위해 wrapper)
  const teleport = (x: number, y: number, facing: 'down' | 'up' | 'left' | 'right') => {
    myPosRef.current.x = x;
    myPosRef.current.y = y;
    setMyPos({ x, y });
    setMyFacing(facing);
    if (sockRef.current) sockRef.current.sendMove(x, y, facing);
  };

  // WebSocket 연결 — 방이 바뀔 때마다 새로 연결
  useEffect(() => {
    if (!user || user.id < 0) return; // 게스트는 멀티 참가 불가
    const sock = new RoomSocket(room.room_code, user.id, myAppearance, {
      onPresence: (list) => {
        const next: Record<number, Visitor> = {};
        for (const v of list) next[v.user_id] = v;
        setVisitors(next);
      },
      onJoined: (v) => {
        setVisitors((cur) => ({ ...cur, [v.user_id]: v }));
      },
      onLeft: (uid) => {
        setVisitors((cur) => {
          const { [uid]: _gone, ...rest } = cur;
          void _gone;
          return rest;
        });
      },
      onMove: (uid, x, y, facing) => {
        setVisitors((cur) => {
          const v = cur[uid];
          if (!v) return cur;
          return { ...cur, [uid]: { ...v, x, y, facing } };
        });
      },
      onChat: (m) => {
        setChatLog((cur) => [...cur, m].slice(-50));
        // 말풍선 5초간 유지
        setBubbles((cur) => ({
          ...cur,
          [m.user_id]: { text: m.message, expires: Date.now() + 5000 },
        }));
      },
    });
    sock.connect();
    sockRef.current = sock;
    return () => {
      sock.close();
      sockRef.current = null;
    };
  }, [room.room_code, user, myAppearance]);

  // 키보드 입력
  useEffect(() => {
    function down(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.up = true;
      else if (k === 's' || k === 'arrowdown') keysRef.current.down = true;
      else if (k === 'a' || k === 'arrowleft') keysRef.current.left = true;
      else if (k === 'd' || k === 'arrowright') keysRef.current.right = true;
    }
    function up(e: KeyboardEvent) {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.up = false;
      else if (k === 's' || k === 'arrowdown') keysRef.current.down = false;
      else if (k === 'a' || k === 'arrowleft') keysRef.current.left = false;
      else if (k === 'd' || k === 'arrowright') keysRef.current.right = false;
    }
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  // 이동 루프 + 위치 broadcast
  useEffect(() => {
    let raf = 0;
    let lastT = performance.now();
    function tick(t: number) {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;
      let dx = 0;
      let dy = 0;
      if (keysRef.current.up) dy -= 1;
      if (keysRef.current.down) dy += 1;
      if (keysRef.current.left) dx -= 1;
      if (keysRef.current.right) dx += 1;
      let moved = false;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        myPosRef.current.x += (dx / len) * MOVE_SPEED * dt;
        myPosRef.current.y += (dy / len) * MOVE_SPEED * dt;
        myPosRef.current.x = Math.max(60, Math.min(ROOM_W - 60, myPosRef.current.x));
        myPosRef.current.y = Math.max(160, Math.min(ROOM_H - 60, myPosRef.current.y));
        setMyPos({ ...myPosRef.current });
        let newFacing: 'down' | 'up' | 'left' | 'right';
        if (Math.abs(dx) > Math.abs(dy)) {
          newFacing = dx > 0 ? 'right' : 'left';
        } else {
          newFacing = dy > 0 ? 'down' : 'up';
        }
        if (newFacing !== myFacingRef.current) setMyFacing(newFacing);
        moved = true;
      }
      // 위치 broadcast — 움직임 있을 때만, throttled
      if (moved && t - lastSentAtRef.current >= SEND_INTERVAL && sockRef.current) {
        lastSentAtRef.current = t;
        sockRef.current.sendMove(myPosRef.current.x, myPosRef.current.y, myFacingRef.current);
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 말풍선 만료 — 1초마다 청소
  useEffect(() => {
    const id = window.setInterval(() => {
      setBubbles((cur) => {
        const now = Date.now();
        let changed = false;
        const next: typeof cur = {};
        for (const [k, v] of Object.entries(cur)) {
          if (v.expires > now) next[Number(k)] = v;
          else changed = true;
        }
        return changed ? next : cur;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // 다른 방문자들 (자기 제외)
  const others = useMemo(() => {
    if (!user) return Object.values(visitors);
    return Object.values(visitors).filter((v) => v.user_id !== user.id);
  }, [visitors, user]);

  const isOwner = user?.id === room.room_code;

  async function takeScreenshot() {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const svg64 = btoa(unescape(encodeURIComponent(xml)));
    const url = `data:image/svg+xml;base64,${svg64}`;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = ROOM_W;
      canvas.height = ROOM_H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#1f1633';
      ctx.fillRect(0, 0, ROOM_W, ROOM_H);
      ctx.drawImage(img, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `myroom-${room.display_name}-${Date.now()}.png`;
      a.click();
    };
    img.src = url;
  }

  return (
    <div className={`ds-myroom__canvas${disco ? ' ds-myroom__canvas--disco' : ''}`}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${ROOM_W} ${ROOM_H}`}
        className={`ds-myroom__svg${editMode ? ' ds-myroom__svg--edit' : ''}`}
        onClick={() => editMode && setSelectedItemId(null)}
      >
        <defs>
          <pattern id="tv-static" patternUnits="userSpaceOnUse" width="2" height="2">
            <rect width="1" height="1" fill="rgba(255,255,255,0.18)" />
          </pattern>
        </defs>
        <Background />
        {/* 데이터 기반 가구 렌더링 */}
        {layoutItems.map((item) => {
          const spec = FURNITURE_CATALOG[item.kind];
          const w = spec.width;
          const h = spec.height;
          const isSelected = selectedItemId === item.id && editMode;
          return (
            <g
              key={item.id}
              style={{
                cursor: editMode ? (isSelected ? 'grabbing' : 'grab') : 'pointer',
                /* 편집 모드에서 터치 시 페이지 스크롤 안 되게 */
                touchAction: editMode ? 'none' : 'manipulation',
              }}
              onPointerDown={(e) => onFurniturePointerDown(e, item)}
            >
              {renderFurniture(item)}
              {isSelected && (
                <rect
                  x={item.x - w / 2}
                  y={item.y - h / 2}
                  width={w}
                  height={h}
                  fill="none"
                  stroke="#fde047"
                  strokeWidth={3}
                  strokeDasharray="6 4"
                  rx={4}
                  style={{ pointerEvents: 'none' }}
                />
              )}
            </g>
          );
        })}
        {/* 다른 방문자들 (서버에서 받은 위치로 렌더) */}
        {others.map((v) => (
          <RoomCharacter
            key={v.user_id}
            appearance={v.appearance}
            x={v.x}
            y={v.y}
            facing={v.facing}
            label={`${v.name} (Lv ${v.level})`}
            bubble={bubbles[v.user_id]?.text}
          />
        ))}
        {/* 내 캐릭터 — 로컬 위치 즉시 반영 */}
        <RoomCharacter
          appearance={myAppearance}
          x={myPos.x}
          y={myPos.y}
          facing={myFacing}
          label={user?.id === room.room_code ? `${room.display_name} (나)` : '나'}
          bubble={user ? bubbles[user.id]?.text : undefined}
        />
      </svg>
      <ChatPanel
        log={chatLog}
        onSend={(msg) => sockRef.current?.sendChat(msg)}
        connected={!!sockRef.current}
      />
      <div className="ds-myroom__actions">
        {isOwner && (
          <>
            <button
              type="button"
              className="ds-myroom__action-btn"
              onClick={() => {
                setEditMode((v) => !v);
                setSelectedItemId(null);
              }}
              style={editMode ? { borderColor: '#fde047', color: '#fde047' } : undefined}
            >
              {editMode ? (
                <><HiOutlineCheckCircle size={14} /> 편집 끝내기</>
              ) : (
                <><HiOutlinePencilSquare size={14} /> 가구 편집</>
              )}
            </button>
            <button
              type="button"
              className="ds-myroom__action-btn"
              onClick={() => setDisco((v) => !v)}
            >
              {disco ? (
                <><HiOutlineSun size={14} /> 디스코 끄기</>
              ) : (
                <><HiOutlineMoon size={14} /> 디스코 켜기</>
              )}
            </button>
          </>
        )}
        <button
          type="button"
          className="ds-myroom__action-btn"
          onClick={takeScreenshot}
        >
          <HiOutlineCamera size={14} /> 스크린샷
        </button>
      </div>

      {/* 편집 모드: 선택한 가구 액션 (색 변경 / 삭제) */}
      {editMode && selectedItemId && (
        <div className="ds-myroom__edit-actions">
          <button type="button" className="ds-myroom__action-btn" onClick={cycleColor}>
            <HiOutlineSwatch size={14} /> 색 변경
          </button>
          <button
            type="button"
            className="ds-myroom__action-btn"
            onClick={deleteSelected}
            style={{ borderColor: '#dc2626', color: '#fca5a5' }}
          >
            <HiOutlineTrash size={14} /> 삭제
          </button>
        </div>
      )}

      {/* 편집 모드: 가구 카탈로그 (드래그 대신 클릭으로 추가) */}
      {editMode && (
        <div className="ds-myroom__catalog">
          <div className="ds-eyebrow ds-text-xs" style={{ marginBottom: 6, color: '#fde047' }}>
            가구 추가 (클릭)
          </div>
          <div className="ds-myroom__catalog-list">
            {ALL_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => addFurniture(k)}
                className="ds-myroom__catalog-item"
                title={FURNITURE_CATALOG[k].label}
              >
                {FURNITURE_CATALOG[k].label}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="ds-hub2d__hint">
        <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동</span>
        <span>이 방 안의 사람: {Object.keys(visitors).length}명</span>
        <span>소파/컴퓨터 클릭 · 채팅</span>
      </div>
    </div>
  );
}

function ChatPanel({
  log,
  onSend,
  connected,
}: {
  log: ChatMessage[];
  onSend: (msg: string) => void;
  connected: boolean;
}) {
  const [input, setInput] = useState('');
  const [open, setOpen] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  // 새 메시지 도착 시 자동 스크롤
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [log.length]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim() || !connected) return;
    onSend(input);
    setInput('');
  }
  return (
    <div className={`ds-roomchat${open ? '' : ' ds-roomchat--closed'}`}>
      <button
        type="button"
        className="ds-roomchat__toggle"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? '채팅 접기' : '채팅 펴기'}
      >
        <HiOutlineChatBubbleOvalLeft size={14} style={{ verticalAlign: 'middle' }} /> {open ? '–' : '+'}
      </button>
      {open && (
        <>
          <div ref={listRef} className="ds-roomchat__list">
            {log.length === 0 ? (
              <p className="ds-roomchat__empty">방 안에서 대화를 시작하세요.</p>
            ) : (
              log.map((m, i) => (
                <div key={i} className="ds-roomchat__line">
                  <span className="ds-roomchat__name">{m.name}</span>
                  <span className="ds-roomchat__msg">{m.message}</span>
                </div>
              ))
            )}
          </div>
          <form onSubmit={submit} className="ds-roomchat__form">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={connected ? '메시지...' : '연결 중...'}
              maxLength={200}
              disabled={!connected}
              className="ds-roomchat__input"
            />
          </form>
        </>
      )}
    </div>
  );
}

function Background() {
  return (
    <g>
      {/* 바닥 */}
      <rect x="0" y="140" width={ROOM_W} height={ROOM_H - 140} fill="#7c5e3a" />
      {/* 바닥 격자 — 나뭇결 느낌 */}
      {Array.from({ length: 14 }).map((_, i) => (
        <line
          key={i}
          x1="0"
          y1={140 + i * ((ROOM_H - 140) / 14)}
          x2={ROOM_W}
          y2={140 + i * ((ROOM_H - 140) / 14)}
          stroke="#8b6f4a"
          strokeWidth="1.5"
          opacity="0.55"
        />
      ))}
      {/* 벽 */}
      <rect x="0" y="0" width={ROOM_W} height="140" fill="#1f1633" />
      {/* 우주 창문 — 별이 보이는 큰 창문 */}
      <rect x="120" y="20" width="280" height="100" rx="6" fill="#0a0a1a" stroke="#a855f7" strokeWidth="2" />
      <circle cx="160" cy="50" r="2" fill="#fff" opacity="0.8" />
      <circle cx="220" cy="40" r="1.5" fill="#fff" opacity="0.6" />
      <circle cx="290" cy="70" r="2.5" fill="#fff" opacity="0.9" />
      <circle cx="360" cy="50" r="1" fill="#fff" opacity="0.7" />
      <circle cx="200" cy="90" r="1.5" fill="#fff" opacity="0.6" />
      <circle cx="320" cy="100" r="2" fill="#fff" opacity="0.5" />
      {/* 행성 */}
      <circle cx="350" cy="65" r="14" fill="#a855f7" />
      <ellipse cx="350" cy="65" rx="20" ry="3" fill="none" stroke="#fde047" strokeWidth="1.5" opacity="0.7" />
      {/* 액자 */}
      <rect x="600" y="30" width="80" height="60" fill="#3b2410" stroke="#7c5e3a" strokeWidth="3" />
      <rect x="608" y="38" width="64" height="44" fill="#22d3ee" opacity="0.5" />
      <text x="640" y="68" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">★</text>
      {/* 시계 */}
      <circle cx="780" cy="70" r="32" fill="#fef3c7" stroke="#7c2d12" strokeWidth="3" />
      <line x1="780" y1="70" x2="780" y2="48" stroke="#0c0a1a" strokeWidth="3" strokeLinecap="round" />
      <line x1="780" y1="70" x2="797" y2="70" stroke="#0c0a1a" strokeWidth="2" strokeLinecap="round" />
      <circle cx="780" cy="70" r="3" fill="#0c0a1a" />
    </g>
  );
}

// 옛 정적 Furniture() 는 제거 — 이제 데이터 기반으로 렌더 (renderFurniture)

function RoomCharacter({
  appearance,
  x,
  y,
  facing,
  label,
  bubble,
}: {
  appearance: {
    skin_color: string;
    hair_color: string;
    top_color: string;
    bottom_color: string;
    hair_style: string;
    accessory: string;
  };
  x: number;
  y: number;
  facing: 'down' | 'up' | 'left' | 'right';
  label: string;
  bubble?: string;
}) {
  const eyeOffsetX = facing === 'left' ? -3 : facing === 'right' ? 3 : 0;
  const eyeOffsetY = facing === 'up' ? -3 : 0;
  const showEyes = facing !== 'up';

  // 말풍선 너비 — 글자 수 기준 대략
  const bubbleWidth = bubble ? Math.max(70, Math.min(220, bubble.length * 8 + 20)) : 0;

  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      {/* 채팅 말풍선 — 5초 표시 */}
      {bubble && (
        <g transform="translate(0, -78)">
          <rect
            x={-bubbleWidth / 2}
            y={-12}
            width={bubbleWidth}
            height={24}
            rx={12}
            fill="rgba(253, 224, 71, 0.95)"
            stroke="#92400e"
            strokeWidth="1.5"
          />
          <polygon points={`-6,12 0,20 6,12`} fill="rgba(253, 224, 71, 0.95)" stroke="#92400e" strokeWidth="1.5" />
          <text y="4" textAnchor="middle" fill="#3b2410" fontSize="12" fontWeight="600">
            {bubble.length > 30 ? `${bubble.slice(0, 30)}…` : bubble}
          </text>
        </g>
      )}
      {/* 이름표 */}
      <rect x="-50" y="-44" width="100" height="18" rx="9" fill="rgba(10, 5, 20, 0.85)" stroke="#a855f7" strokeWidth="1" />
      <text y="-31" textAnchor="middle" fill="#e9d5ff" fontSize="11" fontWeight="700">
        {label}
      </text>

      <ellipse cx="0" cy="18" rx="16" ry="5" fill="rgba(0, 0, 0, 0.45)" />
      <rect x="-15" y="-2" width="30" height="20" rx="4" fill={appearance.top_color} stroke="rgba(0,0,0,0.4)" strokeWidth="1" />
      <circle r="14" fill={appearance.skin_color} stroke="rgba(0,0,0,0.45)" strokeWidth="1" />
      {appearance.hair_style === 'short' && (
        <path d="M -14 -4 L -14 -8 Q 0 -16 14 -8 L 14 -4 Z" fill={appearance.hair_color} />
      )}
      {appearance.hair_style === 'long' && (
        <>
          <path d="M -14 -4 L -14 -8 Q 0 -16 14 -8 L 14 -4 Z" fill={appearance.hair_color} />
          <path d="M -14 -2 L -17 8 L -10 10 L -10 -2 Z M 14 -2 L 17 8 L 10 10 L 10 -2 Z" fill={appearance.hair_color} />
        </>
      )}
      {appearance.hair_style === 'cap' && (
        <path d="M -15 -2 L -15 -8 Q 0 -18 15 -8 L 15 -2 Z" fill={appearance.hair_color} stroke="rgba(0,0,0,0.3)" strokeWidth="1" />
      )}
      {appearance.accessory === 'wizard' && (
        <polygon points="-7,-7 0,-22 7,-7" fill="#a855f7" stroke="#5b21b6" strokeWidth="1" />
      )}
      {appearance.accessory === 'crown' && (
        <g>
          <polygon points="-12,-6 -8,-12 -4,-7 0,-14 4,-7 8,-12 12,-6" fill="#fbbf24" stroke="#92400e" strokeWidth="1" />
          <rect x="-12" y="-6" width="24" height="4" fill="#fbbf24" stroke="#92400e" strokeWidth="1" />
        </g>
      )}
      {showEyes && appearance.accessory !== 'sunglasses' && (
        <>
          <circle cx={-4 + eyeOffsetX} cy={1 + eyeOffsetY} r="2" fill="#0c0a1a" />
          <circle cx={4 + eyeOffsetX} cy={1 + eyeOffsetY} r="2" fill="#0c0a1a" />
        </>
      )}
      {showEyes && appearance.accessory === 'sunglasses' && (
        <>
          <rect x="-8" y="-1" width="6" height="4" rx="1" fill="#0c0a1a" />
          <rect x="2" y="-1" width="6" height="4" rx="1" fill="#0c0a1a" />
          <rect x="-2" y="0.5" width="4" height="1" fill="#0c0a1a" />
        </>
      )}
    </g>
  );
}

/**
 * 방명록 패널 — 최근 30개 메시지 + 작성 폼.
 * 본인 방에서도 자기한테 메모처럼 남길 수 있음.
 */
function GuestbookPanel({ roomCode, isOwn }: { roomCode: number; isOwn: boolean }) {
  const qc = useQueryClient();
  const { data: entries = [] } = useQuery({
    queryKey: ['guestbook', roomCode],
    queryFn: () => fetchGuestbook(roomCode),
    staleTime: 30_000,
  });
  const [message, setMessage] = useState('');
  const mutate = useMutation({
    mutationFn: (msg: string) => postGuestbook(roomCode, msg),
    onSuccess: () => {
      setMessage('');
      qc.invalidateQueries({ queryKey: ['guestbook', roomCode] });
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || mutate.isPending) return;
    mutate.mutate(trimmed);
  }

  return (
    <div className="ds-guestbook" style={{ marginTop: 16 }}>
      <div className="ds-eyebrow" style={{ marginBottom: 10 }}>
        {isOwn ? '내 방 방명록' : '방명록 남기기'}
      </div>
      <form onSubmit={submit} className="ds-guestbook__form">
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={isOwn ? '내 방에 메모 남기기...' : '메시지를 남겨보세요...'}
          maxLength={280}
          className="ds-guestbook__input"
          disabled={mutate.isPending}
        />
        <Button
          type="submit"
          variant="primary"
          disabled={!message.trim() || mutate.isPending}
        >
          {mutate.isPending ? '...' : '남기기'}
        </Button>
      </form>
      <div className="ds-guestbook__list">
        {entries.length === 0 && (
          <p className="ds-caption" style={{ opacity: 0.6 }}>
            아직 남겨진 방명록이 없습니다.
          </p>
        )}
        {entries.map((e) => (
          <GuestbookItem key={e.id} entry={e} />
        ))}
      </div>
    </div>
  );
}

function GuestbookItem({ entry }: { entry: GuestbookEntry }) {
  const date = new Date(entry.created_at);
  const ago = relativeTime(date);
  return (
    <div className="ds-guestbook__item">
      <div className="ds-guestbook__item-head">
        <span className="ds-guestbook__name">{entry.visitor_name}</span>
        <span className="ds-guestbook__time">{ago}</span>
      </div>
      <div className="ds-guestbook__msg">{entry.message}</div>
    </div>
  );
}

function relativeTime(d: Date): string {
  const diff = Date.now() - d.getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return '방금 전';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전`;
  return d.toLocaleDateString('ko-KR');
}

function FavoriteButton({ roomCode }: { roomCode: number }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['friend-check', roomCode],
    queryFn: () => checkFriend(roomCode),
    staleTime: 30_000,
  });
  const isFriend = data?.is_friend ?? false;
  const relationship = data?.relationship ?? 'none';
  const outgoingPending = relationship === 'outgoing_pending';
  const incomingPending = relationship === 'incoming_pending';

  const sendReq = useMutation({
    mutationFn: () => sendFriendRequest(roomCode),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['friend-check', roomCode] });
      qc.invalidateQueries({ queryKey: ['friends'] });
      qc.invalidateQueries({ queryKey: ['friend-requests-outgoing'] });
    },
  });
  const remove = useMutation({
    mutationFn: () => removeFriend(roomCode),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['friend-check', roomCode] });
      qc.invalidateQueries({ queryKey: ['friends'] });
    },
  });
  const pending = sendReq.isPending || remove.isPending;

  let label = '친구 요청';
  let icon = <HiOutlineStar size={16} />;
  let onClick: () => void = () => sendReq.mutate();
  let title = '친구 요청을 보냅니다';
  if (isFriend) {
    label = '친구 됨';
    icon = <HiStar size={16} color="#fde047" />;
    onClick = () => remove.mutate();
    title = '친구 해제';
  } else if (outgoingPending) {
    label = '요청 대기 중';
    icon = <HiOutlineStar size={16} />;
    onClick = () => {};
    title = '상대의 응답을 기다리는 중';
  } else if (incomingPending) {
    label = '요청 받음 — 친구 페이지에서 수락';
    icon = <HiOutlineStar size={16} />;
    onClick = () => {};
    title = '받은 요청은 친구 페이지에서 수락하세요';
  }

  return (
    <Button
      variant="secondary"
      onClick={onClick}
      disabled={pending || outgoingPending || incomingPending}
      title={title}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
        {icon}
        {label}
      </span>
    </Button>
  );
}
