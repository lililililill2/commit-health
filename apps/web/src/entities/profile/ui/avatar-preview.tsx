'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';

import { createAvatar, loadAvatarAssets, type AvatarAssets } from '../model/avatar-builder';
import type { Avatar } from '../model/avatar-options';

/** Drag-to-turn state kept outside React so the frame loop never re-renders. */
function createTurntable() {
  let angle = 0.5;
  let velocity = 0;
  let dragging = false;
  let lastX = 0;
  return {
    start(x: number) {
      dragging = true;
      lastX = x;
      velocity = 0;
    },
    move(x: number) {
      if (!dragging) return;
      velocity = (x - lastX) * 0.012;
      angle += velocity;
      lastX = x;
    },
    stop() {
      dragging = false;
    },
    /** Advances the spin-down after a drag and returns the current angle. */
    step(reducedMotion: boolean) {
      if (!dragging && !reducedMotion) {
        velocity *= 0.92;
        angle += velocity;
      }
      return angle;
    },
  };
}
type Turntable = ReturnType<typeof createTurntable>;

function Character({
  assets,
  avatar,
  turntable,
}: {
  assets: AvatarAssets;
  avatar: Avatar;
  turntable: Turntable;
}) {
  const group = useRef<Group>(null);
  const character = useMemo(() => createAvatar(assets, avatar), [assets, avatar]);
  const reducedMotion = useMemo(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );
  useEffect(() => () => character.dispose(), [character]);

  useFrame((_, delta) => {
    if (group.current) group.current.rotation.y = turntable.step(reducedMotion);
    character.update(Math.min(delta, 0.05));
  });

  return (
    <group ref={group}>
      <primitive object={character.object} />
    </group>
  );
}

function Framing() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  useEffect(() => {
    const distance = size.width / size.height < 0.9 ? 3.0 : 2.7;
    camera.position.set(0, 0.95, distance);
    camera.lookAt(0, 0.3, 0);
  }, [camera, size.width, size.height]);
  return null;
}

/** Rotatable 3D preview of a character. Drag horizontally to turn it. */
export function AvatarPreview({ avatar, label }: { avatar: Avatar; label: string }) {
  const [assets, setAssets] = useState<AvatarAssets>();
  const [failed, setFailed] = useState(false);
  const [turntable] = useState(createTurntable);

  useEffect(() => {
    let active = true;
    loadAvatarAssets().then(
      (loaded) => active && setAssets(loaded),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      role="img"
      aria-label={label}
      className="relative size-full cursor-grab touch-none active:cursor-grabbing"
      onPointerDown={(event) => {
        turntable.start(event.clientX);
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => turntable.move(event.clientX)}
      onPointerUp={() => turntable.stop()}
      onPointerCancel={() => turntable.stop()}
    >
      {assets && (
        <Canvas shadows camera={{ fov: 28, near: 0.05, far: 20 }} gl={{ alpha: true }}>
          <Framing />
          <hemisphereLight args={[0xffffff, 0xb9b3cc, 1.05]} />
          <directionalLight
            position={[1.2, 2.4, 1.8]}
            intensity={0.9}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.002}
          />
          <mesh rotation-x={-Math.PI / 2} receiveShadow>
            <circleGeometry args={[0.9, 48]} />
            <shadowMaterial opacity={0.14} />
          </mesh>
          <Character assets={assets} avatar={avatar} turntable={turntable} />
        </Canvas>
      )}
      {!assets && (
        <p
          role={failed ? 'alert' : 'status'}
          className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-[#4a5f69]"
        >
          {failed ? '캐릭터를 불러오지 못했어요. 새로고침해 주세요.' : '캐릭터를 불러오는 중…'}
        </p>
      )}
    </div>
  );
}
