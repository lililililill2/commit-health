'use client';

import {
  BRIDGE,
  CREEK_HALF,
  FIRE,
  creekAt,
  edgeAt,
  growForest,
  plantTrees,
  trailTo,
  trunksOf,
  type House,
  type Point,
} from '../model/village-layout';

const lineOf = (points: readonly Point[]) =>
  `M${points.map(({ x, z }) => `${x.toFixed(1)} ${z.toFixed(1)}`).join('L')}`;
const CLEARING = `${lineOf(
  Array.from({ length: 72 }, (_, i) => {
    const angle = (i / 72) * Math.PI * 2;
    const away = edgeAt(angle) + 1;
    return { x: Math.sin(angle) * away, z: Math.cos(angle) * away };
  }),
)}Z`;
const CREEK = lineOf(
  Array.from({ length: 46 }, (_, i) => ({ x: i * 2 - 45, z: creekAt(i * 2 - 45) })),
);
const TREES = trunksOf(plantTrees());
/** Every third tree is enough to read as a forest. */
const FOREST = trunksOf(growForest()).filter(
  ({ x, z }, i) => i % 3 === 0 && Math.abs(x) < 44 && Math.abs(z) < 41,
);

/** The village from above; pressing a house walks there. */
export function VillageMap({
  houses,
  names,
  near,
  onMarker,
  onVisit,
}: {
  houses: readonly House[];
  names: readonly string[];
  near: number;
  onMarker: (element: SVGElement | null) => void;
  onVisit: (index: number) => void;
}) {
  return (
    <svg
      viewBox="-44 -41 88 82"
      role="group"
      aria-label="마을 지도"
      className="w-full rounded-3xl border-4 border-white/90 bg-[#7fae66] shadow-[0_10px_24px_rgb(31_51_71/0.2)]"
    >
      {FOREST.map(({ x, z }) => (
        <circle key={`${x} ${z}`} cx={x} cy={z} r={2} fill="#6b9b57" />
      ))}
      <path d={CLEARING} fill="#b4d888" />
      <path d={CREEK} fill="none" stroke="#7cc7d8" strokeWidth={CREEK_HALF * 2} />
      {houses.map((house) => (
        <path
          key={house.kind}
          d={lineOf(trailTo(house, houses))}
          fill="none"
          stroke="#dcc597"
          strokeWidth={1.5}
        />
      ))}
      <rect
        x={BRIDGE.x - 1.6}
        y={creekAt(BRIDGE.x) - 2.3}
        width={3.2}
        height={4.6}
        rx={0.6}
        fill="#b98a5b"
      />
      {TREES.map(({ x, z }) => (
        <circle key={`${x} ${z}`} cx={x} cy={z} r={1.15} fill="#7db35f" />
      ))}
      <circle cx={FIRE.x} cy={FIRE.z} r={3.4} fill="#dcc597" />
      <path d="M0 -2.2C1.8 -0.4 1.7 1.6 0 1.7C-1.7 1.6 -1.8 -0.4 0 -2.2Z" fill="#f08a3c" />
      {houses.map((house, i) => (
        <g
          key={names[i]}
          role="button"
          tabIndex={0}
          aria-label={`${names[i]}님 집으로 가기`}
          transform={`translate(${house.center.x} ${house.center.z})`}
          onClick={() => onVisit(i)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            onVisit(i);
          }}
          className="group cursor-pointer outline-none"
        >
          <title>{names[i]}</title>
          <circle
            r={5.6}
            fill={near === i ? '#397ea9' : '#ffffff'}
            className="transition-colors group-hover:fill-[#dff0f5] group-focus-visible:stroke-[#397ea9] group-focus-visible:stroke-1"
          />
          <path d="M-3.6 -0.2L0 -3.6L3.6 -0.2Z" fill={house.roof} />
          <path d="M-2.5 -0.2H2.5V3H-2.5Z" fill="#fbf0dc" stroke={house.roof} strokeWidth={0.4} />
          <path d="M-0.7 3V1H0.7V3Z" fill="#a9825c" />
        </g>
      ))}
      <g ref={onMarker} className="pointer-events-none">
        <circle r={2.9} fill="#ffffff" />
        <path d="M0 -2.2L1.7 1.6L0 0.8L-1.7 1.6Z" fill="#e5564f" />
      </g>
    </svg>
  );
}
