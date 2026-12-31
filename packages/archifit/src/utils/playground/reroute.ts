// Finds a new way for a line that still goes around after its ends were turned. The layout sends every
// line out of the forward side and into the entry side, and `arcBackEdges` only turns an end where the
// space beside the node is free. A line that leads back past its neighbors needs any side of a node.

import type { EdgeRoute, NodeSide } from '@/types/playground';

import {
  box,
  boxesOf,
  CLEAR,
  comesClose,
  crossings,
  goesAround,
  hangsOver,
  LABEL_OFFSET,
  labelRect,
  lengthOf,
  LINE_ROOM,
  outline,
  SIZE,
  smallSteps,
  spotsBeside,
  squeezed,
  STUB,
  touches,
  TRACK_GAP,
  type Axis,
  type Point,
  type Turn,
} from './backEdges';
import { axisOf, findRoute, OTHER, type Port } from './findRoute';
import { boundsOf, inflate, rectContains, rectsIntersect, type Rect } from './geometry';

type Handles = { sourceHandle: NodeSide; targetHandle: NodeSide };

interface Drawing {
  routes: Record<string, EdgeRoute>;
  handles: Record<string, Handles>;
  texts: ReadonlyMap<string, string>;
  // Areas a line must not enter: parts, reason text, holder titles
  blocked: ReadonlyArray<Rect>;
  // Frames and boundaries. A line may leave the ones around its node, not enter others.
  holders: ReadonlyArray<Rect>;
}

// Which ends a new way may use: the ones the line has, any free spot, also a spot between two lines
// that have to move apart for it, or two spots right across from each other. `roomy` takes any free
// spot, and keeps more room beside parts and lines.
type Ends = 'same' | 'roomy' | 'free' | 'crowded' | 'facing';

// Closer than lines may run, beside lines that move apart afterwards
const TIGHT_GAP = 4;

const isForward = (side: NodeSide) => side === 'right' || side === 'bottom';
const borderOf = (node: Rect, side: NodeSide) => {
  const axis = axisOf(side);
  return node[axis] + (isForward(side) ? node[SIZE[axis]] : 0);
};
const pointOn = (axis: Axis, along: number, across: number): Point =>
  axis === 'x' ? { x: along, y: across } : { x: across, y: along };
const grow = (part: Rect, along: number, across: number): Rect => {
  const [x, y] = part.width < 1 ? [across, along] : [along, across];
  return { x: part.x - x, y: part.y - y, width: part.width + 2 * x, height: part.height + 2 * y };
};
const linesBut = (routes: Drawing['routes'], ids: { has: (id: string) => boolean }) =>
  Object.keys(routes).flatMap((id) => (ids.has(id) ? [] : [routes[id].points]));
const labelsBut = ({ routes, texts }: Pick<Drawing, 'routes' | 'texts'>, id?: string) =>
  [...texts].flatMap(([other, text]) => {
    const rect = other !== id && routes[other] ? labelRect(routes[other], text) : null;
    return rect ? [rect] : [];
  });

// Where lines other than `id` meet a side of a node, from its start
function endsOn(routes: Drawing['routes'], node: Rect, side: NodeSide, id: string) {
  const axis = axisOf(side);
  const across = OTHER[axis];
  const border = borderOf(node, side);
  const [low, high] = [node[across], node[across] + node[SIZE[across]]];
  return Object.keys(routes)
    .filter((other) => other !== id)
    .flatMap((other) => {
      const { points } = routes[other];
      return [points[0], points[points.length - 1]].map((p, i) => ({ id: other, last: i > 0, p }));
    })
    .filter(({ p }) => Math.abs(p[axis] - border) < 1 && p[across] >= low && p[across] <= high)
    .map(({ p, ...end }) => ({ ...end, spot: p[across] }))
    .sort((a, b) => a.spot - b.spot);
}

const portAt = (node: Rect, side: NodeSide, spot: number, reach = STUB): Port => {
  const [axis, border] = [axisOf(side), borderOf(node, side)];
  return {
    side,
    at: pointOn(axis, border, spot),
    out: pointOn(axis, border + (isForward(side) ? reach : -reach), spot),
  };
};

