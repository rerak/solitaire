/**
 * 3D 허브 데코레이션 — 보셀 고양이 펫, 벤치, 가로등, 떠다니는 결정체.
 *
 * 모두 정적/저비용. 큐브 + 단색 머티리얼로 구성, shadow 만 적당히.
 * 게임 진행에 영향 X, 시각적인 분위기용.
 */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';

/** 펫 고양이 — 캐릭터 옆을 살랑살랑 따라다니는 작은 보셀 고양이.
 *  Phase 1 에선 정해진 자리에서 idle + 가벼운 호흡만. */
export function VoxelCat({ x, z }: { x: number; z: number }) {
  const groupRef = useRef<Group>(null);
  const tailRef = useRef<Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (groupRef.current) {
      // 가벼운 호흡 — 위아래 살짝 부풀기
      const breath = Math.sin(t * 2) * 0.04;
      groupRef.current.position.y = breath;
    }
    if (tailRef.current) {
      // 꼬리 살랑살랑
      tailRef.current.rotation.z = Math.sin(t * 3) * 0.4;
    }
  });

  return (
    <group position={[x, 0, z]}>
      <group ref={groupRef}>
        {/* 몸통 */}
        <mesh position={[0, 0.25, 0]} castShadow>
          <boxGeometry args={[0.7, 0.32, 0.4]} />
          <meshStandardMaterial color="#fef3c7" />
        </mesh>
        {/* 머리 */}
        <mesh position={[0, 0.5, 0.3]} castShadow>
          <boxGeometry args={[0.35, 0.32, 0.3]} />
          <meshStandardMaterial color="#fef3c7" />
        </mesh>
        {/* 귀 두 개 */}
        <mesh position={[-0.13, 0.7, 0.3]} castShadow>
          <coneGeometry args={[0.06, 0.12, 4]} />
          <meshStandardMaterial color="#fef3c7" />
        </mesh>
        <mesh position={[0.13, 0.7, 0.3]} castShadow>
          <coneGeometry args={[0.06, 0.12, 4]} />
          <meshStandardMaterial color="#fef3c7" />
        </mesh>
        {/* 눈 두 개 */}
        <mesh position={[-0.08, 0.52, 0.45]}>
          <boxGeometry args={[0.05, 0.05, 0.02]} />
          <meshStandardMaterial color="#0c0a1a" />
        </mesh>
        <mesh position={[0.08, 0.52, 0.45]}>
          <boxGeometry args={[0.05, 0.05, 0.02]} />
          <meshStandardMaterial color="#0c0a1a" />
        </mesh>
        {/* 코 */}
        <mesh position={[0, 0.44, 0.46]}>
          <boxGeometry args={[0.06, 0.04, 0.02]} />
          <meshStandardMaterial color="#f472b6" />
        </mesh>
        {/* 4개 다리 */}
        {[
          [-0.22, -0.15],
          [0.22, -0.15],
          [-0.22, 0.15],
          [0.22, 0.15],
        ].map(([dx, dz], i) => (
          <mesh key={i} position={[dx, 0.05, dz]} castShadow>
            <boxGeometry args={[0.12, 0.18, 0.12]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
        ))}
        {/* 등 줄무늬 */}
        <mesh position={[0, 0.42, -0.05]}>
          <boxGeometry args={[0.5, 0.05, 0.04]} />
          <meshStandardMaterial color="#92400e" />
        </mesh>
        <mesh position={[0, 0.42, 0.05]}>
          <boxGeometry args={[0.5, 0.05, 0.04]} />
          <meshStandardMaterial color="#92400e" />
        </mesh>
        {/* 꼬리 — 흔들기 위해 별도 group */}
        <group ref={tailRef} position={[0, 0.32, -0.22]}>
          <mesh position={[0, 0.18, 0]} castShadow>
            <boxGeometry args={[0.1, 0.4, 0.1]} />
            <meshStandardMaterial color="#fef3c7" />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** 벤치 — 캐릭터가 옆에서 앉으면 분위기 살아남. 그냥 시각용. */
export function Bench({ x, z, rotation = 0 }: { x: number; z: number; rotation?: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, rotation, 0]}>
      {/* 좌판 */}
      <mesh position={[0, 0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.1, 0.5]} />
        <meshStandardMaterial color="#7c2d12" />
      </mesh>
      {/* 등받이 */}
      <mesh position={[0, 0.75, -0.22]} castShadow>
        <boxGeometry args={[1.8, 0.6, 0.08]} />
        <meshStandardMaterial color="#7c2d12" />
      </mesh>
      {/* 다리 4개 */}
      {[
        [-0.8, 0.2],
        [0.8, 0.2],
        [-0.8, -0.2],
        [0.8, -0.2],
      ].map(([dx, dz], i) => (
        <mesh key={i} position={[dx, 0.2, dz]} castShadow>
          <boxGeometry args={[0.08, 0.4, 0.08]} />
          <meshStandardMaterial color="#5c1f0a" />
        </mesh>
      ))}
    </group>
  );
}

/** 가로등 — 우주정거장 안쪽에 분위기용. 위쪽에 빛나는 구. */
export function Lamp({ x, z }: { x: number; z: number }) {
  const bulbRef = useRef<Group>(null);
  useFrame((state) => {
    if (bulbRef.current) {
      const t = state.clock.elapsedTime;
      // 살짝 깜빡임 (긴 주기)
      const flicker = 0.92 + Math.sin(t * 1.3 + x) * 0.05 + Math.sin(t * 5.7) * 0.02;
      bulbRef.current.scale.setScalar(flicker);
    }
  });
  return (
    <group position={[x, 0, z]}>
      {/* 기둥 */}
      <mesh position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.08, 2.4, 12]} />
        <meshStandardMaterial color="#1f2937" metalness={0.6} roughness={0.4} />
      </mesh>
      {/* 갈고리 */}
      <mesh position={[0.2, 2.3, 0]} castShadow>
        <boxGeometry args={[0.4, 0.06, 0.06]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      {/* 전구 */}
      <group ref={bulbRef} position={[0.4, 2.2, 0]}>
        <mesh>
          <sphereGeometry args={[0.18, 16, 12]} />
          <meshStandardMaterial
            color="#fde68a"
            emissive="#fde68a"
            emissiveIntensity={1.6}
          />
        </mesh>
        <pointLight color="#fde68a" intensity={0.5} distance={6} />
      </group>
    </group>
  );
}

/** 떠다니는 결정체 — 우주적인 분위기. 위아래로 부유 + 회전. */
export function FloatingCrystal({
  x,
  z,
  y = 2,
  color = '#22d3ee',
}: {
  x: number;
  z: number;
  y?: number;
  color?: string;
}) {
  const ref = useRef<Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ref.current) {
      ref.current.position.y = y + Math.sin(t * 1.2 + x) * 0.3;
      ref.current.rotation.y = t * 0.5;
      ref.current.rotation.x = Math.sin(t * 0.7) * 0.2;
    }
  });
  return (
    <group ref={ref} position={[x, y, z]}>
      <mesh>
        <octahedronGeometry args={[0.3, 0]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.4}
          metalness={0.5}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}
