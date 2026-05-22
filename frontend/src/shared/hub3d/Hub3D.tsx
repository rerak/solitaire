/**
 * 3D 메인 허브 — 보셀 캐릭터가 우주정거장 바닥을 걸어다니며 행동할 수 있는 공간.
 *
 * 통제계:
 *   WASD / 화살표 : 이동 (월드 좌표 — 카메라가 항상 뒤에서 봄)
 *   Shift         : 달리기 (이동 중에만)
 *   마우스 드래그 : 카메라 yaw (캐릭터 주위 공전)
 *   1 / 2 / 3 / 4 : 이모트 (손 흔들기 / 인사 / 앉기 / 깜짝)
 *   E             : 가까운 포털 진입 (해당 게임 시작)
 *
 * Phase 2:
 *   - 5개 게임 포털을 바닥에 배치 — 근접 시 안내 + E 키로 진입
 *   - 4종 이모트 (동물의 숲 느낌)
 *   - Shift 달리기
 *
 * Phase 3 (추후):
 *   - 캐릭터 커스터마이즈 UI
 *   - 벤치/NPC 같은 상호작용 오브젝트
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, Stars } from '@react-three/drei';
import { Vector3, type Group } from 'three';
import type { CharacterAppearance } from '../api/character';
import { useCharacter } from '../character/CharacterContext';
import { VoxelCharacter, type CharacterAction } from './VoxelCharacter';
import { Bench, FloatingCrystal, Lamp, VoxelCat } from './Decorations';
import { playSfx } from '../fx/sound';

const WALK_SPEED = 3.5;
const RUN_SPEED = 6.5;
const CAMERA_DIST = 6;
const CAMERA_HEIGHT = 4;
const FLOOR_RADIUS = 22;
const PORTAL_INTERACT_DIST = 2.4;

// 이모트가 지속되는 시간 — VoxelCharacter 의 ACTION_DURATION_MS 와 동일 의도.
const EMOTE_DURATION_MS: Partial<Record<CharacterAction, number>> = {
  wave: 1500,
  bow: 1500,
  surprise: 1500,
};

export type Hub3DProps = {
  onPlaySolitaire: () => void;
  onPlayTetris: () => void;
  onPlayYutnori: () => void;
  onPlayBreakout: () => void;
  onPlayFreeCell: () => void;
  /** 게스트는 윷놀이 포털이 비활성화. */
  yutnoriDisabled?: boolean;
};

type PortalSpec = {
  id: 'solitaire' | 'freecell' | 'tetris' | 'breakout' | 'yutnori';
  label: string;
  color: string;
  // 8각형 바닥 위 배치 (반경 14 의 원에 위치)
  x: number;
  z: number;
  onEnter: () => void;
  disabled?: boolean;
};