// The middle of every gap between two line ends on every side, and spots there in line with the edge
// of a wall, so a line that runs along it needs no step
function portsOn(
  routes: Drawing['routes'],
  node: Rect,
  id: string,
  cornersOnly: boolean,
  room: number,
  walls: ReadonlyArray<Rect>
): Port[] {
  return (['top', 'right', 'bottom', 'left'] as const).flatMap((side) => {
    const across = OTHER[axisOf(side)];
    const [low, high] = [node[across], node[across] + node[SIZE[across]]];
    if (cornersOnly) return [portAt(node, side, (low + high) / 2)];
    const stops = [low, ...endsOn(routes, node, side, id).map((e) => e.spot), high];
    const edges = walls.flatMap((r) => [r[across], r[across] + r[SIZE[across]]]);
    return stops.slice(1).flatMap((to, i) => {
      const from = stops[i];
      if (to - from < 2 * room) return [];
      const inLine = edges.filter((v) => v >= from + TRACK_GAP && v <= to - TRACK_GAP);
      return [(from + to) / 2, ...inLine].map((spot) => portAt(node, side, spot));
    });
  });
}

// The two ends that the line has now
const portsOf = ({ points }: EdgeRoute, { sourceHandle, targetHandle }: Handles) =>
  (
    [
      [points[0], points[1], sourceHandle],
      [points[points.length - 1], points[points.length - 2], targetHandle],
    ] as const
  ).map(([at, bend, side]): [Port] => {
    const node = { ...at, width: 0, height: 0 };
    return [portAt(node, side, at[OTHER[axisOf(side)]], Math.min(STUB, lengthOf([at, bend])))];
  });

// The two spots in the widest gap between line ends where the nodes face each other
function facingPorts(
  { id, source, target, corners }: Turn,
  routes: Drawing['routes']
): [Port[], Port[]] {
  const isBeside = (axis: Axis) =>
    source[axis] < target[axis] + target[SIZE[axis]] &&
    target[axis] < source[axis] + source[SIZE[axis]];
  const along = isBeside('x') ? 'x' : 'y';
  const across = OTHER[along];
  const sides = along === 'x' ? (['bottom', 'top'] as const) : (['right', 'left'] as const);
  const [out, into] = source[across] < target[across] ? sides : [sides[1], sides[0]];
  const low = Math.max(source[along], target[along]);
  const high = Math.min(source[along] + source[SIZE[along]], target[along] + target[SIZE[along]]);
  const ends = [...endsOn(routes, source, out, id), ...endsOn(routes, target, into, id)];
  const stops = [low, ...ends.map((e) => e.spot).filter((v) => v > low && v < high), high].sort(
    (a, b) => a - b
  );
  const gaps = stops.slice(1).map((to, i) => ({ size: to - stops[i], spot: (to + stops[i]) / 2 }));
  const { spot } = gaps.reduce((best, gap) => (gap.size > best.size ? gap : best));
  const corner = corners.source ? source : corners.target ? target : null;
  const at = corner ? corner[along] + corner[SIZE[along]] / 2 : spot;
  return [[portAt(source, out, at)], [portAt(target, into, at)]];
}

function search(turn: Turn, drawing: Drawing, extent: Rect, ends: Ends) {
  const { id, source, target, corners } = turn;
  const { routes, handles, blocked, holders } = drawing;
  const { points } = routes[id];
  const length = lengthOf(points);
  const crowded = ends === 'crowded';
  const apart = ends === 'roomy' ? TRACK_GAP : CLEAR;

  // No point of a shorter way lies outside.
  const slack = (length - lengthOf([points[0], points[points.length - 1]])) / 2;
  const reach = inflate(boundsOf([source, target]), slack + STUB);
  const [x, y] = [Math.max(reach.x, extent.x), Math.max(reach.y, extent.y)];
  const area = {
    x,
    y,
    width: Math.min(reach.x + reach.width, extent.x + extent.width) - x,
    height: Math.min(reach.y + reach.height, extent.y + extent.height) - y,
  };

  const around = holders.filter((h) => rectContains(h, source) || rectContains(h, target));
  const foreign = holders.filter((h) => !around.includes(h));
  const nodes = [source, target];
  const isEnd = (r: Rect) => nodes.some((n) => rectContains(n, r) && rectContains(r, n));
  const meetsNode = (p: Point) => nodes.some((r) => rectsIntersect(r, box(p, p, 1)));
  const solid = [
    ...[...blocked, ...foreign].filter((r) => !isEnd(r)).map((r) => inflate(r, apart)),
    ...labelsBut(drawing, id).map((r) => inflate(r, crowded ? LABEL_OFFSET : CLEAR)),
    ...linesBut(routes, new Set([id])).flatMap((line) => {
      const { parts } = boxesOf(line);
      return parts.map((part, i) => {
        const isLast =
          (i === 0 && meetsNode(line[0])) || (i === parts.length - 1 && meetsNode(line[i + 1]));
        const isMovable = crowded && parts.length > 1 && isLast;
        const beside = ends === 'roomy' && !isLast ? LINE_ROOM : TRACK_GAP;
        return grow(part, crowded ? TIGHT_GAP : TRACK_GAP, isMovable ? TIGHT_GAP : beside);
      });
    }),
  ].filter((r) => rectsIntersect(r, area));
  const borders = around.flatMap((h) => boxesOf(outline(h)).parts);
  const wallsAlong = (axis: Axis) => [
    ...solid,
    ...nodes.map((r) => inflate(r, CLEAR)),
    ...borders.filter((b) => b[SIZE[axis]] > 1).map((b) => inflate(b, TRACK_GAP)),
  ];
  const isClear = ({ side, at, out }: Port) => {
    if (!rectContains(area, box(out, out))) return false;
    const past = (isForward(side) ? 1 : -1) * (CLEAR + 1);
    const start = axisOf(side) === 'x' ? { x: at.x + past, y: at.y } : { x: at.x, y: at.y + past };
    return !solid.some((r) => rectsIntersect(r, box(start, out)));
  };
  const room = crowded ? TIGHT_GAP : TRACK_GAP;
  const free = () =>
    ends === 'facing'
      ? facingPorts(turn, routes)
      : [
          portsOn(routes, source, id, corners.source, room, solid),
          portsOn(routes, target, id, corners.target, room, solid),
        ];
  const [from, to] =
    ends === 'same'
      ? portsOf(routes[id], handles[id])
      : free().map((ports) => ports.filter(isClear));
  const walls = { x: wallsAlong('x'), y: wallsAlong('y') };
  return findRoute(from, to, walls, area);
}

