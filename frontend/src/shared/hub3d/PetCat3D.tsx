/**
 * 3D 보셀 펫 고양이 — 화면 하단을 가로지르며 걸어다니고 게임 이벤트에 반응.
 *
 * 기존 2D SVG Pet 의 3D 버전. 같은 CustomEvent 시그널 (pet:cheer/sad/dance/look)
 * 을 받고, 같은 종류의 산책 / 정지 / 리액션 상태머신을 가짐.
 *
 * 렌더링: 페이지 하단에 작은 transparent R3F Canvas. 캔버스 자체가 좌우로
 * 이동(left CSS) 하지 않고, 카메라/카밋 좌표는 고정. 컨테이너의 left 위치가
 * JS 로 매 프레임 set 됨 (2D Pet 와 동일 방식).
 *
 * Phase 1 동작:
 *   - walk: 4개 다리 트로트 + 꼬리 살랑살랑
 *   - idle: 가벼운 호흡 (pause 중)
 *   - cheer: 양다리 점프 두 번
 *   - sad: 머리 아래로 + 몸 살짝 가라앉음
 *   - dance: 몸 좌우 빠르게 흔들기
 *   - look: 머리 위로 들기
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Canvas, useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { useAuth } from '../auth/AuthContext';
import { fetchPetState, type PetStage } from '../api/pet';

type CatMode = 'walk' | 'idle' | 'cheer' | 'sad' | 'dance' | 'look';

const WALK_SPEED = 60; // px/sec
const PAUSE_MIN_MS = 1500;
const PAUSE_MAX_MS = 4000;
const MARGIN = 80;
const REACTION_MS: Record<CatMode, number> = {
  cheer: 2000,
  sad: 2200,
  dance: 1500,
  look: 1600,
  walk: 0,
  idle: 0,
};

export function PetCat3D() {
  const { user } = useAuth();
  const [mode, setMode] = useState<CatMode>('walk');
  const [facing, setFacing] = useState<1 | -1>(1);
  const xRef = useRef<number>(typeof window === 'undefined' ? 100 : window.innerWidth / 2);
  const [x, setX] = useState(xRef.current);

  // === 걷기 / 정지 상태머신 ===
  useEffect(() => {
    let raf = 0;
    let lastT = performance.now();
    let pauseUntil = 0;
    let targetX = xRef.current;

    function pickNewTarget() {
      const vw = window.innerWidth;
      const min = MARGIN;
      const max = vw - MARGIN;
      let candidate = min + Math.random() * (max - min);
      if (Math.abs(candidate - xRef.current) < 140) {
        candidate = candidate < vw / 2 ? max - 80 : min + 80;
      }
      targetX = candidate;
      setFacing(targetX > xRef.current ? 1 : -1);
    }

    pickNewTarget();

    function tick(t: number) {
      const dt = Math.min(0.05, (t - lastT) / 1000);
      lastT = t;

      if (mode === 'walk') {
        const dir = Math.sign(targetX - xRef.current);
        xRef.current += WALK_SPEED * dt * dir;
        if (Math.abs(xRef.current - targetX) < 4 || dir === 0) {
          xRef.current = targetX;
          pauseUntil = t + PAUSE_MIN_MS + Math.random() * (PAUSE_MAX_MS - PAUSE_MIN_MS);
          setMode('idle');
        }
        setX(xRef.current);
      } else if (mode === 'idle') {
        if (t >= pauseUntil) {
          pickNewTarget();
          setMode('walk');
        }
      }

      // viewport 밖으로 못 나가게 가드
      const vw = window.innerWidth;
      if (xRef.current < MARGIN / 2) {
        xRef.current = MARGIN / 2;
        setX(xRef.current);
      } else if (xRef.current > vw - MARGIN / 2) {
        xRef.current = vw - MARGIN / 2;
        setX(xRef.current);
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  // === 게임 이벤트 수신 — 2D Pet 와 같은 채널 ===
  useEffect(() => {
    let revertTimer = 0;
    function handle(reactionMode: CatMode) {
      setMode(reactionMode);
      window.clearTimeout(revertTimer);
      revertTimer = window.setTimeout(() => setMode('walk'), REACTION_MS[reactionMode]);
    }
    const handlers: Record<string, () => void> = {
      'pet:cheer': () => handle('cheer'),
      'pet:sad': () => handle('sad'),
      'pet:dance': () => handle('dance'),
      'pet:look': () => handle('look'),
    };
    Object.entries(handlers).forEach(([k, fn]) =>
      window.addEventListener(k, fn as EventListener),
    );
    return () => {
      Object.entries(handlers).forEach(([k, fn]) =>
        window.removeEventListener(k, fn as EventListener),
      );
      window.clearTimeout(revertTimer);
    };
  }, []);

  const level = user?.progression?.level ?? 1;
  const accessory: 'none' | 'wizard' | 'crown' =
    level >= 10 ? 'crown' : level >= 5 ? 'wizard' : 'none';

  // 펫 진화 단계 — 츄르 누적으로 결정 (게스트는 항상 kitten)
  const { data: petState } = useQuery({
    queryKey: ['pet'],
    queryFn: fetchPetState,
    enabled: !!user,
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  const stage: PetStage = petState?.stage ?? 'kitten';

  return (
    <div
      className="ds-pet3d"
      style={{ left: x }}
      aria-hidden="true"
      title={`Lv ${level} 냥봇`}
    >
      <Canvas
        camera={{ position: [0, 0.7, 2.6], fov: 35 }}
        gl={{ alpha: true, antialias: true }}
        style={{ background: 'transparent' }}
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[2, 3, 2]} intensity={0.9} castShadow />
        <CatModel mode={mode} facing={facing} accessory={accessory} stage={stage} />
      </Canvas>
    </div>
  );
}

function CatModel({
  mode,
  facing,
  accessory,
  stage,
}: {
  mode: CatMode;
  facing: 1 | -1;
  accessory: 'none' | 'wizard' | 'crown';
  stage: PetStage;
}) {
  const rootRef = useRef<Group>(null);
  const bodyRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);
  const tailRef = useRef<Group>(null);
  const flRef = useRef<Group>(null); // 앞-왼발
  const frRef = useRef<Group>(null); // 앞-오른발
  const blRef = useRef<Group>(null); // 뒤-왼발
  const brRef = useRef<Group>(null); // 뒤-오른발
  const modeStartRef = useRef<number>(0);

  // mode 가 바뀔 때마다 시작 시간 갱신 — 일회성 애니메이션 진행도 계산용
  const lastMode = useRef<CatMode>(mode);
  if (lastMode.current !== mode) {
    lastMode.current = mode;
    modeStartRef.current = performance.now();
  }

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const body = bodyRef.current;
    const head = headRef.current;
    const tail = tailRef.current;
    const fl = flRef.current;
    const fr = frRef.current;
    const bl = blRef.current;
    const br = brRef.current;
    const root = rootRef.current;
    if (!body || !head || !tail || !fl || !fr || !bl || !br || !root) return;

    // 기본 — 매 프레임 리셋 후 모드별 덮어쓰기.
    fl.rotation.x = 0;
    fr.rotation.x = 0;
    bl.rotation.x = 0;
    br.rotation.x = 0;
    head.rotation.x = 0;
    head.position.y = 0;
    body.rotation.z = 0;
    body.position.y = 0;
    root.position.y = 0;

    // 꼬리는 항상 살랑살랑
    tail.rotation.x = Math.sin(t * 3) * 0.45;

    if (mode === 'walk') {
      // 트로트: 대각선 페어로 흔들기
      const swing = Math.sin(t * 9) * 0.6;
      fl.rotation.x = swing;
      br.rotation.x = swing;
      fr.rotation.x = -swing;
      bl.rotation.x = -swing;
      // 살짝 위아래
      root.position.y = Math.abs(Math.sin(t * 9)) * 0.04;
      return;
    }
    if (mode === 'idle') {
      // 가벼운 호흡
      const breath = Math.sin(t * 2) * 0.05;
      body.position.y = breath;
      return;
    }
    if (mode === 'cheer') {
      // 점프 — 부드러운 sin 바운스, 2~3 회
      const elapsed = (performance.now() - modeStartRef.current) / 1000;
      const bounce = Math.max(0, Math.sin(elapsed * 5) * 0.5);
      root.position.y = bounce;
      // 꼬리도 빠르게
      tail.rotation.x = Math.sin(t * 8) * 0.7;
      return;
    }
    if (mode === 'sad') {
      // 머리 아래로 + 몸 가라앉음
      head.rotation.x = 0.5;
      head.position.y = -0.05;
      root.position.y = -0.08;
      tail.rotation.x = Math.sin(t * 1.5) * 0.15;
      return;
    }
    if (mode === 'dance') {
      // 몸 좌우 흔들기 + 꼬리 빠르게
      body.rotation.z = Math.sin(t * 8) * 0.2;
      root.position.y = Math.abs(Math.sin(t * 8)) * 0.08;
      tail.rotation.x = Math.sin(t * 10) * 0.7;
      return;
    }
    if (mode === 'look') {
      // 머리 위로 들기
      head.rotation.x = -0.5;
      head.position.y = 0.06;
      return;
    }
  });

  // facing 으로 root 회전 — 좌향이면 180도
  const yawRotation = facing === 1 ? 0 : Math.PI;

  // 단계별 시각 차이
  const bodyScale = stage === 'kitten' ? 0.85 : stage === 'young' ? 0.95 : stage === 'adult' ? 1.05 : 1.15;
  const isLegend = stage === 'legend';
  const hasCollar = stage === 'adult' || isLegend;

  return (
    <group ref={rootRef} rotation={[0, yawRotation, 0]} scale={bodyScale}>
      {isLegend && (
        // 전설 단계 — 발광 광채 (작은 sphere 둘러쌈)
        <mesh position={[0, 0.3, 0]}>
          <sphereGeometry args={[0.6, 16, 12]} />
          <meshStandardMaterial color="#fde047" emissive="#fde047" emissiveIntensity={0.6} transparent opacity={0.18} />
        </mesh>
      )}
      <group ref={bodyRef}>
        {/* 몸통 */}
        <mesh position={[0, 0.25, 0]} castShadow>
          <boxGeometry args={[0.8, 0.35, 0.45]} />
          <meshStandardMaterial color="#fef3c7" />
        </mesh>
        {/* 목줄 — adult 이상 */}
        {hasCollar && (
          <mesh position={[0.35, 0.4, 0]}>
            <boxGeometry args={[0.1, 0.08, 0.47]} />
            <meshStandardMaterial color={isLegend ? '#dc2626' : '#a855f7'} />
          </mesh>
        )}
        {isLegend && (
          // 전설 단계 — 작은 날개
          <>
            <mesh position={[0, 0.5, -0.2]} rotation={[0, 0, -0.3]} castShadow>
              <boxGeometry args={[0.06, 0.4, 0.16]} />
              <meshStandardMaterial color="#fefce8" emissive="#fde047" emissiveIntensity={0.3} />
            </mesh>
            <mesh position={[0, 0.5, 0.2]} rotation={[0, 0, 0.3]} castShadow>
              <boxGeometry args={[0.06, 0.4, 0.16]} />
              <meshStandardMaterial color="#fefce8" emissive="#fde047" emissiveIntensity={0.3} />
            </mesh>
          </>
        )}
        {/* 등 줄무늬 */}
        <mesh position={[0.15, 0.43, 0]}>
          <boxGeometry args={[0.06, 0.04, 0.4]} />
          <meshStandardMaterial color="#92400e" />
        </mesh>
        <mesh position={[-0.05, 0.43, 0]}>
          <boxGeometry args={[0.06, 0.04, 0.4]} />
          <meshStandardMaterial color="#92400e" />
        </mesh>
        <mesh position={[-0.25, 0.43, 0]}>
          <boxGeometry args={[0.06, 0.04, 0.4]} />
          <meshStandardMaterial color="#92400e" />
        </mesh>

        {/* 머리 — 앞쪽 (+x 방향) */}
        <group ref={headRef} position={[0.5, 0.4, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.36, 0.35, 0.4]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
          {/* 귀 */}
          <mesh position={[0, 0.22, -0.13]} castShadow>
            <coneGeometry args={[0.06, 0.14, 4]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
          <mesh position={[0, 0.22, 0.13]} castShadow>
            <coneGeometry args={[0.06, 0.14, 4]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
          {/* 눈 */}
          <mesh position={[0.18, 0.05, -0.1]}>
            <boxGeometry args={[0.02, 0.06, 0.06]} />
            <meshStandardMaterial color="#0c0a1a" />
          </mesh>
          <mesh position={[0.18, 0.05, 0.1]}>
            <boxGeometry args={[0.02, 0.06, 0.06]} />
            <meshStandardMaterial color="#0c0a1a" />
          </mesh>
          {/* 코 */}
          <mesh position={[0.18, -0.05, 0]}>
            <boxGeometry args={[0.02, 0.04, 0.06]} />
            <meshStandardMaterial color="#f472b6" />
          </mesh>
          {/* 수염 3가닥 */}
          {[0.04, 0, -0.04].map((dy, i) => (
            <mesh key={i} position={[0.2, -0.04 + dy, 0]}>
              <boxGeometry args={[0.12, 0.005, 0.005]} />
              <meshStandardMaterial color="#7c2d12" />
            </mesh>
          ))}

          {/* 액세서리 */}
          {accessory === 'wizard' && (
            <mesh position={[0, 0.4, 0]} castShadow>
              <coneGeometry args={[0.22, 0.42, 6]} />
              <meshStandardMaterial color="#a855f7" />
            </mesh>
          )}
          {accessory === 'crown' && (
            <group position={[0, 0.28, 0]}>
              <mesh castShadow>
                <boxGeometry args={[0.42, 0.1, 0.42]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.3} />
              </mesh>
              {[0, 1, 2, 3].map((i) => {
                const angle = (i * Math.PI) / 2;
                return (
                  <mesh
                    key={i}
                    position={[Math.cos(angle) * 0.17, 0.1, Math.sin(angle) * 0.17]}
                    castShadow
                  >
                    <boxGeometry args={[0.07, 0.12, 0.07]} />
                    <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.3} />
                  </mesh>
                );
              })}
            </group>
          )}
        </group>

        {/* 꼬리 — 뒤쪽 (-x 방향) */}
        <group ref={tailRef} position={[-0.4, 0.3, 0]}>
          <mesh position={[-0.18, 0.05, 0]} castShadow>
            <boxGeometry args={[0.4, 0.08, 0.08]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
        </group>

        {/* 4개 다리 — 어깨/엉덩이에서 회전 */}
        <group ref={frRef} position={[0.28, 0.1, -0.15]}>
          <mesh position={[0, -0.1, 0]} castShadow>
            <boxGeometry args={[0.12, 0.22, 0.12]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
        </group>
        <group ref={flRef} position={[0.28, 0.1, 0.15]}>
          <mesh position={[0, -0.1, 0]} castShadow>
            <boxGeometry args={[0.12, 0.22, 0.12]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
        </group>
        <group ref={brRef} position={[-0.28, 0.1, -0.15]}>
          <mesh position={[0, -0.1, 0]} castShadow>
            <boxGeometry args={[0.12, 0.22, 0.12]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
        </group>
        <group ref={blRef} position={[-0.28, 0.1, 0.15]}>
          <mesh position={[0, -0.1, 0]} castShadow>
            <boxGeometry args={[0.12, 0.22, 0.12]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
        </group>
      </group>
    </group>
  );
}