export function Hub3D(props: Hub3DProps) {
  const { appearance } = useCharacter();

  // 포털 5개 — 둥글게 배치 (각도 72도 간격)
  const portals = useMemo<PortalSpec[]>(() => {
    const R = 14;
    const angle = (i: number) => (i * 72 - 90) * (Math.PI / 180);
    return [
      {
        id: 'solitaire',
        label: '솔리테어',
        color: '#22d3ee',
        x: Math.cos(angle(0)) * R,
        z: Math.sin(angle(0)) * R,
        onEnter: props.onPlaySolitaire,
      },
      {
        id: 'freecell',
        label: 'FreeCell',
        color: '#a855f7',
        x: Math.cos(angle(1)) * R,
        z: Math.sin(angle(1)) * R,
        onEnter: props.onPlayFreeCell,
      },
      {
        id: 'tetris',
        label: '테트리스',
        color: '#fde047',
        x: Math.cos(angle(2)) * R,
        z: Math.sin(angle(2)) * R,
        onEnter: props.onPlayTetris,
      },
      {
        id: 'breakout',
        label: '벽돌깨기',
        color: '#f97316',
        x: Math.cos(angle(3)) * R,
        z: Math.sin(angle(3)) * R,
        onEnter: props.onPlayBreakout,
      },
      {
        id: 'yutnori',
        label: '윷놀이',
        color: '#22c55e',
        x: Math.cos(angle(4)) * R,
        z: Math.sin(angle(4)) * R,
        onEnter: props.onPlayYutnori,
        disabled: props.yutnoriDisabled,
      },
    ];
  }, [
    props.onPlaySolitaire,
    props.onPlayFreeCell,
    props.onPlayTetris,
    props.onPlayBreakout,
    props.onPlayYutnori,
    props.yutnoriDisabled,
  ]);

  // 현재 근접 포털 — Player 가 매 프레임 업데이트, 오버레이 표시용.
  const [nearbyPortalId, setNearbyPortalId] = useState<PortalSpec['id'] | null>(null);
  const nearbyPortal = portals.find((p) => p.id === nearbyPortalId) ?? null;

  return (
    <div className="ds-hub3d">
      <Canvas
        shadows
        camera={{ position: [0, CAMERA_HEIGHT, CAMERA_DIST], fov: 50 }}
        gl={{ antialias: true }}
      >
        <Suspense fallback={null}>
          <Scene
            appearance={appearance}
            portals={portals}
            onNearbyPortalChange={setNearbyPortalId}
          />
        </Suspense>
      </Canvas>

      {/* 오버레이: 이모트/이동 키캡 + 근접 포털 안내 */}
      <div className="ds-hub3d__hint">
        <span className="ds-hub3d__kbgroup">
          <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동
        </span>
        <span className="ds-hub3d__kbgroup">
          <kbd>Shift</kbd> 달리기
        </span>
        <span className="ds-hub3d__kbgroup">
          <kbd>1</kbd>👋 <kbd>2</kbd>🙇 <kbd>3</kbd>🪑 <kbd>4</kbd>✨
        </span>
      </div>

      {/* 터치 디바이스 — 가상 조이스틱 + 이모트 패드. 데스크탑에서도 보이지만 입력이
          잠긴 상태에선 비활성화. CSS 가 max-width 로 작은 화면에서만 보이게 한다. */}
      <VirtualJoystick />
      <EmotePad
        onEmote={(k) => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
        }}
        onEnter={() => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e' }));
        }}
      />

      {nearbyPortal && (
        <div
          className={`ds-hub3d__portal-prompt${nearbyPortal.disabled ? ' ds-hub3d__portal-prompt--disabled' : ''}`}
          style={{ borderColor: nearbyPortal.color }}
        >
          {nearbyPortal.disabled ? (
            <>
              <span className="ds-hub3d__portal-name" style={{ color: nearbyPortal.color }}>
                {nearbyPortal.label}
              </span>
              <span className="ds-hub3d__portal-action">게스트는 멀티 게임을 즐길 수 없습니다</span>
            </>
          ) : (
            <>
              <span className="ds-hub3d__portal-name" style={{ color: nearbyPortal.color }}>
                {nearbyPortal.label}
              </span>
              <span className="ds-hub3d__portal-action">
                <kbd>E</kbd> 들어가기
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 가상 조이스틱 — 좌하단. 손가락 위치에 따라 inputState 의 4방향 boolean 을 갱신.
 * 30% 보다 멀리 밀면 run.
 */
function VirtualJoystick() {
  const knobRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const centerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const el = baseRef.current;
    if (!el) return;
    function reset() {
      inputState.forward = false;
      inputState.back = false;
      inputState.left = false;
      inputState.right = false;
      inputState.run = false;
      if (knobRef.current) {
        knobRef.current.style.transform = `translate(-50%, -50%)`;
      }
    }
    function updateFromPoint(clientX: number, clientY: number) {
      const dx = clientX - centerRef.current.x;
      const dy = clientY - centerRef.current.y;
      const len = Math.hypot(dx, dy);
      const RADIUS = 48;
      const clamped = Math.min(len, RADIUS);
      const nx = len > 0 ? (dx / len) * clamped : 0;
      const ny = len > 0 ? (dy / len) * clamped : 0;
      if (knobRef.current) {
        knobRef.current.style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`;
      }
      const dead = 12; // 데드존
      inputState.forward = ny < -dead;
      inputState.back = ny > dead;
      inputState.left = nx < -dead;
      inputState.right = nx > dead;
      inputState.run = len > RADIUS * 0.7;
    }
    function onStart(e: TouchEvent | MouseEvent) {
      e.preventDefault();
      const rect = el!.getBoundingClientRect();
      centerRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      draggingRef.current = true;
      const pt = 'touches' in e ? e.touches[0] : (e as MouseEvent);
      updateFromPoint(pt.clientX, pt.clientY);
    }
    function onMove(e: TouchEvent | MouseEvent) {
      if (!draggingRef.current) return;
      e.preventDefault();
      const pt = 'touches' in e ? e.touches[0] : (e as MouseEvent);
      updateFromPoint(pt.clientX, pt.clientY);
    }
    function onEnd() {
      draggingRef.current = false;
      reset();
    }
    el.addEventListener('touchstart', onStart, { passive: false });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    el.addEventListener('mousedown', onStart);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      el.removeEventListener('mousedown', onStart);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onEnd);
    };
  }, []);

  return (
    <div className="ds-hub3d__joystick" ref={baseRef}>
      <div className="ds-hub3d__joystick-knob" ref={knobRef} />
    </div>
  );
}

/** 이모트 패드 — 우하단. 4개 이모트 + E (포털 진입) 버튼. */
function EmotePad({
  onEmote,
  onEnter,
}: {
  onEmote: (key: string) => void;
  onEnter: () => void;
}) {
  const buttons: Array<{ key: string; label: string; aria: string; onClick: () => void }> = [
    { key: '1', label: '👋', aria: '손 흔들기', onClick: () => onEmote('1') },
    { key: '2', label: '🙇', aria: '인사', onClick: () => onEmote('2') },
    { key: '3', label: '🪑', aria: '앉기', onClick: () => onEmote('3') },
    { key: '4', label: '✨', aria: '깜짝', onClick: () => onEmote('4') },
    { key: 'E', label: 'E', aria: '포털 진입', onClick: onEnter },
  ];
  return (
    <div className="ds-hub3d__emote-pad">
      {buttons.map((b) => (
        <button
          key={b.key}
          type="button"
          aria-label={b.aria}
          onPointerDown={(e) => {
            e.preventDefault();
            b.onClick();
          }}
          className="ds-hub3d__emote-btn"
        >
          {b.label}
        </button>
      ))}
    </div>
  );
}

function Scene({
  appearance,
  portals,
  onNearbyPortalChange,
}: {
  appearance: CharacterAppearance;
  portals: PortalSpec[];
  onNearbyPortalChange: (id: PortalSpec['id'] | null) => void;
}) {
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight
        position={[8, 12, 6]}
        intensity={1.1}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
      />
      <pointLight position={[-8, 6, -8]} intensity={0.6} color="#a855f7" />
      <pointLight position={[8, 6, 8]} intensity={0.5} color="#22d3ee" />

      <Stars radius={80} depth={50} count={3500} factor={3.6} saturation={0} fade speed={0.6} />

      <Floor />
      <Grid
        position={[0, 0.01, 0]}
        args={[FLOOR_RADIUS * 2, FLOOR_RADIUS * 2]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#5b21b6"
        sectionSize={5}
        sectionThickness={1.2}
        sectionColor="#a855f7"
        fadeDistance={28}
        fadeStrength={1.2}
        infiniteGrid={false}
      />

      {/* 게임 포털들 */}
      {portals.map((p) => (
        <Portal key={p.id} spec={p} />
      ))}

      {/* 데코레이션 — 보셀 고양이, 벤치, 가로등, 결정체 */}
      <VoxelCat x={2.5} z={1.5} />
      <Bench x={-3.5} z={2} rotation={Math.PI / 2.4} />
      <Bench x={3.5} z={-2} rotation={-Math.PI / 2.4} />
      <Lamp x={-6} z={-6} />
      <Lamp x={6} z={6} />
      <Lamp x={-6} z={6} />
      <Lamp x={6} z={-6} />
      <FloatingCrystal x={-9} z={3} y={2.2} color="#a855f7" />
      <FloatingCrystal x={9} z={-3} y={2.6} color="#22d3ee" />
      <FloatingCrystal x={0} z={-10} y={2.4} color="#fde047" />

      <Player appearance={appearance} portals={portals} onNearbyPortalChange={onNearbyPortalChange} />
    </>
  );
}

function Floor() {
  return (
    <>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[FLOOR_RADIUS, 64]} />
        <meshStandardMaterial color="#1a0d2e" metalness={0.3} roughness={0.7} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[FLOOR_RADIUS - 0.4, FLOOR_RADIUS, 64]} />
        <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={0.7} />
      </mesh>
    </>
  );
}

/**
 * 게임 포털 — 빛나는 링 + 호버하는 코어 큐브.
 * 코어는 우주적인 느낌이 나도록 위아래로 가볍게 떠다님.
 */
function Portal({ spec }: { spec: PortalSpec }) {
  const coreRef = useRef<Group>(null);
  const ringRef = useRef<Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (coreRef.current) {
      coreRef.current.position.y = 1.4 + Math.sin(t * 1.5 + spec.x) * 0.18;
      coreRef.current.rotation.y = t * 0.4;
    }
    if (ringRef.current) {
      ringRef.current.rotation.y = t * 0.2;
    }
  });
  const alpha = spec.disabled ? 0.3 : 1;
  return (
    <group position={[spec.x, 0, spec.z]}>
      {/* 바닥 발판 링 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[1.2, 1.6, 32]} />
        <meshStandardMaterial
          color={spec.color}
          emissive={spec.color}
          emissiveIntensity={0.8 * alpha}
          transparent
          opacity={alpha}
        />
      </mesh>
      {/* 빛 기둥 — 두꺼운 실린더, 반투명 */}
      <mesh position={[0, 1.4, 0]} castShadow={false}>
        <cylinderGeometry args={[0.6, 0.6, 2.8, 24, 1, true]} />
        <meshStandardMaterial
          color={spec.color}
          emissive={spec.color}
          emissiveIntensity={0.6 * alpha}
          transparent
          opacity={0.18 * alpha}
          side={2}
        />
      </mesh>
      {/* 회전하는 외곽 링 */}
      <group ref={ringRef} position={[0, 1.4, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.9, 0.05, 8, 32]} />
          <meshStandardMaterial
            color={spec.color}
            emissive={spec.color}
            emissiveIntensity={1.2 * alpha}
            transparent
            opacity={alpha}
          />
        </mesh>
      </group>
      {/* 떠다니는 코어 큐브 */}
      <group ref={coreRef} position={[0, 1.4, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.5, 0.5, 0.5]} />
          <meshStandardMaterial
            color={spec.color}
            emissive={spec.color}
            emissiveIntensity={0.5 * alpha}
            transparent
            opacity={alpha}
          />
        </mesh>
      </group>
    </group>
  );
}

/**
 * 키보드 / 가상 조이스틱 통합 입력. 모듈 전역 객체에 직접 쓰기 — 매 프레임 그 값을 읽음.
 * 터치 UI (VirtualJoystick) 도 같은 객체를 갱신.
 */
const inputState = {
  forward: false,
  back: false,
  left: false,
  right: false,
  run: false,
};

function useKeysHeld() {
  const keysRef = useRef(inputState);
  useEffect(() => {
    function down(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = true;
      else if (k === 's' || k === 'arrowdown') keysRef.current.back = true;
      else if (k === 'a' || k === 'arrowleft') keysRef.current.left = true;
      else if (k === 'd' || k === 'arrowright') keysRef.current.right = true;
      if (e.shiftKey) keysRef.current.run = true;
    }
    function up(e: KeyboardEvent) {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = false;
      else if (k === 's' || k === 'arrowdown') keysRef.current.back = false;
      else if (k === 'a' || k === 'arrowleft') keysRef.current.left = false;
      else if (k === 'd' || k === 'arrowright') keysRef.current.right = false;
      if (!e.shiftKey) keysRef.current.run = false;
    }
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);
  return keysRef;
}

function useCameraYawDrag() {
  const yawRef = useRef(0);
  useEffect(() => {
    let dragging = false;
    let lastX = 0;
    const canvas = document.querySelector('.ds-hub3d canvas');
    if (!canvas) return;
    function onDown(e: Event) {
      const me = e as MouseEvent;
      dragging = true;
      lastX = me.clientX;
    }
    function onMove(e: MouseEvent) {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yawRef.current += dx * 0.005;
    }
    function onUp() {
      dragging = false;
    }
    canvas.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      canvas.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);
  return yawRef;
}

function Player({
  appearance,
  portals,
  onNearbyPortalChange,
}: {
  appearance: CharacterAppearance;
  portals: PortalSpec[];
  onNearbyPortalChange: (id: PortalSpec['id'] | null) => void;
}) {
  const groupRef = useRef<Group>(null);
  const keys = useKeysHeld();
  const cameraYaw = useCameraYawDrag();
  const { camera } = useThree();
  const facingRef = useRef(0);
  const positionRef = useMemo(() => new Vector3(0, 0, 0), []);
  const [action, setAction] = useState<CharacterAction>('idle');
  const [actionStartedAt, setActionStartedAt] = useState(0);
  // sit 토글 등 액션 상태는 ref 로도 보관 — 키 핸들러에서 즉시 참조하기 위해.
  const actionRef = useRef<CharacterAction>('idle');
  const actionEndsAtRef = useRef<number>(0);
  const tmp = useMemo(() => new Vector3(), []);
  const lastNearbyIdRef = useRef<PortalSpec['id'] | null>(null);

  // === 이모트 / 진입 키 핸들러 ===
  useEffect(() => {
    function triggerAction(next: CharacterAction) {
      const now = Date.now();
      setAction(next);
      setActionStartedAt(now);
      actionRef.current = next;
      const dur = EMOTE_DURATION_MS[next];
      actionEndsAtRef.current = dur ? now + dur : 0;
      if (next === 'wave' || next === 'bow' || next === 'sit' || next === 'surprise') {
        playSfx('emote');
      }
    }
    function down(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === '1') triggerAction('wave');
      else if (k === '2') triggerAction('bow');
      else if (k === '3') {
        // sit 토글
        if (actionRef.current === 'sit') triggerAction('idle');
        else triggerAction('sit');
      } else if (k === '4') triggerAction('surprise');
      else if (k === 'e') {
        // 가까운 포털 진입
        const nearId = lastNearbyIdRef.current;
        if (!nearId) return;
        const portal = portals.find((p) => p.id === nearId);
        if (portal && !portal.disabled) {
          playSfx('portalEnter');
          portal.onEnter();
        }
      }
    }
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [portals]);

  useFrame((_, dt) => {
    if (!groupRef.current) return;

    // === 일회성 이모트 끝났으면 idle 로 복귀 ===
    if (actionEndsAtRef.current > 0 && Date.now() >= actionEndsAtRef.current) {
      actionEndsAtRef.current = 0;
      actionRef.current = 'idle';
      setAction('idle');
    }

    // === 입력 → 이동 ===
    let dx = 0;
    let dz = 0;
    if (keys.current.forward) dz -= 1;
    if (keys.current.back) dz += 1;
    if (keys.current.left) dx -= 1;
    if (keys.current.right) dx += 1;
    const moving = dx !== 0 || dz !== 0;

    // 이모트 중에는 이동 불가 — 입력 들어오면 sit 만 즉시 해제.
    const locked = actionRef.current !== 'idle' && actionRef.current !== 'walk' && actionRef.current !== 'run';
    if (moving && locked) {
      if (actionRef.current === 'sit') {
        actionRef.current = 'idle';
        setAction('idle');
      } else {
        // 일회성 이모트 중: 이동 무시
        groupRef.current.position.set(positionRef.x, 0, positionRef.z);
        groupRef.current.rotation.y = facingRef.current;
        followCamera();
        return;
      }
    }

    if (moving) {
      const running = keys.current.run;
      const speed = running ? RUN_SPEED : WALK_SPEED;
      const yaw = cameraYaw.current;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const wx = dx * cos - dz * sin;
      const wz = dx * sin + dz * cos;
      const len = Math.hypot(wx, wz) || 1;
      const nx = wx / len;
      const nz = wz / len;

      positionRef.x += nx * speed * dt;
      positionRef.z += nz * speed * dt;

      const r = Math.hypot(positionRef.x, positionRef.z);
      const maxR = FLOOR_RADIUS - 1;
      if (r > maxR) {
        positionRef.x = (positionRef.x / r) * maxR;
        positionRef.z = (positionRef.z / r) * maxR;
      }

      const targetFacing = Math.atan2(nx, nz) + Math.PI;
      const diff = wrapAngle(targetFacing - facingRef.current);
      facingRef.current += diff * Math.min(1, dt * 10);

      // walk / run 상태 반영
      const nextAction: CharacterAction = running ? 'run' : 'walk';
      if (actionRef.current !== nextAction) {
        actionRef.current = nextAction;
        setAction(nextAction);
      }
    } else {
      // 정지 — 토글 sit 가 아니면 idle 로
      if (actionRef.current === 'walk' || actionRef.current === 'run') {
        actionRef.current = 'idle';
        setAction('idle');
      }
    }

    groupRef.current.position.set(positionRef.x, 0, positionRef.z);
    groupRef.current.rotation.y = facingRef.current;

    // === 포털 근접 체크 ===
    let nearestId: PortalSpec['id'] | null = null;
    let nearestDist = PORTAL_INTERACT_DIST;
    for (const p of portals) {
      const d = Math.hypot(p.x - positionRef.x, p.z - positionRef.z);
      if (d < nearestDist) {
        nearestDist = d;
        nearestId = p.id;
      }
    }
    if (nearestId !== lastNearbyIdRef.current) {
      lastNearbyIdRef.current = nearestId;
      onNearbyPortalChange(nearestId);
    }

    followCamera();

    function followCamera() {
      const yaw = cameraYaw.current;
      const camX = positionRef.x + Math.sin(yaw) * CAMERA_DIST;
      const camZ = positionRef.z + Math.cos(yaw) * CAMERA_DIST;
      tmp.set(camX, CAMERA_HEIGHT, camZ);
      camera.position.lerp(tmp, Math.min(1, dt * 5));
      camera.lookAt(positionRef.x, 1.2, positionRef.z);
    }
  });

  return (
    <group ref={groupRef}>
      <VoxelCharacter appearance={appearance} action={action} actionStartedAt={actionStartedAt} />
    </group>
  );
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
