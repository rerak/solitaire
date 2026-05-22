/**
 * 보셀(블록형) 캐릭터 — 큐브 9개로 만든 마인크래프트 스타일 아바타.
 *
 * 좌표계: Y up, 캐릭터 중심이 origin. forward = -Z (Three.js 표준).
 * 걷기 애니메이션은 부모 (Hub3DScene) 가 walking prop 으로 신호, 본 컴포넌트는
 * useFrame 으로 팔/다리 회전.
 *
 * 색은 props 로 받음 — DB 의 CharacterAppearance 와 그대로 매핑.
 */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import type { CharacterAppearance } from '../api/character';

type Props = {
  appearance: CharacterAppearance;
  walking: boolean;
};

export function VoxelCharacter({ appearance, walking }: Props) {
  const leftArmRef = useRef<Group>(null);
  const rightArmRef = useRef<Group>(null);
  const leftLegRef = useRef<Group>(null);
  const rightLegRef = useRef<Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (walking) {
      // 8Hz 주기 — 팔/다리 대칭 흔들기 (좌우 반대)
      const swing = Math.sin(t * 8) * 0.7;
      if (leftLegRef.current) leftLegRef.current.rotation.x = swing;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -swing;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -swing * 0.7;
      if (rightArmRef.current) rightArmRef.current.rotation.x = swing * 0.7;
    } else {
      // 가벼운 idle 호흡 — 아주 작게 위아래
      const breath = Math.sin(t * 1.5) * 0.05;
      if (leftLegRef.current) leftLegRef.current.rotation.x = 0;
      if (rightLegRef.current) rightLegRef.current.rotation.x = 0;
      if (leftArmRef.current) leftArmRef.current.rotation.x = breath;
      if (rightArmRef.current) rightArmRef.current.rotation.x = breath;
    }
  });

  return (
    <group>
      {/* === 머리 (y 1.55) === */}
      <mesh position={[0, 1.55, 0]} castShadow>
        <boxGeometry args={[0.55, 0.55, 0.55]} />
        <meshStandardMaterial color={appearance.skin_color} />
      </mesh>

      {/* 머리카락 — 머리 위에 얇은 큐브 (short/long/cap) */}
      {appearance.hair_style === 'short' && (
        <mesh position={[0, 1.85, 0]} castShadow>
          <boxGeometry args={[0.58, 0.18, 0.58]} />
          <meshStandardMaterial color={appearance.hair_color} />
        </mesh>
      )}
      {appearance.hair_style === 'long' && (
        <>
          <mesh position={[0, 1.85, 0]} castShadow>
            <boxGeometry args={[0.58, 0.18, 0.58]} />
            <meshStandardMaterial color={appearance.hair_color} />
          </mesh>
          <mesh position={[0, 1.45, -0.18]} castShadow>
            <boxGeometry args={[0.56, 0.45, 0.16]} />
            <meshStandardMaterial color={appearance.hair_color} />
          </mesh>
        </>
      )}
      {appearance.hair_style === 'cap' && (
        <mesh position={[0, 1.9, 0.05]} castShadow>
          <boxGeometry args={[0.6, 0.22, 0.62]} />
          <meshStandardMaterial color={appearance.hair_color} />
        </mesh>
      )}

      {/* 액세서리 — 마법사 모자 (wizard) / 왕관 (crown) */}
      {appearance.accessory === 'wizard' && (
        <mesh position={[0, 2.15, 0]} castShadow>
          <coneGeometry args={[0.35, 0.7, 6]} />
          <meshStandardMaterial color="#a855f7" />
        </mesh>
      )}
      {appearance.accessory === 'crown' && (
        <group position={[0, 2.0, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.62, 0.16, 0.62]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.3} />
          </mesh>
          {[0, 1, 2, 3].map((i) => {
            const angle = (i * Math.PI) / 2;
            return (
              <mesh
                key={i}
                position={[Math.cos(angle) * 0.27, 0.16, Math.sin(angle) * 0.27]}
                castShadow
              >
                <boxGeometry args={[0.1, 0.18, 0.1]} />
                <meshStandardMaterial color="#fbbf24" metalness={0.6} roughness={0.3} />
              </mesh>
            );
          })}
        </group>
      )}

      {/* 눈 — 머리 앞면 (z+) */}
      <mesh position={[-0.12, 1.6, 0.28]}>
        <boxGeometry args={[0.08, 0.08, 0.02]} />
        <meshStandardMaterial color="#0c0a1a" />
      </mesh>
      <mesh position={[0.12, 1.6, 0.28]}>
        <boxGeometry args={[0.08, 0.08, 0.02]} />
        <meshStandardMaterial color="#0c0a1a" />
      </mesh>

      {/* === 몸통 (상의) === */}
      <mesh position={[0, 1.0, 0]} castShadow>
        <boxGeometry args={[0.55, 0.6, 0.3]} />
        <meshStandardMaterial color={appearance.top_color} />
      </mesh>

      {/* === 팔 (어깨에서 회전) === */}
      <group ref={leftArmRef} position={[-0.4, 1.25, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.2, 0.6, 0.2]} />
          <meshStandardMaterial color={appearance.top_color} />
        </mesh>
        {/* 손 */}
        <mesh position={[0, -0.65, 0]} castShadow>
          <boxGeometry args={[0.2, 0.18, 0.2]} />
          <meshStandardMaterial color={appearance.skin_color} />
        </mesh>
      </group>
      <group ref={rightArmRef} position={[0.4, 1.25, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.2, 0.6, 0.2]} />
          <meshStandardMaterial color={appearance.top_color} />
        </mesh>
        <mesh position={[0, -0.65, 0]} castShadow>
          <boxGeometry args={[0.2, 0.18, 0.2]} />
          <meshStandardMaterial color={appearance.skin_color} />
        </mesh>
      </group>

      {/* === 다리 (엉덩이에서 회전) === */}
      <group ref={leftLegRef} position={[-0.15, 0.65, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.22, 0.62, 0.25]} />
          <meshStandardMaterial color={appearance.bottom_color} />
        </mesh>
        {/* 신발 */}
        <mesh position={[0, -0.7, 0.03]} castShadow>
          <boxGeometry args={[0.24, 0.14, 0.32]} />
          <meshStandardMaterial color="#1a1a1a" />
        </mesh>
      </group>
      <group ref={rightLegRef} position={[0.15, 0.65, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.22, 0.62, 0.25]} />
          <meshStandardMaterial color={appearance.bottom_color} />
        </mesh>
        <mesh position={[0, -0.7, 0.03]} castShadow>
          <boxGeometry args={[0.24, 0.14, 0.32]} />
          <meshStandardMaterial color="#1a1a1a" />
        </mesh>
      </group>
    </group>
  );
}
