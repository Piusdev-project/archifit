// Finds the shortest way for a line around everything that is already drawn.

import type { NodeSide } from '@/types/playground';

import { SIZE, type Axis, type Point } from './backEdges';
import { boundsOf, type Rect } from './geometry';

export const OTHER = { x: 'y', y: 'x' } as const;
// What one bend is worth in length
export const BEND = 40;

// A place where a line may meet a node
export interface Port {
  side: NodeSide;
  // On the border of the node
  at: Point;
  // Where the line may turn
  out: Point;
}

export const axisOf = (side: NodeSide): Axis => (side === 'left' || side === 'right' ? 'x' : 'y');

// Index of the first number above `value` in a sorted list
function firstAbove(sorted: Float64Array, value: number) {
  let [low, high] = [0, sorted.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] > value) high = middle;
    else low = middle + 1;
  }
  return low;
}

// `walls.x` has the areas that a part running along x must not enter, and `walls.y` those for y. A way
// that costs more than `limit`, its length and `BEND` for every bend, is not looked for.
export function findRoute(
  from: ReadonlyArray<Port>,
  to: ReadonlyArray<Port>,
  walls: Record<Axis, ReadonlyArray<Rect>>,
  area: Rect,
  limit: number
): { points: Point[]; from: Port; to: Port } | null {
  if (from.length === 0 || to.length === 0) return null;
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
      const high = r[axis] + r[SIZE[axis]];
      const far = r[OTHER[axis]] + r[SIZE[OTHER[axis]]];
      const first = Math.max(0, firstAbove(along, r[axis]) - 1);
      for (let j = firstAbove(across, r[OTHER[axis]]); j < across.length && across[j] < far; j++) {
        for (let i = first; i + 1 < along.length && along[i] < high; i++) {
          blocked[axis][i * stride[axis] + j * stride[OTHER[axis]]] = 1;
        }
      }
    }
  }

  // A state is a cell and the axis that the way comes in on: twice the cell, plus one for y. States wait
  // in `open` by what a way through them costs at least, so only those that `limit` allows are visited.
  const stub = ({ at: p, out }: Port) => Math.abs(p.x - out.x) + Math.abs(p.y - out.y);
  const stateOf = ({ side, out }: Port) => 2 * cellOf(out) + (axisOf(side) === 'y' ? 1 : 0);
  const goal = boundsOf(to.map(({ out }) => ({ ...out, width: 0, height: 0 })));
  const cost = new Float64Array(2 * cells).fill(Infinity);
  const before = new Int32Array(2 * cells);
  const open: number[][] = [];
  let least = 0;
  const visit = (state: number, total: number, last: number) => {
    // Two cells a rounding error apart must not each become the way to the other.
    if (total > cost[state] - 0.001) return;
    const [x, y] = [at.x[Math.floor((state >> 1) / rows)], at.y[(state >> 1) % rows]];
    const left =
      Math.max(goal.x - x, 0, x - goal.x - goal.width) +
      Math.max(goal.y - y, 0, y - goal.y - goal.height);
    if (total + left > limit) return;
    cost[state] = total;
    before[state] = last;
    // A rounding error must not put a state where the search has already been.
    (open[Math.max(least, Math.floor(total + left))] ??= []).push(state);
  };
  const starts = new Map(from.map((port) => [stateOf(port), port]));
  const ends = new Map(to.map((port) => [stateOf(port), port]));
  for (const [state, port] of starts) visit(state, stub(port), state);

  let end = -1;
  let best = limit;
  for (; least <= best && least < open.length; least++) {
    const states = open[least] ?? [];
    // More states can come in while these are visited.
    for (let k = 0; k < states.length; k++) {
      const state = states[k];
      const total = cost[state];
      const port = ends.get(state);
      if (port && total + stub(port) < best) {
        best = total + stub(port);
        end = state;
      }
      const axis = state % 2 ? 'y' : 'x';
      const cell = state >> 1;
      const step = stride[axis];
      const i = axis === 'x' ? Math.floor(cell / rows) : cell % rows;
      const along = at[axis];
      if (i + 1 < along.length && !blocked[axis][cell]) {
        visit(state + 2 * step, total + along[i + 1] - along[i], state);
      }
      if (i > 0 && !blocked[axis][cell - step]) {
        visit(state - 2 * step, total + along[i] - along[i - 1], state);
      }
      visit(state ^ 1, total + BEND, state);
    }
  }
  if (end < 0) return null;

  const port = ends.get(end)!;
  const points: Point[] = [port.at];
  const add = (p: Point) => {
    const [a, b] = points.slice(-2);
    if (b && ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))) points.pop();
    points.push(p);
  };
  let state = end;
  for (;;) {
    add({ x: at.x[Math.floor((state >> 1) / rows)], y: at.y[(state >> 1) % rows] });
    if (before[state] === state) break;
    state = before[state];
  }
  const start = starts.get(state)!;
  add(start.at);
  return { points: points.reverse(), from: start, to: port };
}
