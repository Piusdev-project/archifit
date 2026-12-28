// Bends of a line made of horizontal and vertical segments. The canvas drags a segment, and a line the
// user bent keeps its bends when its nodes move.

import type { XYPosition } from '@xyflow/system';

import type { EdgeRoute } from '@/types/playground';

// Shortest piece left next to a node, so the line still leaves it straight and an arrowhead fits.
const STUB = 20;
const EPS = 0.01;
// A step this small between two ends looks like a straight line, so it is dragged as one.
const JOG = 2;

type Axis = 'x' | 'y';
const same = (a: number, b: number) => Math.abs(a - b) < EPS;
const other = (axis: Axis): Axis => (axis === 'x' ? 'y' : 'x');

// Axis a segment runs along.
export const runsAlong = (a: XYPosition, b: XYPosition): Axis =>
  Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 'x' : 'y';

// Drops repeated points and points in the middle of a straight run.
export function tidy(points: ReadonlyArray<XYPosition>): XYPosition[] {
  const kept: XYPosition[] = [];
  for (const p of points) {
    const last = kept.at(-1);
    if (last && same(last.x, p.x) && same(last.y, p.y)) continue;
    const before = kept.at(-2);
    if (
      before &&
      last &&
      ((same(before.x, last.x) && same(last.x, p.x)) ||
        (same(before.y, last.y) && same(last.y, p.y)))
    ) {
      kept.pop();
    }
    kept.push({ x: p.x, y: p.y });
  }
  return kept;
}

// Corners of a path this package or getSmoothStepPath draws: every rounded corner is a Q whose control
// point is the corner itself.
export function cornersOf(path: string): XYPosition[] {
  const found = [
    ...path.matchAll(/([MLQ])\s*(-?[\d.]+(?:e[-+]?\d+)?)[\s,]+(-?[\d.]+(?:e[-+]?\d+)?)/g),
  ];
  const points = tidy(
    found
      .filter(([, command], i) => command !== 'L' || i === found.length - 1)
      .map(([, , x, y]) => ({ x: Number(x), y: Number(y) }))
  );
  const [a, b, c, d] = points;
  const jog = points.length === 4 && Math.hypot(c.x - b.x, c.y - b.y) < JOG;
  return jog ? [a, d] : points;
}

// A piece next to a node is long enough to bend only with room for both stubs.
export function canMoveSegment(points: ReadonlyArray<XYPosition>, i: number): boolean {
  const atEnd = i === 0 || i === points.length - 2;
  const length = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  return !atEnd || length > STUB * 2;
}

// Keeps `at` on the same side of an end, at least a stub away unless it already was closer.
function clear(at: number, end: number, was: number): number {
  const room = Math.min(STUB, Math.abs(was - end));
  return was > end ? Math.max(at, end + room) : Math.min(at, end - room);
}

/**
 * Moves segment i (from point i to i + 1) sideways, to `at` on the axis it does not run along.
 * A segment touching a node stays attached: it leaves a stub there and gains a bend, so a straight
 * line turns into a U shape. Within `snap` it lines up with the pieces around it.
 */
export function moveSegment(
  points: ReadonlyArray<XYPosition>,
  i: number,
  at: number,
  snap = 0
): XYPosition[] {
  const last = points.length - 1;
  const [a, b] = [points[i], points[i + 1]];
  const run = runsAlong(a, b);
  const cross = other(run);

  const lines = [
    ...(i === 0 || i + 1 === last ? [a[cross]] : []),
    ...(i > 0 ? [points[i - 1][cross]] : []),
    ...(i + 2 <= last ? [points[i + 2][cross]] : []),
  ].sort((p, q) => Math.abs(p - at) - Math.abs(q - at));
  if (lines.length > 0 && Math.abs(lines[0] - at) <= snap) at = lines[0];
  if (i === 1) at = clear(at, points[0][cross], a[cross]);
  if (i === last - 2) at = clear(at, points[last][cross], b[cross]);

  const forward = Math.sign(b[run] - a[run]);
  const stub = Math.min(STUB, Math.abs(b[run] - a[run]) / 3) * forward;
  const put = (along: number, across: number) =>
    ({ [run]: along, [cross]: across }) as unknown as XYPosition;
  const start =
    i === 0 ? [a, put(a[run] + stub, a[cross]), put(a[run] + stub, at)] : [put(a[run], at)];
  const end =
    i + 1 === last ? [put(b[run] - stub, at), put(b[run] - stub, b[cross]), b] : [put(b[run], at)];
  return tidy([...points.slice(0, i), ...start, ...end, ...points.slice(i + 2)]);
}

/**
 * Points of a line the user bent, after its nodes moved. The pieces around each node move with that
 * node and the rest stays, so the shape survives. Null when the bends no longer fit between the nodes.
 */
export function followNodes(
  { points, ...was }: Pick<EdgeRoute, 'points' | 'source' | 'target'>,
  source: XYPosition,
  target: XYPosition
): XYPosition[] | null {
  const last = points.length - 1;
  const axes = points.slice(1).map((p, i) => runsAlong(points[i], p));
  if (last < 2 || axes.some((axis, i) => i > 0 && axis === axes[i - 1])) return null;

  const bySource = { x: source.x - was.source.x, y: source.y - was.source.y };
  const byTarget = { x: target.x - was.target.x, y: target.y - was.target.y };
  // What both nodes moved by. Zero as long as one of them stays.
  const shared = (axis: Axis) => {
    const [s, t] = [bySource[axis], byTarget[axis]];
    return s * t <= 0 ? 0 : Math.sign(s) * Math.min(Math.abs(s), Math.abs(t));
  };
  const start = { x: points[0].x + bySource.x, y: points[0].y + bySource.y };
  const end = { x: points[last].x + byTarget.x, y: points[last].y + byTarget.y };

  // Where each segment sits on the axis it does not run along
  const sits = axes.map((axis, i) => {
    const cross = other(axis);
    const at = points[i][cross];
    if (i === 0) return start[cross];
    if (i === last - 1) return end[cross];
    if (last > 3 && i === 1) return at + bySource[cross];
    if (last > 3 && i === last - 2) return at + byTarget[cross];
    return at + shared(cross);
  });
  if (last === 3) {
    const cross = other(axes[1]);
    const middle = points[1][cross];
    sits[1] = clear(sits[1], start[cross], start[cross] + middle - points[0][cross]);
    sits[1] = clear(sits[1], end[cross], end[cross] + middle - points[3][cross]);
  }

  const moved = points.map((_, i) => {
    if (i === 0) return start;
    if (i === last) return end;
    return axes[i] === 'x' ? { x: sits[i - 1], y: sits[i] } : { x: sits[i], y: sits[i - 1] };
  });
  // The line has to leave and enter its nodes from the same sides as before.
  const heads = (list: XYPosition[], i: number, j: number, axis: Axis) =>
    Math.sign(list[j][axis] - list[i][axis]);
  const fits =
    heads(moved, 0, 1, axes[0]) === heads(points, 0, 1, axes[0]) &&
    heads(moved, last - 1, last, axes[last - 1]) === heads(points, last - 1, last, axes[last - 1]);
  return fits ? moved : null;
}
