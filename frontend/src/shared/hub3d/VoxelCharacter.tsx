/**
 * 보셀(블록형) 캐릭터 — 큐브들로 만든 마인크래프트 스타일 아바타.
 *
 * 좌표계: Y up, 캐릭터 중심이 origin. forward = -Z (Three.js 표준).
 *
 * 동작 모드 (action):
 *   idle      — 가벼운 호흡
 *   walk      — 평소 걷기 (8Hz 트로트)
 *   run       — 빠른 걷기 (12Hz, 살짝 앞으로 기울임)
 *   wave      — 오른팔을 위로 들고 흔들기 (1.5초)
 *   bow       — 허리 숙여 인사 (1.5초)
 *   sit       — 다리 접고 앉기 (토글 — 입력 들어오기 전까지 유지)
 *   surprise  — 양팔 들고 깜짝 (1.5초)
 *
 * 일회성 동작은 부모(Hub3D) 가 actionStartedAt 으로 시간 추적 후 자동 복귀.
 * sit 는 토글이라 시간 추적 없이 유지.
 */
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import type { CharacterAppearance } from '../api/character';

export type CharacterAction = 'idle' | 'walk' | 'run' | 'wave' | 'bow' | 'sit' | 'surprise';

type Props = {
  appearance: CharacterAppearance;
  action: CharacterAction;
  /** wave/bow/surprise 액션이 시작된 시각 (Date.now()). 진행도 계산용. */
  actionStartedAt: number;
};

const ACTION_DURATION_MS: Partial<Record<CharacterAction, number>> = {
  wave: 1500,
  bow: 1500,
  surprise: 1500,
};