// Gives each line on a side of a node a lane when the new one came too close to another. Returns
// null if they do not fit.
function makeRoom(
  { id, source, target }: Turn,
  { points, from, to }: NonNullable<ReturnType<typeof findRoute>>,
  { routes, texts }: Drawing
): Map<string, EdgeRoute> | null {
  const next = new Map([[id, { ...routes[id], points }]]);
  for (const [node, { side, at }, last] of [
    [source, from, false],
    [target, to, true],
  ] as const) {
    const across = OTHER[axisOf(side)];
    const size = node[SIZE[across]];
    const ends = [...endsOn(routes, node, side, id), { id, last, spot: at[across] }].sort(
      (a, b) => a.spot - b.spot
    );
    if (ends.every((e, i) => i === 0 || e.spot - ends[i - 1].spot >= TRACK_GAP)) continue;
    const lane = size / ends.length;
    if (lane < TRACK_GAP) return null;
    for (const [i, end] of ends.entries()) {
      const route = next.get(end.id) ?? routes[end.id];
      const count = route.points.length;
      // A straight line would move at its other end too.
      if (count < 3) return null;
      const spot = node[across] + lane * (i + 0.5);
      const moved = end.last ? [count - 1, count - 2] : [0, 1];
      const part = box(route.points[moved[0]], route.points[moved[1]], CLEAR);
      const label = labelRect(route, texts.get(end.id) ?? '');
      next.set(end.id, {
        ...route,
        points: route.points.map((p, j) => (moved.includes(j) ? { ...p, [across]: spot } : p)),
        ...(label &&
          rectsIntersect(label, part) && {
            label: { ...route.label!, [across]: route.label![across] + spot - end.spot },
          }),
      });
    }
  }
  return next;
}

// The clear spot for a label nearest to where it was. An answer stays near its decision.
function labelFor(
  { points, label }: EdgeRoute,
  text: string,
  answers: boolean,
  { blocked, holders }: Drawing,
  lines: ReadonlyArray<Point[]>,
  labels: ReadonlyArray<Rect>,
  extent: Rect
) {
  const from = answers ? points[0] : label!;
  const away = ({ x, y }: Point) => Math.abs(x - from.x) + Math.abs(y - from.y);
  return spotsBeside(points, text)
    .sort((a, b) => away(a) - away(b))
    .find((spot) => {
      const rect = labelRect({ label: spot }, text)!;
      return (
        rectContains(extent, rect) &&
        !holders.some((h) => rectsIntersect(h, rect) && !rectContains(h, rect)) &&
        ![...blocked, ...labels].some((r) => rectsIntersect(r, rect)) &&
        !lines.some((line) => touches(line, rect)) &&
        !hangsOver(rect, spot.side!, points)
      );
    });
}

// Parts of a line and of others that run side by side closer than lines should
const closePairs = (points: Point[], others: ReadonlyArray<Point[]>) =>
  points
    .slice(1)
    .flatMap((p, i) => squeezed(points[i], p, others))
    .filter(({ missing }) => missing > LINE_ROOM - TRACK_GAP + 0.01).length;
// So long that a small step is worth it to end the way around
const isFar = (points: Point[]) =>
  lengthOf(points) > 2.5 * lengthOf([points[0], points[points.length - 1]]);

