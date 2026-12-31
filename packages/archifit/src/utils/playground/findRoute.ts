// Finds the shortest way for a line around everything that is already drawn.

import type { NodeSide } from '@/types/playground';

import { SIZE, type Axis, type Point } from './backEdges';
import type { Rect } from './geometry';

export const OTHER = { x: 'y', y: 'x' } as const;
// What one bend is worth in length
const BEND = 40;

// A place where a line may meet a node
export interface Port {
  side: NodeSide;
  // On the border of the node
  at: Point;
  // Where the line may turn
  out: Point;
}

export const axisOf = (side: NodeSide): Axis => (side === 'left' || side === 'right' ? 'x' : 'y');

// `walls.x` has the areas that a part running along x must not enter, and `walls.y` those for y.
export function findRoute(
  from: ReadonlyArray<Port>,
  to: ReadonlyArray<Port>,
  walls: Record<Axis, ReadonlyArray<Rect>>,
  area: Rect
): { points: Point[]; from: Port; to: Port } | null {
  // The shortest way only turns beside a wall or in line with an end.
  const stops = (axis: Axis) => {
    const [low, high] = [area[axis], area[axis] + area[SIZE[axis]]];
    const all = [
      ...[...from, ...to].map((p) => p.out[axis]),
      ...[...walls.x, ...walls.y].flatMap((r) => [r[axis], r[axis] + r[SIZE[axis]]]),
    ];
    return Float64Array.from(new Set(all.filter((v) => v >= low && v <= high))).sort();
  };
  const at = { x: stops('x'), y: stops('y') };
  const rows = at.y.length;
  const cells = at.x.length * rows;
  const stride = { x: rows, y: 1 };
  const cellOf = (p: Point) => at.x.indexOf(p.x) * rows + at.y.indexOf(p.y);

  // Whether the step from a cell to the next one along the axis is blocked
  const blocked = { x: new Uint8Array(cells), y: new Uint8Array(cells) };
  for (const axis of ['x', 'y'] as const) {
    const [along, across] = [at[axis], at[OTHER[axis]]];
    for (const r of walls[axis]) {
      const [low, high] = [r[axis], r[axis] + r[SIZE[axis]]];
      const [near, far] = [r[OTHER[axis]], r[OTHER[axis]] + r[SIZE[OTHER[axis]]]];
      for (let j = 0; j < across.length; j++) {
        if (across[j] <= near || across[j] >= far) continue;
        for (let i = 0; i + 1 < along.length; i++) {
          if (along[i] < high && along[i + 1] > low) {
            blocked[axis][i * stride[axis] + j * stride[OTHER[axis]]] = 1;
          }
        }
      }
    }
  }

  // Cheapest way to each cell, by the axis that its last part runs along
  const cost = { x: new Float64Array(cells), y: new Float64Array(cells) };
  // The cell before, or -1 - its number if the line turns there
  const before = { x: new Int32Array(cells), y: new Int32Array(cells) };
  cost.x.fill(Infinity);
  cost.y.fill(Infinity);
  const starts = new Map<number, Port>();
  const stub = ({ at: p, out }: Port) => Math.abs(p.x - out.x) + Math.abs(p.y - out.y);
  for (const port of from) {
    const cell = cellOf(port.out);
    cost[axisOf(port.side)][cell] = stub(port);
    before[axisOf(port.side)][cell] = cell;
    starts.set(cell, port);
  }

  for (let changed = true; changed; ) {
    changed = false;
    for (const axis of ['x', 'y'] as const) {
      const [straight, turned] = [cost[axis], cost[OTHER[axis]]];
      const [step, sideStep] = [stride[axis], stride[OTHER[axis]]];
      const along = at[axis];
      const reach = (a: number, b: number, length: number) => {
        const turns = turned[a] + BEND < straight[a];
        const next = (turns ? turned[a] + BEND : straight[a]) + length;
        if (next >= straight[b]) return;
        straight[b] = next;
        before[axis][b] = turns ? -1 - a : a;
        changed = true;
      };
      for (let j = 0; j < at[OTHER[axis]].length; j++) {
        const row = j * sideStep;
        for (let i = 0; i + 1 < along.length; i++) {
          const a = row + i * step;
          if (!blocked[axis][a]) reach(a, a + step, along[i + 1] - along[i]);
        }
        for (let i = along.length - 2; i >= 0; i--) {
          const a = row + i * step;
          if (!blocked[axis][a]) reach(a + step, a, along[i + 1] - along[i]);
        }
      }
    }
  }

  let end: { port: Port; cell: number; axis: Axis; total: number } | null = null;
  for (const port of to) {
    const cell = cellOf(port.out);
    for (const axis of ['x', 'y'] as const) {
      const total = cost[axis][cell] + stub(port) + (axis === axisOf(port.side) ? 0 : BEND);
      if (total < (end?.total ?? Infinity)) end = { port, cell, axis, total };
    }
  }
  if (!end) return null;

  const points: Point[] = [end.port.at];
  const add = (p: Point) => {
    const [a, b] = points.slice(-2);
    if (b && [a, b].every((q) => q.x === p.x || q.y === p.y) && (a.x === p.x || a.y === p.y)) {
      points.pop();
    }
    points.push(p);
  };
  let { cell, axis } = end;
  for (;;) {
    add({ x: at.x[Math.floor(cell / rows)], y: at.y[cell % rows] });
    const last = before[axis][cell];
    if (last === cell) break;
    if (last < 0) axis = OTHER[axis];
    cell = last < 0 ? -1 - last : last;
  }
  const start = starts.get(cell)!;
  add(start.at);
  return { points: points.reverse(), from: start, to: end.port };
}
