/**
 * 윷놀이 3D 윷가락 — React Three Fiber.
 *
 * 4 개의 막대를 튀어오르며 뒤집히게 렌더. 던지는 중 (throwing=true) 동안
 * 끊임없이 텀블링하고, 결과 도착 시 (throwing=false) 정적인 ranged pose 로 안착.
 *
 * 실제 결과 (도/개/걸/윷/모/backdo) 는 백엔드가 결정하므로 시각적으로만 매핑.
 * - 'mo' (5): 4 개 모두 평평면 위 (모두 빨간색 보임)
 * - 'yut' (4): 4 개 모두 둥근면 위
 * - 'geol' (3): 3 평 + 1 둥근
 * - 'gae' (2): 2 평 + 2 둥근
 * - 'do' (1): 1 평 + 3 둥근
 * - 'backdo': 1 평 + 3 둥근 (do 와 같지만 한 막대에 표시)
 */
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef, Suspense } from 'react';
import type { Group, Mesh } from 'three';

type ThrowResult = 'do' | 'gae' | 'geol' | 'yut' | 'mo' | 'back' | null;

type Props = {
  /** 던지는 중인지 — true 면 활발히 텀블링. */
  throwing: boolean;
  /** 결과 도착 시 (null 이면 던지는 중 또는 결과 없음). */
  result: ThrowResult;
  size: number;
};

/** 결과별 윷가락 4 개의 flat(true=평평면 위, false=둥근면 위) 표시. */
function stickFlatsForResult(result: ThrowResult): boolean[] {
  switch (result) {
    case 'mo':
      return [true, true, true, true];
    case 'yut':
      return [false, false, false, false];
    case 'geol':
      return [true, true, true, false];
    case 'gae':
      return [true, true, false, false];
    case 'do':
      return [true, false, false, false];
    case 'back':
      // backdo 는 do (1 평) — 마지막 막대에 빨간 표시.
      return [true, false, false, false];
    default:
      return [false, false, false, false];
  }
}

function Stick({
  baseX,
  flat,
  throwing,
  seed,
  isBackdo,
}: {
  baseX: number;
  flat: boolean;
  throwing: boolean;
  seed: number;
  /** backdo 표시 — 빨간 점 그려진 막대. */
  isBackdo: boolean;
}) {
  const groupRef = useRef<Group>(null!);
  const meshRef = useRef<Mesh>(null!);
  // 각 막대별로 다른 회전 속도 시드 (랜덤).
  const rotSpeed = useMemo(
    () => ({
      x: 6 + ((seed * 7) % 5),
      y: 2 + ((seed * 3) % 4),
      z: 4 + ((seed * 11) % 3),
    }),
    [seed],
  );
  // 결과 안착 시 회전 — flat=true 면 평평면이 위로 (X 회전 0), flat=false 면 둥근면 위 (X 회전 PI)
  const targetX = flat ? 0 : Math.PI;

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    if (throwing) {
      // 활발한 텀블링
      groupRef.current.rotation.x += delta * rotSpeed.x;
      groupRef.current.rotation.y += delta * rotSpeed.y;
      groupRef.current.rotation.z += delta * rotSpeed.z;
      // 위아래 튀어오름
      groupRef.current.position.y =
        Math.sin(Date.now() / 90 + seed) * 0.4;
    } else {
      // 결과 안착 — 부드럽게 target 회전으로 lerp
      const cur = groupRef.current.rotation;
      cur.x += (targetX - cur.x) * Math.min(1, delta * 6);
      // y, z 는 0 으로
      cur.y += (0 - cur.y) * Math.min(1, delta * 6);
      cur.z += (0 - cur.z) * Math.min(1, delta * 6);
      groupRef.current.position.y +=
        (0 - groupRef.current.position.y) * Math.min(1, delta * 6);
    }
  });

  // 막대 — 반원기둥(앞면 평평, 뒷면 둥근) 시뮬레이션.
  // boxGeometry 로 평평한 면 + cylinderGeometry 절반으로 둥근 면을 만드는 게 표준.
  // 단순화: 평평한 박스 위에 둥근 cylinder 합쳐서 D 자 단면.
  return (
    <group ref={groupRef} position={[baseX, 0, 0]}>
      {/* 평평한 면 — 둥근 cylinder 아래쪽 */}
      <mesh ref={meshRef}>
        <boxGeometry args={[0.45, 0.2, 2.4]} />
        <meshStandardMaterial color="#e9d4b3" roughness={0.7} />
      </mesh>
      {/* 둥근 면 — cylinder 절반 */}
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 2.4, 16, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#b8895f" roughness={0.55} />
      </mesh>
      {/* backdo 표시 — 빨간 점 (평평면 중앙) */}
      {isBackdo && (
        <mesh position={[0, -0.11, 0]}>
          <sphereGeometry args={[0.12, 12, 8]} />
          <meshStandardMaterial color="#dc2626" emissive="#dc2626" emissiveIntensity={0.6} />
        </mesh>
      )}
    </group>
  );
}

function StickScene({ throwing, result }: { throwing: boolean; result: ThrowResult }) {
  const flats = useMemo(() => stickFlatsForResult(result), [result]);
  const positions = [-2.4, -0.8, 0.8, 2.4];
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 5, 4]} intensity={0.9} castShadow />
      <directionalLight position={[-3, -2, -2]} intensity={0.3} color="#fde047" />
      {positions.map((bx, i) => (
        <Stick
          key={i}
          baseX={bx}
          flat={flats[i] ?? false}
          throwing={throwing}
          seed={i + 1}
          isBackdo={result === 'back' && i === 0}
        />
      ))}
    </>
  );
}

export function YutSticks3D({ throwing, result, size }: Props) {
  return (
    <div style={{ width: size, height: Math.round(size * 0.45) }}>
      <Suspense fallback={null}>
        <Canvas
          camera={{ position: [0, 1.2, 5.5], fov: 50 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
          style={{ width: '100%', height: '100%' }}
        >
          <StickScene throwing={throwing} result={result} />
        </Canvas>
      </Suspense>
    </div>
  );
}