// Draws a line a new way if there is one that `isBetter`, and that crosses no more and leaves a clear
// spot for the label. Edits routes and handles in place.
function reroute(
  turn: Turn,
  drawing: Drawing,
  ends: Ends,
  isBetter: (points: Point[]) => boolean
): boolean {
  const { routes, handles, texts, blocked, holders } = drawing;
  const { id, corners } = turn;
  // A new way may leave room for one line around everything that is drawn. More would make the text
  // smaller on the screen.
  const drawn = boundsOf([
    ...blocked,
    ...holders,
    ...labelsBut(drawing),
    ...Object.values(routes).map(({ points }) => boxesOf(points).bounds),
  ]);
  const extent = inflate(drawn, STUB);
  const found = search(turn, drawing, extent, ends);
  if (!found || !isBetter(found.points)) return false;
  const { points } = routes[id];
  // The ends can come closer together than the line gets shorter.
  if (isFar(found.points) && !isFar(points)) return false;
  const next =
    ends === 'crowded'
      ? makeRoom(turn, found, drawing)
      : new Map([[id, { ...routes[id], points: found.points }]]);
  if (!next) return false;

  const was = [...next.keys()].map((key) => routes[key].points);
  const moved = [...next.values()].map((r) => r.points);
  const steps = (lines: Point[][]) => lines.reduce((sum, line) => sum + smallSteps(line), 0);
  if (steps(moved) > steps(was) && isFar(points) === isFar(found.points)) return false;

  const endsWayAround = goesAround(points) && !goesAround(found.points);
  if (!endsWayAround && moved.some((line, i) => comesClose(line, was[i], blocked))) return false;

  const still = linesBut(routes, next);
  const crossed = (moving: Point[][]) =>
    moving.reduce((sum, line, i) => sum + crossings(line, [...still, ...moving.slice(i + 1)]), 0);
  if (crossed(moved) > crossed(was)) return false;

  const labels = labelsBut({ routes: { ...routes, ...Object.fromEntries(next) }, texts }, id);
  const lines = [...still, ...moved];
  if (ends === 'crowded') {
    const tight = (moving: Point[][]) =>
      moving.reduce(
        (sum, line, k) => sum + closePairs(line, [...still, ...moving.slice(k + 1)]),
        0
      );
    const tooClose = tight(moved) > tight(was);
    if (tooClose || moved.some((line) => labels.some((r) => touches(line, r)))) return false;
    const entered = (points: Point[]) =>
      [...blocked, ...holders].filter((r) => touches(points, r)).length;
    const before = (key: string) => (key === id ? found.points : routes[key].points);
    if ([...next].some(([key, { points }]) => entered(points) > entered(before(key)))) return false;
  }
  const route = next.get(id)!;
  const text = texts.get(id);
  if (route.label && text) {
    const label = labelFor(route, text, corners.source, drawing, lines, labels, extent);
    if (!label) return false;
    next.set(id, { ...route, label });
  }
  for (const [key, value] of next) routes[key] = value;
  handles[id] = { sourceHandle: found.from.side, targetHandle: found.to.side };
  return true;
}

// Draws a line straight between two nodes side by side, if nothing is in the way.
export const drawStraight = (turn: Turn, drawing: Drawing): boolean =>
  reroute(turn, drawing, 'facing', (points) => points.length === 2);

export function rerouteLines(turns: ReadonlyArray<Turn>, drawing: Drawing): void {
  const { routes, blocked, holders } = drawing;
  const open = turns.filter(
    ({ id, source, target }) =>
      routes[id] && !rectContains(source, target) && !rectContains(target, source)
  );
  for (const turn of open) {
    for (const ends of ['roomy', 'free', 'crowded'] as const) {
      const { points } = routes[turn.id];
      if (!goesAround(points)) break;
      // Closer to a frame is worth it only to end the way around, as for parts.
      const isWorth = (next: Point[]) => !goesAround(next) || !comesClose(next, points, holders);
      reroute(
        turn,
        drawing,
        ends,
        (next) => lengthOf(next) < lengthOf(points) - 1 && isWorth(next)
      );
    }
  }
  // A line may run through a frame name although another way is no longer.
  const entered = (points: Point[]) => blocked.filter((r) => touches(points, r)).length;
  for (const turn of open) {
    for (const ends of ['same', 'roomy', 'free'] as const) {
      const { points } = routes[turn.id];
      if (entered(points) === 0) break;
      reroute(
        turn,
        drawing,
        ends,
        (next) => lengthOf(next) < lengthOf(points) + 1 && entered(next) < entered(points)
      );
    }
  }
}
