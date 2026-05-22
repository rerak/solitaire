/**
 * 3D 메인 허브 — 보셀 캐릭터가 우주정거장 바닥을 걸어다니는 공간.
 *
 * 통제계:
 *   WASD / 화살표 : 이동 (월드 좌표 — 카메라가 항상 뒤에서 봄)
 *   마우스 드래그 : 카메라 yaw 회전 (캐릭터 주위 공전)
 *
 * Phase 1 범위:
 *   - 8각형 바닥 + 그리드
 *   - 캐릭터 (커스터마이즈는 기본값 사용)
 *   - 3인칭 카메라 (캐릭터 뒤에서 따라옴)
 *   - WASD 이동 + 부드러운 가속/감속
 *
 * Phase 2 (추후):
 *   - 게임 포털 5개 + 트리거 진입
 *   - 커스터마이즈 UI
 *   - 테마별 바닥 색
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, Stars } from '@react-three/drei';
import { Vector3, type Group } from 'three';
import { fetchCharacter, DEFAULT_CHARACTER, type CharacterAppearance } from '../api/character';
import { useAuth } from '../auth/AuthContext';
import { VoxelCharacter } from './VoxelCharacter';

const MOVE_SPEED = 3.5; // 단위/초
const CAMERA_DIST = 6;
const CAMERA_HEIGHT = 4;
const FLOOR_RADIUS = 22;

export function Hub3D() {
  const { user } = useAuth();
  const [appearance, setAppearance] = useState<CharacterAppearance>(DEFAULT_CHARACTER);

  // 로그인 직후 캐릭터 외형 로드 — 실패해도 기본값 사용.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchCharacter()
      .then((data) => {
        if (!cancelled) setAppearance(data);
      })
      .catch(() => {
        // 무시 — 기본값 그대로 사용
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <div className="ds-hub3d">
      <Canvas
        shadows
        camera={{ position: [0, CAMERA_HEIGHT, CAMERA_DIST], fov: 50 }}
        gl={{ antialias: true }}
      >
        <Suspense fallback={null}>
          <Scene appearance={appearance} />
        </Suspense>
      </Canvas>
      <div className="ds-hub3d__hint">
        <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 이동 · 마우스 드래그 카메라
      </div>
    </div>
  );
}

function Scene({ appearance }: { appearance: CharacterAppearance }) {
  return (
    <>
      {/* === 조명 === */}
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

      {/* === 별 배경 === */}
      <Stars radius={80} depth={50} count={3500} factor={3.6} saturation={0} fade speed={0.6} />

      {/* === 바닥 (우주정거장 데크) === */}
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

      {/* === 플레이어 + 카메라 === */}
      <Player appearance={appearance} />
    </>
  );
}

function Floor() {
  // 큰 원형 우주정거장 바닥. 가장자리는 살짝 빛나도록 emissive.
  return (
    <>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[FLOOR_RADIUS, 64]} />
        <meshStandardMaterial color="#1a0d2e" metalness={0.3} roughness={0.7} />
      </mesh>
      {/* 가장자리 링 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[FLOOR_RADIUS - 0.4, FLOOR_RADIUS, 64]} />
        <meshStandardMaterial color="#a855f7" emissive="#a855f7" emissiveIntensity={0.7} />
      </mesh>
    </>
  );
}

function useKeysHeld() {
  const keysRef = useRef({
    forward: false,
    back: false,
    left: false,
    right: false,
  });
  useEffect(() => {
    function down(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = true;
      else if (k === 's' || k === 'arrowdown') keysRef.current.back = true;
      else if (k === 'a' || k === 'arrowleft') keysRef.current.left = true;
      else if (k === 'd' || k === 'arrowright') keysRef.current.right = true;
    }
    function up(e: KeyboardEvent) {
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') keysRef.current.forward = false;
      else if (k === 's' || k === 'arrowdown') keysRef.current.back = false;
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
  return keysRef;
}

function useCameraYawDrag() {
  // 마우스 좌클릭 드래그로 카메라 yaw (캐릭터 주위 공전).
  // 캔버스 위에서만 동작.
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

function Player({ appearance }: { appearance: CharacterAppearance }) {
  const groupRef = useRef<Group>(null);
  const keys = useKeysHeld();
  const cameraYaw = useCameraYawDrag();
  const { camera } = useThree();
  // 캐릭터의 현재 facing (Y 회전, radian). 부드러운 보간을 위해 ref 로 보관.
  const facingRef = useRef(0);
  const positionRef = useMemo(() => new Vector3(0, 0, 0), []);
  const [walking, setWalking] = useState(false);
  const tmp = useMemo(() => new Vector3(), []);

  useFrame((_, dt) => {
    if (!groupRef.current) return;

    // === 입력 → 이동 벡터 (월드 기준, 카메라 yaw 반영) ===
    let dx = 0;
    let dz = 0;
    if (keys.current.forward) dz -= 1;
    if (keys.current.back) dz += 1;
    if (keys.current.left) dx -= 1;
    if (keys.current.right) dx += 1;
    const moving = dx !== 0 || dz !== 0;
    setWalking(moving);

    if (moving) {
      // 카메라 yaw 만큼 입력 벡터 회전 — "위" 키가 카메라 정면 방향이 되도록.
      const yaw = cameraYaw.current;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const wx = dx * cos - dz * sin;
      const wz = dx * sin + dz * cos;
      // 정규화
      const len = Math.hypot(wx, wz) || 1;
      const nx = wx / len;
      const nz = wz / len;

      positionRef.x += nx * MOVE_SPEED * dt;
      positionRef.z += nz * MOVE_SPEED * dt;

      // 바닥 원 밖으로 못 나가게 클램프 (반경 - 1).
      const r = Math.hypot(positionRef.x, positionRef.z);
      const maxR = FLOOR_RADIUS - 1;
      if (r > maxR) {
        positionRef.x = (positionRef.x / r) * maxR;
        positionRef.z = (positionRef.z / r) * maxR;
      }

      // 캐릭터 facing — 이동 방향으로 부드럽게 회전 (-Z 가 정면)
      const targetFacing = Math.atan2(nx, nz) + Math.PI;
      const diff = wrapAngle(targetFacing - facingRef.current);
      facingRef.current += diff * Math.min(1, dt * 10);
    }

    groupRef.current.position.set(positionRef.x, 0, positionRef.z);
    groupRef.current.rotation.y = facingRef.current;

    // === 카메라 추적 — 캐릭터 뒤(카메라 yaw 기준) 에서 따라옴 ===
    const yaw = cameraYaw.current;
    const camX = positionRef.x + Math.sin(yaw) * CAMERA_DIST;
    const camZ = positionRef.z + Math.cos(yaw) * CAMERA_DIST;
    tmp.set(camX, CAMERA_HEIGHT, camZ);
    camera.position.lerp(tmp, Math.min(1, dt * 5));
    camera.lookAt(positionRef.x, 1.2, positionRef.z);
  });

  return (
    <group ref={groupRef}>
      <VoxelCharacter appearance={appearance} walking={walking} />
    </group>
  );
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
