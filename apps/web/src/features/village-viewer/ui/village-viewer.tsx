'use client';

import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Object3D, PerspectiveCamera } from 'three';

import { createAvatar, loadAvatarAssets, type Avatar, type AvatarAssets } from '@/entities/profile';
import { cn } from '@/shared/lib';

import { layHouses, type House } from '../model/village-layout';
import { createVillageRuntime, isWalkKey, type VillageRuntime } from '../model/village-runtime';
import { buildVillage, loadTown } from '../model/village-scene';
import { VillageMap } from './village-map';

export interface VillagePerson {
  nickname: string;
  avatar: Avatar;
}

const HAZE = '#d6ebe6';
/** Sharpness steps, best first; a slow computer moves down until walking is smooth. */
const SHARPNESS = [1.25, 1, 0.8, 0.65] as const;

function VillageWorld({
  runtime,
  town,
  assets,
  houses,
  people,
  avatar,
  startAt,
  onHoverHouse,
}: {
  runtime: VillageRuntime;
  town: Object3D;
  assets: AvatarAssets;
  houses: readonly House[];
  people: readonly VillagePerson[];
  avatar: Avatar;
  startAt: number;
  onHoverHouse: (hovered: boolean) => void;
}) {
  const stage = useThree((state) => state.scene);
  const setDpr = useThree((state) => state.setDpr);
  const sharpness = useRef(0);
  const shadowsDue = useRef(false);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  useEffect(() => {
    const village = buildVillage(town, houses);
    const neighbours = people.map((person) => createAvatar(assets, person.avatar));
    stage.add(village.root, ...neighbours.map((neighbour) => neighbour.object));
    runtime.setScene(village, houses);
    runtime.setHosts(neighbours);
    shadowsDue.current = true;
    return () => {
      runtime.setHosts([]);
      runtime.setScene(null, []);
      for (const neighbour of neighbours) neighbour.dispose();
      village.dispose();
    };
  }, [runtime, stage, town, assets, houses, people]);
  useEffect(() => {
    const me = createAvatar(assets, avatar);
    stage.add(me.object);
    runtime.setMe(me);
    return () => {
      runtime.setMe(null);
      me.dispose();
    };
  }, [runtime, stage, assets, avatar]);
  useEffect(() => {
    if (startAt >= 0) runtime.startAt(startAt);
    else if (still) runtime.skipArrival();
  }, [runtime, startAt, still]);

  useFrame((state, delta) => {
    // Nothing that casts a shadow moves, so the shadows are drawn once.
    if (shadowsDue.current) {
      shadowsDue.current = false;
      state.gl.shadowMap.autoUpdate = false;
      state.gl.shadowMap.needsUpdate = true;
    }
    runtime.frame(
      state.camera as PerspectiveCamera,
      delta,
      state.size.width,
      state.size.height,
      still,
    );
    if (runtime.struggling(delta) && sharpness.current < SHARPNESS.length - 1)
      setDpr(Math.min(window.devicePixelRatio, SHARPNESS[++sharpness.current]));
  });

  return (
    <>
      <fog attach="fog" args={[HAZE, 40, 190]} />
      <hemisphereLight args={[0xf4fbff, 0xc4d9a4, 1.9]} />
      <directionalLight
        color={0xffe9c4}
        intensity={2.1}
        position={[22, 40, 26]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.05}
        shadow-camera-left={-42}
        shadow-camera-right={42}
        shadow-camera-top={42}
        shadow-camera-bottom={-42}
        shadow-camera-near={1}
        shadow-camera-far={110}
      />
      {/* Invisible shapes to click: the meadow to walk there, a house to go to its door. */}
      <mesh
        visible={false}
        rotation-x={-Math.PI / 2}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          if (event.delta <= 6) runtime.walkTo({ x: event.point.x, z: event.point.z });
        }}
      >
        <planeGeometry args={[110, 110]} />
      </mesh>
      {houses.map((house, i) => (
        <mesh
          key={i}
          visible={false}
          position={[house.center.x, 1.6, house.center.z]}
          rotation-y={house.rotation}
          onClick={(event: ThreeEvent<MouseEvent>) => {
            event.stopPropagation();
            if (event.delta <= 6) runtime.visit(i);
          }}
          onPointerOver={(event: ThreeEvent<PointerEvent>) => {
            event.stopPropagation();
            onHoverHouse(true);
          }}
          onPointerOut={() => onHoverHouse(false)}
        >
          <boxGeometry args={[house.width, 3.2, house.depth]} />
        </mesh>
      ))}
    </>
  );
}

class VillageErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** The village in the woods: the user's own character walks between the neighbours' houses. */
export function VillageViewer({
  people,
  avatar,
  startAt = -1,
  underMap,
  open,
  onNear,
  onOpen,
  onWalk,
}: {
  /** Keep the array stable; a new one builds the village again. */
  people: readonly VillagePerson[];
  avatar: Avatar;
  /** House to start in front of, when coming back out of it. */
  startAt?: number;
  /** Shown below the map. */
  underMap?: ReactNode;
  /** House whose panel is open. */
  open: number | null;
  /** The house whose door the user stands at, or -1. */
  onNear: (index: number) => void;
  onOpen: (index: number) => void;
  /** A walking key was pressed; the open panel closes. */
  onWalk: () => void;
}) {
  const [runtime] = useState(createVillageRuntime);
  const [loaded, setLoaded] = useState<{ town: Object3D; assets: AvatarAssets }>();
  const [failed, setFailed] = useState(false);
  const [near, setNear] = useState(-1);
  const [overHouse, setOverHouse] = useState(false);
  const setMarker = useCallback(
    (element: SVGElement | null) => runtime.setMarker(element),
    [runtime],
  );
  const houses = useMemo(() => layHouses(people.map((person) => person.nickname)), [people]);

  useEffect(() => {
    let active = true;
    Promise.all([loadTown(), loadAvatarAssets()]).then(
      ([town, assets]) => active && setLoaded({ town, assets }),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    runtime.listen({
      near: (index) => {
        setNear(index);
        onNear(index);
      },
      arrive: onOpen,
    });
  }, [runtime, onNear, onOpen]);
  useEffect(() => runtime.look(open), [runtime, open]);
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Shift') runtime.run(true);
      if (isWalkKey(event.code)) {
        event.preventDefault();
        runtime.press(event.code);
        if (!event.repeat) onWalk();
        return;
      }
      // A focused button or link handles its own Enter and Space.
      if ((event.target as HTMLElement).closest('button, a, [role=button]')) return;
      if ((event.code === 'Enter' || event.code === 'Space') && near >= 0 && open === null) {
        event.preventDefault();
        onOpen(near);
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.key === 'Shift') runtime.run(false);
      else runtime.release(event.code);
    };
    const stop = () => {
      runtime.release();
      runtime.run(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', stop);
    };
  }, [runtime, near, open, onOpen, onWalk]);

  const problem = (
    <p
      role="alert"
      className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-[#4a5f69]"
    >
      마을을 불러오지 못했어요. 새로고침하거나 다른 브라우저에서 열어 주세요.
    </p>
  );
  if (failed) return problem;

  return (
    <div className={cn('relative size-full touch-none select-none', overHouse && 'cursor-pointer')}>
      {loaded ? (
        <VillageErrorBoundary fallback={problem}>
          <Canvas
            shadows
            flat
            dpr={[0.65, SHARPNESS[0]]}
            gl={{ alpha: true, antialias: true }}
            camera={{ fov: 42, near: 0.5, far: 170, position: [0, 24, 30] }}
            aria-label="이웃 마을. 방향키로 걷고 Shift로 달려요. 집 앞에서 엔터를 누르면 이웃을 볼 수 있어요."
          >
            <VillageWorld
              runtime={runtime}
              town={loaded.town}
              assets={loaded.assets}
              houses={houses}
              people={people}
              avatar={avatar}
              startAt={startAt}
              onHoverHouse={setOverHouse}
            />
          </Canvas>
        </VillageErrorBoundary>
      ) : (
        <p
          role="status"
          className="absolute inset-0 grid place-items-center text-sm text-[#4a5f69]"
        >
          마을로 가는 중…
        </p>
      )}
      {people.map((person, i) => (
        <div
          key={person.nickname}
          ref={(element) => runtime.setLabel(i, element)}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 opacity-0 transition-opacity duration-200"
        >
          <span
            className={cn(
              'block rounded-full px-3 py-1 text-[13px] font-bold whitespace-nowrap shadow-[0_2px_10px_rgb(31_51_71/0.16)] transition-colors',
              near === i ? 'bg-[#397ea9] text-white' : 'bg-white/94 text-[#397ea9]',
            )}
          >
            {person.nickname}
          </span>
        </div>
      ))}
      {loaded && open === null && (
        <div className="absolute top-5 right-5 flex w-52 flex-col gap-3 sm:top-7 sm:right-8">
          <VillageMap
            houses={houses}
            names={people.map((person) => person.nickname)}
            near={near}
            onMarker={setMarker}
            onVisit={(index) => runtime.visit(index)}
          />
          {underMap}
        </div>
      )}
    </div>
  );
}