export function VoxelCharacter({ appearance, action, actionStartedAt }: Props) {
  const rootRef = useRef<Group>(null);
  const torsoRef = useRef<Group>(null);
  const leftArmRef = useRef<Group>(null);
  const rightArmRef = useRef<Group>(null);
  const leftLegRef = useRef<Group>(null);
  const rightLegRef = useRef<Group>(null);
  const headRef = useRef<Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const lLeg = leftLegRef.current;
    const rLeg = rightLegRef.current;
    const lArm = leftArmRef.current;
    const rArm = rightArmRef.current;
    const head = headRef.current;
    const torso = torsoRef.current;
    const root = rootRef.current;
    if (!lLeg || !rLeg || !lArm || !rArm || !head || !torso || !root) return;

    // 기본값 — 매 프레임 모든 회전/위치를 0 으로 리셋한 뒤 액션별 덮어쓰기.
    lLeg.rotation.x = 0;
    rLeg.rotation.x = 0;
    lArm.rotation.x = 0;
    rArm.rotation.x = 0;
    lArm.rotation.z = 0;
    rArm.rotation.z = 0;
    head.rotation.x = 0;
    torso.rotation.x = 0;
    torso.rotation.z = 0;
    root.position.y = 0;

    // === 걷기 / 뛰기 — 다리 + 팔 대칭 흔들기 ===
    if (action === 'walk' || action === 'run') {
      const freq = action === 'run' ? 12 : 8;
      const amp = action === 'run' ? 1.0 : 0.7;
      const swing = Math.sin(t * freq) * amp;
      lLeg.rotation.x = swing;
      rLeg.rotation.x = -swing;
      lArm.rotation.x = -swing * 0.7;
      rArm.rotation.x = swing * 0.7;
      if (action === 'run') torso.rotation.x = 0.12; // 살짝 앞으로 기울임
      return;
    }

    // === 정지(idle) — 가벼운 호흡 ===
    if (action === 'idle') {
      const breath = Math.sin(t * 1.5) * 0.05;
      lArm.rotation.x = breath;
      rArm.rotation.x = breath;
      return;
    }

    // === 손 흔들기(wave) — 오른팔 위로 + 좌우 흔들기 ===
    if (action === 'wave') {
      const elapsed = (Date.now() - actionStartedAt) / 1000;
      const total = ACTION_DURATION_MS.wave! / 1000;
      const k = Math.min(1, elapsed / 0.25); // 0.25초 동안 손을 올림
      const wave = Math.sin(elapsed * 10) * 0.4 * (elapsed < total - 0.25 ? 1 : Math.max(0, (total - elapsed) / 0.25));
      // 오른팔: 어깨 회전 (X 축: -2.4 rad = 위) + Z 축으로 살짝 좌우.
      rArm.rotation.x = -2.4 * k;
      rArm.rotation.z = wave;
      // 왼팔 가벼운 호흡
      lArm.rotation.x = Math.sin(t * 1.5) * 0.05;
      return;
    }

    // === 인사(bow) — 허리 숙임 + 머리 살짝 더 ===
    if (action === 'bow') {
      const elapsed = (Date.now() - actionStartedAt) / 1000;
      const total = ACTION_DURATION_MS.bow! / 1000;
      // 0~0.4 동안 숙임 → 0.4~total-0.4 유지 → 마지막 0.4 복귀
      let progress: number;
      if (elapsed < 0.4) progress = elapsed / 0.4;
      else if (elapsed > total - 0.4) progress = Math.max(0, (total - elapsed) / 0.4);
      else progress = 1;
      torso.rotation.x = 0.7 * progress;
      head.rotation.x = 0.3 * progress;
      // 팔도 자연스럽게 앞으로
      lArm.rotation.x = 0.3 * progress;
      rArm.rotation.x = 0.3 * progress;
      return;
    }

    // === 앉기(sit) — 다리 접고 엉덩이 낮춤 ===
    if (action === 'sit') {
      lLeg.rotation.x = 1.5;
      rLeg.rotation.x = 1.5;
      root.position.y = -0.55; // 엉덩이가 바닥에 닿도록 전체 내림
      // 팔은 무릎 위에 자연스럽게
      lArm.rotation.x = 0.5;
      rArm.rotation.x = 0.5;
      return;
    }

    // === 깜짝(surprise) — 양팔 머리 위로 + 가벼운 들썩 ===
    if (action === 'surprise') {
      const elapsed = (Date.now() - actionStartedAt) / 1000;
      const total = ACTION_DURATION_MS.surprise! / 1000;
      const k = Math.min(1, elapsed / 0.2);
      const bounce = Math.sin(elapsed * 14) * 0.08 * (elapsed < total - 0.2 ? 1 : 0);
      lArm.rotation.x = -2.5 * k;
      rArm.rotation.x = -2.5 * k;
      root.position.y = Math.max(0, bounce);
      return;
    }
  });

  return (
    <group ref={rootRef}>
      {/* === 머리 === */}
      <group ref={headRef} position={[0, 1.55, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.55, 0.55, 0.55]} />
          <meshStandardMaterial color={appearance.skin_color} />
        </mesh>

        {/* 머리카락 (short/long/cap) */}
        {appearance.hair_style === 'short' && (
          <mesh position={[0, 0.3, 0]} castShadow>
            <boxGeometry args={[0.58, 0.18, 0.58]} />
            <meshStandardMaterial color={appearance.hair_color} />
          </mesh>
        )}
        {appearance.hair_style === 'long' && (
          <>
            <mesh position={[0, 0.3, 0]} castShadow>
              <boxGeometry args={[0.58, 0.18, 0.58]} />
              <meshStandardMaterial color={appearance.hair_color} />
            </mesh>
            <mesh position={[0, -0.1, -0.18]} castShadow>
              <boxGeometry args={[0.56, 0.45, 0.16]} />
              <meshStandardMaterial color={appearance.hair_color} />
            </mesh>
          </>
        )}
        {appearance.hair_style === 'cap' && (
          <mesh position={[0, 0.35, 0.05]} castShadow>
            <boxGeometry args={[0.6, 0.22, 0.62]} />
            <meshStandardMaterial color={appearance.hair_color} />
          </mesh>
        )}

        {/* 액세서리 */}
        {appearance.accessory === 'wizard' && (
          <mesh position={[0, 0.6, 0]} castShadow>
            <coneGeometry args={[0.35, 0.7, 6]} />
            <meshStandardMaterial color="#a855f7" />
          </mesh>
        )}
        {appearance.accessory === 'crown' && (
          <group position={[0, 0.45, 0]}>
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

        {/* 눈 */}
        <mesh position={[-0.12, 0.05, 0.28]}>
          <boxGeometry args={[0.08, 0.08, 0.02]} />
          <meshStandardMaterial color="#0c0a1a" />
        </mesh>
        <mesh position={[0.12, 0.05, 0.28]}>
          <boxGeometry args={[0.08, 0.08, 0.02]} />
          <meshStandardMaterial color="#0c0a1a" />
        </mesh>
      </group>

      {/* === 몸통 === */}
      <group ref={torsoRef} position={[0, 1.0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.55, 0.6, 0.3]} />
          <meshStandardMaterial color={appearance.top_color} />
        </mesh>
      </group>

      {/* === 팔 === */}
      <group ref={leftArmRef} position={[-0.4, 1.25, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.2, 0.6, 0.2]} />
          <meshStandardMaterial color={appearance.top_color} />
        </mesh>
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

      {/* === 다리 === */}
      <group ref={leftLegRef} position={[-0.15, 0.65, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.22, 0.62, 0.25]} />
          <meshStandardMaterial color={appearance.bottom_color} />
        </mesh>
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
