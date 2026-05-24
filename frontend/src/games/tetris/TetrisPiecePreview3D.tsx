/**
 * 테트리스 NEXT / HOLD 박스용 3D 미리보기.
 *
 * 기존: 2D 격자 그림. 새: React Three Fiber 로 회전하는 3D 블록 큐브 더미.
 * 데스크탑/모바일 모두 부드럽게 — Canvas 는 작아서 GPU 부담 적음.
 *
 * 사용성:
 *   <TetrisPiecePreview3D type="T" size={88} />
 *
 * type=null 이면 빈 상자.
 */
import { Canvas, useFrame } from '@react-three/fiber';
import { useRef, useMemo, Suspense } from 'react';
import type { Mesh, Group } from 'three';
import { PIECES } from './pieces';
import type { TetrominoType } from './types';

type Props = {
  type: TetrominoType | null;
  /** 정사각형 px (Canvas 폭=높이). */
  size: number;
  /** 회전 속도 — 0 으로 두면 정지 (HOLD used 상태 등). */
  spinSpeed?: number;
};

/** 4x4 셀 중 채워진 좌표만 추출 — 첫 rotation 기준 (가장 일반적인 모양). */
function piecePoints(type: TetrominoType): { x: number; y: number }[] {
  const shape = PIECES[type].shapes[0];
  const pts: { x: number; y: number }[] = [];
  for (let y = 0; y < shape.length; y++) {
    for (let x = 0; x < shape[y].length; x++) {
      if (shape[y][x]) pts.push({ x, y });
    }
  }
  return pts;
}

function bounds(pts: { x: number; y: number }[]): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

function PieceMesh({ type, spinSpeed }: { type: TetrominoType; spinSpeed: number }) {
  const groupRef = useRef<Group>(null!);
  const color = PIECES[type].color;
  const pts = useMemo(() => piecePoints(type), [type]);
  const b = useMemo(() => bounds(pts), [pts]);
  const cx = (b.minX + b.maxX) / 2;
  const cy = (b.minY + b.maxY) / 2;

  useFrame((_, delta) => {
    if (groupRef.current && spinSpeed !== 0) {
      groupRef.current.rotation.y += delta * spinSpeed;
      // 부드러운 가벼운 위아래 (조명 변화 + 살아있는 느낌)
      groupRef.current.rotation.x = Math.sin(Date.now() / 1200) * 0.15;
    }
  });

  return (
    <group ref={groupRef}>
      {pts.map((p, i) => (
        <Cube key={i} x={p.x - cx} y={cy - p.y} color={color} />
      ))}
    </group>
  );
}

function Cube({ x, y, color }: { x: number; y: number; color: string }) {
  const meshRef = useRef<Mesh>(null!);
  return (
    <mesh ref={meshRef} position={[x * 1.05, y * 1.05, 0]} castShadow receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        color={color}
        roughness={0.35}
        metalness={0.15}
        emissive={color}
        emissiveIntensity={0.18}
      />
    </mesh>
  );
}

export function TetrisPiecePreview3D({ type, size, spinSpeed = 0.6 }: Props) {
  if (!type) {
    return (
      <div
        style={{
          width: size,
          height: size,
          background: 'rgba(0,0,0,0.25)',
          border: '1px dashed var(--color-hairline)',
          borderRadius: 6,
        }}
      />
    );
  }
  return (
    <div
      style={{
        width: size,
        height: size,
        background:
          'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.05), rgba(0,0,0,0.4))',
        border: '1px solid var(--color-hairline)',
        borderRadius: 6,
        overflow: 'hidden',
      }}
    >
      <Suspense fallback={null}>
        <Canvas
          camera={{ position: [0, 0, 6], fov: 38 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
          style={{ width: '100%', height: '100%' }}
        >
          <ambientLight intensity={0.55} />
          <directionalLight position={[3, 4, 5]} intensity={0.9} />
          <directionalLight position={[-2, -1, -3]} intensity={0.25} color="#a78bfa" />
          <PieceMesh type={type} spinSpeed={spinSpeed} />
        </Canvas>
      </Suspense>
    </div>
  );
}
