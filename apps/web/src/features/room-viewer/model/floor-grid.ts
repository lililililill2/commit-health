/** A point on the floor (room units; y is ignored). */
export interface FloorPoint {
  x: number;
  z: number;
}

/** The room floor cut into square cells, marking where furniture stands. */
export interface FloorGrid {
  minX: number;
  minZ: number;
  cell: number;
  cols: number;
  rows: number;
  blocked: Uint8Array;
}

export function createFloorGrid(
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number },
  cell: number,
): FloorGrid {
  const cols = Math.max(1, Math.ceil((bounds.maxX - bounds.minX) / cell));
  const rows = Math.max(1, Math.ceil((bounds.maxZ - bounds.minZ) / cell));
  return {
    minX: bounds.minX,
    minZ: bounds.minZ,
    cell,
    cols,
    rows,
    blocked: new Uint8Array(cols * rows),
  };
}

/** Marks every cell that overlaps the rectangle, grown by [margin] for the character's body. */
export function blockArea(
  grid: FloorGrid,
  area: { minX: number; minZ: number; maxX: number; maxZ: number },
  margin: number,
) {
  const [c0, r0] = cellOf(grid, { x: area.minX - margin, z: area.minZ - margin });
  const [c1, r1] = cellOf(grid, { x: area.maxX + margin, z: area.maxZ + margin });
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid.blocked[r * grid.cols + c] = 1;
}

function cellOf(grid: FloorGrid, point: FloorPoint): [number, number] {
  const c = Math.floor((point.x - grid.minX) / grid.cell);
  const r = Math.floor((point.z - grid.minZ) / grid.cell);
  return [Math.min(grid.cols - 1, Math.max(0, c)), Math.min(grid.rows - 1, Math.max(0, r))];
}

function centerOf(grid: FloorGrid, index: number): FloorPoint {
  return {
    x: grid.minX + ((index % grid.cols) + 0.5) * grid.cell,
    z: grid.minZ + (Math.floor(index / grid.cols) + 0.5) * grid.cell,
  };
}

/** True when a straight walk from a to b crosses no blocked cell. */
function clearLine(grid: FloorGrid, a: FloorPoint, b: FloorPoint, start: number) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (grid.cell / 3));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const [c, r] = cellOf(grid, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    const index = r * grid.cols + c;
    if (index !== start && grid.blocked[index]) return false;
  }
  return true;
}

/** True when nothing stands at the point. */
export function isFree(grid: FloorGrid, point: FloorPoint) {
  const [c, r] = cellOf(grid, point);
  return !grid.blocked[r * grid.cols + c];
}

/** True when a straight walk from a to b is free; a may stand in furniture's margin. */
export function canWalkStraight(grid: FloorGrid, a: FloorPoint, b: FloorPoint) {
  const [c, r] = cellOf(grid, a);
  return clearLine(grid, a, b, r * grid.cols + c);
}

const NEIGHBOURS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
] as const;

/**
 * Plans a walk from [from] to the free floor closest to [target] (usually the middle of a
 * piece of furniture), going around everything blocked. Returns the turning points to walk
 * through, ending where the character should stand; empty when it already stands there.
 */
export function planWalk(grid: FloorGrid, from: FloorPoint, target: FloorPoint): FloorPoint[] {
  const total = grid.cols * grid.rows;
  const [sc, sr] = cellOf(grid, from);
  const start = sr * grid.cols + sc;
  const cost = new Float64Array(total).fill(Infinity);
  const previous = new Int32Array(total).fill(-1);
  const done = new Uint8Array(total);
  cost[start] = 0;

  // Dijkstra over the free cells; the grid is small enough to scan for the next cell.
  for (;;) {
    let current = -1;
    for (let i = 0; i < total; i++)
      if (!done[i] && cost[i] < Infinity && (current < 0 || cost[i] < cost[current])) current = i;
    if (current < 0) break;
    done[current] = 1;
    const c = current % grid.cols;
    const r = Math.floor(current / grid.cols);
    for (const [dc, dr, length] of NEIGHBOURS) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= grid.cols || nr >= grid.rows) continue;
      const next = nr * grid.cols + nc;
      // Never step onto furniture; a character already inside its margin may step out.
      if (grid.blocked[next] && !grid.blocked[current]) continue;
      // No squeezing diagonally between two blocked corners.
      if (dc && dr && (grid.blocked[r * grid.cols + nc] || grid.blocked[nr * grid.cols + c]))
        continue;
      if (cost[current] + length < cost[next]) {
        cost[next] = cost[current] + length;
        previous[next] = current;
      }
    }
  }

  // Of all reachable cells, stand on the one nearest the target; shorter walks break ties.
  let goal = start;
  let best = Infinity;
  for (let i = 0; i < total; i++) {
    if (cost[i] === Infinity || grid.blocked[i]) continue;
    const center = centerOf(grid, i);
    const score = Math.hypot(center.x - target.x, center.z - target.z) + cost[i] * grid.cell * 0.05;
    if (score < best) {
      best = score;
      goal = i;
    }
  }
  if (goal === start) return [];

  const cells: number[] = [];
  for (let i = goal; i !== start; i = previous[i]) cells.unshift(i);
  const points = cells.map((index) => centerOf(grid, index));

  // Skip every turning point that can be cut straight across.
  const path: FloorPoint[] = [];
  let at = from;
  let i = 0;
  while (i < points.length) {
    let far = i;
    while (far + 1 < points.length && clearLine(grid, at, points[far + 1], start)) far++;
    path.push(points[far]);
    at = points[far];
    i = far + 1;
  }
  return path;
}
