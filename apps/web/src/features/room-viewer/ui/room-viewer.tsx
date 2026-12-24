'use client';

import { OrbitControls, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import Image from 'next/image';
import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';

import { createAvatar, loadAvatarAssets, type Avatar, type AvatarAssets } from '@/entities/profile';
import type { RoomDesign } from '@/entities/room-design';
import { cn } from '@/shared/lib';
import type { PerspectiveCamera, Vector3 } from 'three';

import {
  ROOM_CAMERA,
  ROOM_ITEMS,
  ROOM_MODEL_URL,
  type RoomItemKey,
  type RoomItemStatus,
} from '../model/room-config';
import { loadPieces } from '../model/room-pieces';
import { CLEAR_AIR } from '../model/room-world';
import {
  createRoomRuntime,
  isShown,
  itemKeyOf,
  type RoomLayer,
  type RoomRuntime,
  type RoomShowcase,
  type ViewShift,
} from '../model/room-runtime';

type Statuses = Partial<Record<RoomItemKey, RoomItemStatus>>;

/** The room's own look. */
const PLAIN: RoomDesign = {};

function RoomScene({
  runtime,
  focused,
  sitting,
  statuses,
  avatar,
  showcase,
  design = PLAIN,
  viewShift,
  onHoverChange,
  onSelect,
  onCharacterSelect,
  onCharacterHover,
  onHit,
  onReady,
}: {
  runtime: RoomRuntime;
  focused: RoomItemKey | null;
  sitting: boolean;
  statuses: Statuses;
  avatar?: Avatar;
  showcase: RoomShowcase | null;
  design?: RoomDesign;
  viewShift: ViewShift | null;
  onHoverChange: (key: RoomItemKey | null) => void;
  onSelect: (key: RoomItemKey) => void;
  onCharacterSelect?: () => void;
  onCharacterHover: (hovered: boolean) => void;
  /** Every pointer move that lands on the room or the character. */
  onHit: (target: 'room' | 'character') => void;
  onReady: () => void;
}) {
  const { scene } = useGLTF(ROOM_MODEL_URL);
  const gl = useThree((state) => state.gl);
  const stage = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const controls = useThree((state) => state.controls) as unknown as {
    target: Vector3;
  } | null;
  const [avatarAssets, setAvatarAssets] = useState<AvatarAssets>();
  const reducedMotion = useMemo(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  useEffect(() => {
    runtime.attachRoom(scene);
    onReady();
  }, [runtime, scene, onReady]);
  useEffect(() => {
    let active = true;
    // The look before stays until every model of the new one is ready.
    loadPieces(design).then(async (pieces) => {
      if (active) await runtime.warm(stage, camera, pieces, reducedMotion).catch(() => undefined);
      if (active) runtime.dress(scene, stage, pieces, reducedMotion);
    });
    return () => {
      active = false;
    };
  }, [runtime, scene, stage, camera, design, reducedMotion]);
  // The loaded room is shared between my room and a friend's, so it is left undressed.
  useEffect(
    () => () => runtime.dress(scene, stage, {}, reducedMotion),
    [runtime, scene, stage, reducedMotion],
  );
  useEffect(() => runtime.shiftView(viewShift), [runtime, viewShift]);
  useEffect(() => runtime.setRenderer(gl), [runtime, gl]);
  useEffect(() => runtime.setControls(controls), [runtime, controls]);
  useEffect(() => runtime.focus(focused, camera as PerspectiveCamera), [runtime, focused, camera]);
  useEffect(() => runtime.sit(sitting ? focused : null), [runtime, sitting, focused]);
  // Compared by value: the stage passes a new object on every render.
  const clearKey = showcase ? showcase.clear.join(',') : null;
  const closeUp = Boolean(showcase?.closeUp);
  useEffect(() => {
    runtime.showcase(
      clearKey === null
        ? null
        : { clear: clearKey.split(',').filter(Boolean) as RoomLayer[], closeUp },
    );
    if (clearKey !== null && runtime.hover(null)) onHoverChange(null);
  }, [runtime, clearKey, closeUp, onHoverChange]);
  useEffect(
    () => runtime.resize(size.width, size.height, camera),
    [runtime, camera, size.width, size.height],
  );
  useEffect(() => {
    let active = true;
    // The room still works without the character if its models fail to load.
    loadAvatarAssets()
      .then((assets) => active && setAvatarAssets(assets))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);
  const character = useMemo(
    () => (avatarAssets && avatar ? createAvatar(avatarAssets, avatar) : null),
    [avatarAssets, avatar],
  );
  useEffect(() => {
    runtime.setCharacter(character);
    return () => {
      runtime.setCharacter(null);
      character?.dispose();
    };
  }, [runtime, character]);

  // Runs before R3F renders the frame, so the camera and walls are already updated.
  useFrame((state, delta) => {
    runtime.frame(state.camera, delta, statuses, reducedMotion);
  });

  const hitKey = (event: ThreeEvent<PointerEvent | MouseEvent>) => {
    const hit = event.intersections.find((intersection) => isShown(intersection.object));
    return hit ? itemKeyOf(hit.object) : null;
  };

  return (
    <>
      <fog attach="fog" args={[...CLEAR_AIR]} />
      <hemisphereLight args={[0xfffaf3, 0xe2d8ca, 1.9]} />
      <directionalLight color={0xf3f7ff} intensity={0.7} position={[-8, 10, -9]} />
      <directionalLight
        color={0xfff0dc}
        intensity={2.2}
        position={[7, 14, 9]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={1}
        shadow-camera-far={45}
      />
      <primitive
        object={scene}
        onPointerMove={(event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          onHit('room');
          const key = hitKey(event);
          if (runtime.hover(key)) onHoverChange(key);
        }}
        onPointerOut={() => {
          if (runtime.hover(null)) onHoverChange(null);
        }}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          // A drag that turned the room is not a click.
          if (event.delta > 6 || runtime.browsing) return;
          const key = hitKey(event);
          if (key) onSelect(key);
        }}
      />
      {character && (
        <primitive
          object={character.object}
          onPointerMove={(event: ThreeEvent<PointerEvent>) => {
            if (!onCharacterSelect || runtime.browsing) return;
            // The character stands in front of the room: hovering it is not hovering an object.
            event.stopPropagation();
            onHit('character');
            if (runtime.hover(null)) onHoverChange(null);
            onCharacterHover(true);
          }}
          onPointerOut={() => onCharacterHover(false)}
          onClick={(event: ThreeEvent<MouseEvent>) => {
            if (!onCharacterSelect || event.delta > 6 || runtime.browsing) return;
            event.stopPropagation();
            onCharacterSelect();
          }}
        />
      )}
    </>
  );
}

class RoomErrorBoundary extends Component<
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

const POLAR = Math.acos(ROOM_CAMERA.direction[1] / Math.hypot(...ROOM_CAMERA.direction));

const ignoreSelect = () => undefined;

/** The 3D room: an object for each of today's records; hover shows a tooltip, click selects. */
export function RoomViewer({
  focused = null,
  sitting = false,
  onFocusAmount,
  statuses,
  avatar,
  showcase = null,
  design,
  viewShift = null,
  onSelect,
  onRotate,
  onCharacterSelect,
  characterTag = null,
  onCharacterTagGone,
  characterHint,
  label = '내 방. 드래그해서 돌리고, 이름표가 붙은 물건을 누르면 기록해요.',
}: {
  /** Record object the camera zooms toward while its panel is open. */
  focused?: RoomItemKey | null;
  /** Sits the character on the focused object (the meditation cushion). */
  sitting?: boolean;
  /** Each frame while the camera moves: 0 = whole room, 1 = fully focused. */
  onFocusAmount?: (amount: number) => void;
  statuses: Statuses;
  avatar?: Avatar;
  /** Shop preview: which parts stay clear, and whether to face the character up close. */
  showcase?: RoomShowcase | null;
  /** Shop designs the room wears; memoize it, since a new object dresses the room again. */
  design?: RoomDesign;
  /** How far a panel beside the room pushes the view aside; keep the function stable. */
  viewShift?: ViewShift | null;
  /** Omitted for a friend's room: objects only show whether they are done and cannot be opened. */
  onSelect?: (key: RoomItemKey) => void;
  /** Pressing the character; omitted where it cannot be talked to. */
  onCharacterSelect?: () => void;
  /** Name tag above the character's head, like the record objects'; a check once done today. */
  characterTag?: { title: string; done: boolean; locked?: boolean } | null;
  /** Called once a done tag's check has dropped away. */
  onCharacterTagGone?: () => void;
  /** Tooltip while hovering the character: what pressing it does. */
  characterHint?: { title: string; text: string };
  /** Accessible name of the canvas. */
  label?: string;
  /** While the user drags the room around: how far it just turned, in radians (always positive). */
  onRotate?: (radians: number) => void;
}) {
  const [runtime] = useState(createRoomRuntime);
  const [hovered, setHovered] = useState<RoomItemKey | null>(null);
  const [characterHovered, setCharacterHovered] = useState(false);
  const [ready, setReady] = useState(false);
  const tooltip = useRef<HTMLDivElement>(null);
  // R3F can skip onPointerOut when the hovered meshes overlap, which left the tooltip on screen,
  // so each move also checks what it really landed on.
  const hit = useRef<'room' | 'character' | null>(null);
  const settleHover = () => {
    if (hit.current !== 'character') setCharacterHovered(false);
    if (hit.current === null && runtime.hover(null)) setHovered(null);
  };
  const markReady = useMemo(() => () => setReady(true), []);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  // Azimuth at the last change of the current drag; null when the user is not dragging, so
  // damping after release and camera moves from the focus animation are not counted.
  const dragAzimuth = useRef<number | null>(null);
  useEffect(() => {
    runtime.onFocusAmount(onFocusAmount ?? null);
    return () => runtime.onFocusAmount(null);
  }, [runtime, onFocusAmount]);

  return (
    <div
      className={cn(
        'relative size-full',
        (hovered && onSelect) || (characterHovered && onCharacterSelect && !characterTag?.locked)
          ? 'cursor-pointer'
          : 'cursor-grab active:cursor-grabbing',
      )}
      onPointerMoveCapture={() => {
        hit.current = null;
      }}
      onPointerLeave={() => {
        hit.current = null;
        settleHover();
      }}
      onPointerMove={(event) => {
        settleHover();
        const box = event.currentTarget.getBoundingClientRect();
        if (tooltip.current)
          tooltip.current.style.transform = `translate(${event.clientX - box.left + 14}px, ${event.clientY - box.top + 14}px)`;
      }}
    >
      <RoomErrorBoundary
        fallback={
          <p
            role="alert"
            className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-[#4a5f69]"
          >
            방을 표시할 수 없어요. 새로고침하거나 다른 브라우저에서 열어 주세요.
          </p>
        }
      >
        <Canvas
          shadows
          flat
          // Capped: on high-DPI screens every extra pixel costs fill rate.
          dpr={[1, 1.5]}
          // The stencil keeps overlapping ground shadows from darkening twice.
          gl={{ alpha: true, antialias: true, stencil: true }}
          camera={{
            fov: ROOM_CAMERA.fov,
            near: 0.5,
            far: 300,
            position: [...ROOM_CAMERA.direction],
          }}
          aria-label={label}
        >
          <Suspense fallback={null}>
            <RoomScene
              runtime={runtime}
              focused={focused}
              sitting={sitting}
              statuses={statuses}
              avatar={avatar}
              showcase={showcase}
              design={design}
              viewShift={viewShift}
              onHoverChange={setHovered}
              onSelect={onSelect ?? ignoreSelect}
              onCharacterSelect={onCharacterSelect}
              onCharacterHover={setCharacterHovered}
              onHit={(target) => {
                hit.current = target;
              }}
              onReady={markReady}
            />
          </Suspense>
          <OrbitControls
            makeDefault
            ref={controls}
            onStart={() => {
              dragAzimuth.current = controls.current?.getAzimuthalAngle() ?? null;
            }}
            onChange={() => {
              const from = dragAzimuth.current;
              const to = controls.current?.getAzimuthalAngle();
              if (from === null || to === undefined) return;
              dragAzimuth.current = to;
              const turned = Math.abs(Math.atan2(Math.sin(to - from), Math.cos(to - from)));
              if (turned > 0) onRotate?.(turned);
            }}
            onEnd={() => {
              dragAzimuth.current = null;
            }}
            target={[...ROOM_CAMERA.target]}
            enableDamping
            dampingFactor={0.08}
            enablePan={false}
            enableZoom={false}
            rotateSpeed={0.6}
            minPolarAngle={POLAR}
            maxPolarAngle={POLAR}
          />
        </Canvas>
      </RoomErrorBoundary>
      {!ready && (
        <p
          role="status"
          className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-[#4a5f69]"
        >
          방을 불러오는 중…
        </p>
      )}
      {(Object.keys(ROOM_ITEMS) as RoomItemKey[]).map((key) => (
        <div
          key={key}
          ref={(element) => runtime.setLabel(key, element)}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 opacity-0 transition-opacity duration-200"
        >
          {statuses[key] === 'done' ? (
            <Image src="/room/check.svg" alt="" width={48} height={48} className="translate-y-2" />
          ) : (
            <span className="rounded-full bg-white/94 px-2.5 py-0.75 text-xs font-bold whitespace-nowrap text-[#397ea9] shadow-[0_2px_8px_rgb(31_51_71/0.12)]">
              {ROOM_ITEMS[key].title}
            </span>
          )}
        </div>
      ))}
      {characterTag && onCharacterSelect && (
        <div
          ref={(element) => {
            runtime.setCharacterLabel(element);
            return () => runtime.setCharacterLabel(null);
          }}
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 opacity-0 transition-opacity duration-200"
        >
          {characterTag.done ? (
            // The check shows for a moment, then falls and fades so nothing stays on the head.
            <Image
              src="/room/check.svg"
              alt=""
              width={48}
              height={48}
              onAnimationEnd={onCharacterTagGone}
              className="animate-tag-drop motion-reduce:animate-tag-fade"
            />
          ) : (
            <span
              className={cn(
                'rounded-full px-2.5 py-0.75 text-xs font-bold whitespace-nowrap shadow-[0_2px_8px_rgb(31_51_71/0.12)]',
                characterTag.locked ? 'bg-white/80 text-[#8a99a2]' : 'bg-white/94 text-[#397ea9]',
              )}
            >
              {characterTag.title}
            </span>
          )}
        </div>
      )}
      <div
        ref={tooltip}
        role="tooltip"
        className={cn(
          'pointer-events-none absolute top-0 left-0 max-w-64 rounded-xl bg-[#1b2a31] px-3 py-2 text-white shadow-lg transition-opacity duration-150',
          hovered || (characterHovered && characterHint) ? 'opacity-100' : 'opacity-0',
        )}
      >
        {!hovered && characterHovered && characterHint && (
          <>
            <p className="text-[13px] font-bold">{characterHint.title}</p>
            <p className="text-xs text-white/80">{characterHint.text}</p>
          </>
        )}
        {hovered && (
          <>
            <p className="text-[13px] font-bold">{ROOM_ITEMS[hovered].title}</p>
            <p className="text-xs text-white/80">
              {onSelect
                ? statuses[hovered] === 'done'
                  ? '기록 완료 · 눌러서 보기'
                  : '눌러서 기록하기'
                : statuses[hovered] === 'done'
                  ? '오늘 기록했어요'
                  : '아직 기록 전이에요'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

useGLTF.preload(ROOM_MODEL_URL);
