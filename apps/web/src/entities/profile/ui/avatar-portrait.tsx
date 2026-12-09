'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';

import { createAvatar, loadAvatarAssets, type AvatarAssets } from '../model/avatar-builder';
import type { Avatar } from '../model/avatar-options';

function Bust({ assets, avatar }: { assets: AvatarAssets; avatar: Avatar }) {
  const character = useMemo(() => createAvatar(assets, avatar), [assets, avatar]);
  const reducedMotion = useMemo(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );
  useEffect(() => () => character.dispose(), [character]);
  useFrame((_, delta) => {
    if (!reducedMotion) character.update(Math.min(delta, 0.05));
  });
  return <primitive object={character.object} rotation-y={0.35} />;
}

function Framing() {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.position.set(0.05, 0.48, 1.75);
    camera.lookAt(0, 0.36, 0);
  }, [camera]);
  return null;
}

/** Head-and-shoulders view of a character that idles in place, for dialogue boxes. */
export function AvatarPortrait({ avatar, className }: { avatar: Avatar; className?: string }) {
  const [assets, setAssets] = useState<AvatarAssets>();

  useEffect(() => {
    let active = true;
    // Without the model the dialogue still works; the frame simply stays empty.
    loadAvatarAssets().then(
      (loaded) => active && setAssets(loaded),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <div aria-hidden="true" className={className}>
      {assets && (
        <Canvas camera={{ fov: 26, near: 0.05, far: 20 }} gl={{ alpha: true }} dpr={[1, 2]}>
          <Framing />
          <hemisphereLight args={[0xffffff, 0xb9b3cc, 1.1]} />
          <directionalLight position={[1.2, 2.4, 1.8]} intensity={0.9} />
          <Bust assets={assets} avatar={avatar} />
        </Canvas>
      )}
    </div>
  );
}
