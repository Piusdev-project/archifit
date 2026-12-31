// Turns the ends of lines that lead back so that a loop reads as an arc above or below the flow. The
// layout routes every line out of the forward side and into the entry side, which wraps both nodes.
// In a wrapped flow it also sends lines around the drawing, so those take the short way instead.

import type { EdgeRoute, NodeSide } from '@/types/playground';

import { edgeLabelSize } from './edgePath';
import { inflate, rectContains, rectsIntersect, type Rect } from './geometry';

type Point = { x: number; y: number };
type Axis = 'x' | 'y';

interface Turn {
  id: string;
  source: Rect;
  target: Rect;
  // Ends that may meet the node only at the middle of a side
  corners: { source: boolean; target: boolean };
}

interface Scene {
  // Axis that forward edges follow
  flow: Axis;
  // Sides at the start and end of the other axis
  before: NodeSide;
  after: NodeSide;
  // Areas a line must not enter: parts, reason text, holder titles
  blocked: ReadonlyArray<Rect>;
  // Frames and boundaries. A line may leave the ones around its node, not enter others.
  holders: ReadonlyArray<Rect>;
  // Whether the flow is cut into several rows or columns
  wrapped: boolean;
}

const AXES = ['x', 'y'] as const;
const SIZE = { x: 'width', y: 'height' } as const;
// Clear space beside a line, and between two lines that run side by side
export const CLEAR = 8;
const TRACK_GAP = 14;
// From a line to the label beside it
const LABEL_OFFSET = 3;
// Keeps ends off node corners
const CORNER = 20;
// Room for the arrowhead and the bend
const STUB = 20;
// Spots along a node side, from the middle outward
const SPOTS = [0.5, 0.35, 0.65, 0.2, 0.8];

const segments = (points: Point[]) => points.slice(1).map((p, i) => [points[i], p] as const);
const box = (a: Point, b: Point, pad = 0): Rect => ({
  x: Math.min(a.x, b.x) - pad,
  y: Math.min(a.y, b.y) - pad,
  width: Math.abs(a.x - b.x) + 2 * pad,
  height: Math.abs(a.y - b.y) + 2 * pad,
});

const outline = ({ x, y, width, height }: Rect): Point[] => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
  { x, y },
];

function crossings(points: Point[], others: ReadonlyArray<Point[]>): number {
  return segments(points).reduce(
    (sum, [a, b]) =>
      sum +
      others.filter((o) => segments(o).some(([c, d]) => rectsIntersect(box(a, b), box(c, d))))
        .length,
    0
  );
}

export const crossingCount = (lines: Point[][]): number =>
  lines.reduce((sum, line, i) => sum + crossings(line, lines.slice(i + 1)), 0);

export function labelRect({ label }: Pick<EdgeRoute, 'label'>, text: string): Rect | null {
  if (!label) return null;
  const { width, height } = edgeLabelSize(text);
  const left = { left: 1, right: 0, top: 0.5, bottom: 0.5 };
  const top = { left: 0.5, right: 0.5, top: 1, bottom: 0 };
  return {
    x: label.x - width * (label.side ? left[label.side] : 0.5),
    y: label.y - height * (label.side ? top[label.side] : 0.5),
    width,
    height,
  };
}

const lengthOf = (points: Point[]) =>
  segments(points).reduce((sum, [a, b]) => sum + Math.abs(a.x - b.x) + Math.abs(a.y - b.y), 0);

// Leaves out repeated points and points where the line does not turn.
const tidy = (points: Point[]) =>
  points.reduce<Point[]>((kept, p) => {
    const [a, b] = kept.slice(-2);
    const straight = b && AXES.some((k) => [a, b].every((q) => Math.abs(q[k] - p[k]) < 1));
    return [...(straight ? kept.slice(0, -1) : kept), p];
  }, []);

interface Around {
  // Areas a line must not enter
  avoid: ReadonlyArray<Rect>;
  // Lines it must not cross more often than now
  others: ReadonlyArray<Point[]>;
  // Lines it may cross but not run along
  borders: ReadonlyArray<Point[]>;
  // Has to stay beside its line
  label: Rect | null;
}

// Joins two parallel parts of a line straight across and leaves out everything between them, until
// no clear join makes the line shorter.
export function shortcut(points: Point[], around: Around): Point[] {
  const { avoid, others, borders, label } = around;
  const parts = segments(points);
  const alongOf = ([a, b]: (typeof parts)[number]): Axis => (Math.abs(a.y - b.y) < 1 ? 'x' : 'y');
  // Where a join may meet a part, from its start. The ends keep room for the arrowhead and the bend.
  const reach = (i: number, along: Axis) => {
    const [a, b] = parts[i].map((p) => p[along]);
    const way = Math.sign(b - a);
    const from = i === 0 ? a + way * STUB : a;
    const to = i === parts.length - 1 ? b - way * STUB : b;
    return (to - from) * way < 0
      ? null
      : { from, low: Math.min(from, to), high: Math.max(from, to) };
  };
  const wallsAcross = (along: Axis) => [
    ...avoid.map((r) => inflate(r, CLEAR)),
    ...[...others, ...borders]
      .flatMap(segments)
      .filter(([c, d]) => Math.abs(c[along] - d[along]) < 1)
      .map(([c, d]) => box(c, d, TRACK_GAP)),
    // A join ends on the line, which is closer to the label than other lines may come.
    ...(label
      ? [{ ...label, [along]: label[along] - CLEAR, [SIZE[along]]: label[SIZE[along]] + 2 * CLEAR }]
      : []),
  ];
  const walls = { x: wallsAcross('x'), y: wallsAcross('y') };
  const allowed = crossings(points, others);

  let best = points;
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 2; j < parts.length; j++) {
      const along = alongOf(parts[i]);
      if (alongOf(parts[j]) !== along) continue;
      const [first, last] = [reach(i, along), reach(j, along)];
      if (!first || !last) continue;
      const [low, high] = [Math.max(first.low, last.low), Math.min(first.high, last.high)];
      const across: Axis = along === 'x' ? 'y' : 'x';
      const spots = [
        low,
        high,
        ...walls[along].flatMap((r) => [r[along], r[along] + r[SIZE[along]]]),
      ]
        .filter((at) => at >= low && at <= high)
        .sort((p, q) => Math.abs(p - first.from) - Math.abs(q - first.from));
      for (const at of spots) {
        const on = (k: number) =>
          ({ [along]: at, [across]: parts[k][0][across] }) as unknown as Point;
        const join = [on(i), on(j)] as const;
        const [head, tail] = [
          [...points.slice(0, i + 1), join[0]],
          [join[1], ...points.slice(j + 1)],
        ];
        const next = [...head, ...tail];
        if (lengthOf(next) > lengthOf(best) - 1) continue;
        if (walls[along].some((r) => rectsIntersect(box(...join), r))) continue;
        const kept = [...segments(head), ...segments(tail)];
        if (label && !kept.some(([c, d]) => rectsIntersect(box(c, d, CLEAR), label))) continue;
        if (crossings(next, others) > allowed) continue;
        best = next;
      }
    }
  }
  return best === points ? points : shortcut(tidy(best), around);
}

// Label box beside a line that runs from `a` to `b`, with its middle at `at`. It goes below or to
// the right of the line, or to the opposite side with `flip`.
export function labelBeside(
  a: Point,
  b: Point,
  at: Point,
  flip = false
): NonNullable<EdgeRoute['label']> {
  const offset = flip ? -LABEL_OFFSET : LABEL_OFFSET;
  return Math.abs(a.y - b.y) < 1
    ? { x: at.x, y: a.y + offset, side: flip ? 'top' : 'bottom' }
    : { x: a.x + offset, y: at.y, side: flip ? 'left' : 'right' };
}

// Spots for a label near both ends and at the middle of every part of a line, on either side of it.
const spotsBeside = (points: Point[], text: string) =>
  segments(points).flatMap(([a, b]) => {
    const along: Axis = Math.abs(a.y - b.y) < 1 ? 'x' : 'y';
    const inset = Math.sign(b[along] - a[along]) * (CLEAR + edgeLabelSize(text)[SIZE[along]] / 2);
    return [a[along] + inset, (a[along] + b[along]) / 2, b[along] - inset].flatMap((middle) =>
      [false, true].map((flip) => labelBeside(a, b, { ...a, [along]: middle }, flip))
    );
  });

// Whether a label sticks out past the end of a part of the line that is long enough for it.
function hangsOver(label: Rect, side: NodeSide, points: Point[]): boolean {
  const along: Axis = side === 'top' || side === 'bottom' ? 'x' : 'y';
  const size = label[SIZE[along]];
  const beside = segments(points)
    .filter(([a, b]) => Math.abs(a[along] - b[along]) >= size + 2 * CLEAR)
    .map(([a, b]) => box(a, b))
    .filter((part) => rectsIntersect(inflate(part, LABEL_OFFSET + 1), label));
  return (
    beside.length > 0 &&
    !beside.some(
      (part) =>
        part[along] <= label[along] && part[along] + part[SIZE[along]] >= label[along] + size
    )
  );
}

// Edits routes and handles in place. An end stays as it was when no clear spot is found.
export function arcBackEdges(
  turns: ReadonlyArray<Turn>,
  routes: Record<string, EdgeRoute>,
  handles: Record<string, { sourceHandle: NodeSide; targetHandle: NodeSide }>,
  texts: ReadonlyMap<string, string>,
  { flow, before, after, blocked, holders, wrapped }: Scene
): void {
  const cross: Axis = flow === 'x' ? 'y' : 'x';
  const at = (f: number, c: number): Point => (flow === 'x' ? { x: f, y: c } : { x: c, y: f });

  const linesBut = (id: string) =>
    Object.entries(routes)
      .filter(([other]) => other !== id)
      .map(([, route]) => route.points);
  const labelsBut = (id?: string) =>
    [...texts].flatMap(([edgeId, text]) => {
      const rect = edgeId !== id && routes[edgeId] && labelRect(routes[edgeId], text);
      return rect ? [rect] : [];
    });

  // Straight line between two parts that sit side by side across the flow. null if something is in
  // the way or they do not face each other.
  const direct = ({ id, source, target, corners }: Turn): EdgeRoute | null => {
    const [near, far] = source[cross] < target[cross] ? [source, target] : [target, source];
    const [from, to] = [near[cross] + near[SIZE[cross]], far[cross]];
    const middle = (r: Rect) => r[flow] + r[SIZE[flow]] / 2;
    const f = [middle(source), middle(target)].find((m) =>
      [
        { node: source, cornersOnly: corners.source },
        { node: target, cornersOnly: corners.target },
      ].every(({ node, cornersOnly }) =>
        cornersOnly
          ? Math.abs(m - middle(node)) < 1
          : Math.abs(m - middle(node)) <= node[SIZE[flow]] / 2 - CORNER
      )
    );
    if (f === undefined || to - from < STUB) return null;

    const line = [at(f, from), at(f, to)] as const;
    const others = linesBut(id);
    const taken = [...blocked, ...labelsBut(id)];
    const outside = box(at(f, from + CLEAR + 1), at(f, to - CLEAR - 1), CLEAR);
    if (taken.some((r) => rectsIntersect(outside, r))) return null;
    const beside = box(...line, TRACK_GAP);
    if (others.flatMap(segments).some(([c, d]) => rectsIntersect(beside, box(c, d)))) return null;

    const points = source === near ? [...line] : [line[1], line[0]];
    const text = texts.get(id);
    if (!routes[id].label || !text) return { ...routes[id], points };
    const label = labelBeside(...line, at(f, (from + to) / 2));
    const route = { ...routes[id], points, label };
    const rect = labelRect(route, text)!;
    if (rect[SIZE[cross]] + 2 * CLEAR > to - from) return null;
    const hits = [...taken, ...others.flatMap(segments).map(([c, d]) => box(c, d, CLEAR))];
    return hits.some((r) => rectsIntersect(rect, r)) ? null : route;
  };

  // `points` starts at the node. `sign` is the way the track runs from there along the flow.
  const turnEnd = (points: Point[], node: Rect, id: string, sign: 1 | -1, cornersOnly: boolean) => {
    const [start, corner, bend, next] = points;
    if (!next || Math.abs(start[cross] - corner[cross]) > 1) return null;
    const track = bend[cross];
    const near = node[cross];
    const far = near + node[SIZE[cross]];
    if (Math.abs(bend[flow] - corner[flow]) > 1 || Math.abs(next[cross] - track) > 1) return null;
    if (track > near - STUB && track < far + STUB) return null;
    const side = track > far ? after : before;
    const edge = track > far ? far : near;

    const others = linesBut(id);
    const avoid = [...blocked, ...labelsBut(), ...holders.filter((h) => !rectContains(h, node))];
    const own = routes[id].label;
    const allowed = crossings([start, corner, bend, next], others);

    const crowded = (a: Point, b: Point) =>
      others.some((o) =>
        segments(o).some(
          ([c, d]) =>
            Math.abs(c[flow] - d[flow]) < 1 && rectsIntersect(box(a, b, TRACK_GAP), box(c, d))
        )
      );

    for (const spot of cornersOnly ? SPOTS.slice(0, 1) : SPOTS) {
      const f = node[flow] + node[SIZE[flow]] * spot;
      const inset = Math.min(f - node[flow], node[flow] + node[SIZE[flow]] - f);
      if (inset < Math.min(CORNER, node[SIZE[flow]] / 2)) continue;
      // The new end meets the track that the layout already kept clear.
      if ((next[flow] - f) * sign < CORNER) continue;
      if (own && (own[flow] - f) * sign < CLEAR) continue;
      const stub = [at(f, edge), at(f, track)];
      const outside = [at(f, edge + Math.sign(track - edge) * (CLEAR + 1)), stub[1]] as const;
      if (avoid.some((r) => rectsIntersect(box(...outside, CLEAR), r))) continue;
      if (crowded(...outside) || crossings([...stub, next], others) > allowed) continue;
      return { points: [...stub, ...points.slice(3)], side };
    }

    // The side is taken, for example by the name of a boundary. Keep the end where it is, and turn
    // at the first clear spot past the node instead of past everything around it.
    const borders = holders.flatMap((h) =>
      [h[flow], h[flow] + h[SIZE[flow]]].map((f) =>
        box(at(f, h[cross]), at(f, h[cross] + h[SIZE[cross]]))
      )
    );
    let f = start[flow] - sign * STUB;
    while ((f - corner[flow]) * sign > CLEAR && !(own && (own[flow] - f) * sign < CLEAR)) {
      const turn = [at(f, start[cross]), at(f, track)] as const;
      const hit = [...avoid, ...borders].find((r) => rectsIntersect(box(...turn, CLEAR), r));
      if (hit) {
        f = sign < 0 ? hit[flow] + hit[SIZE[flow]] + CLEAR + 1 : hit[flow] - CLEAR - 1;
      } else if (crowded(...turn) || crossings([start, ...turn, next], others) > allowed) {
        f -= sign * TRACK_GAP;
      } else {
        return { points: [start, ...turn, ...points.slice(3)], side: null };
      }
    }
    return null;
  };

  const arc = ({ id, source, target, corners }: Turn) => {
    const start = turnEnd(routes[id].points, source, id, -1, corners.source);
    if (start) {
      routes[id] = { ...routes[id], points: start.points };
      if (start.side) handles[id] = { ...handles[id], sourceHandle: start.side };
    }
    const end = turnEnd([...routes[id].points].reverse(), target, id, 1, corners.target);
    if (end) {
      routes[id] = { ...routes[id], points: end.points.reverse() };
      if (end.side) handles[id] = { ...handles[id], targetHandle: end.side };
    }
  };
  // Where a flow is cut, a target beside the source is not ahead either: its ends face each other
  // across the flow.
  const notAhead = turns.filter(
    ({ id, source, target }) =>
      routes[id] &&
      (wrapped
        ? target[flow] < source[flow] + source[SIZE[flow]]
        : target[flow] + target[SIZE[flow]] <= source[flow])
  );
  notAhead.forEach(arc);
  if (!wrapped) return;

  // One line that gets shorter can clear the way for another. Each round starts from the full route,
  // so an early shortcut does not hide a better one.
  const full = new Map(Object.entries(routes).map(([id, { points }]) => [id, tidy(points)]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const turn of turns) {
      const { id, source, target } = turn;
      const route = routes[id];
      if (!route) continue;
      const straight = direct(turn);
      if (straight && lengthOf(straight.points) < lengthOf(route.points) - 1) {
        routes[id] = straight;
        const down = source[cross] < target[cross];
        handles[id] = {
          sourceHandle: down ? after : before,
          targetHandle: down ? before : after,
        };
        changed = true;
        continue;
      }
      const around = (h: Rect) => rectContains(h, source) || rectContains(h, target);
      const others = linesBut(id);
      const points = shortcut(full.get(id)!, {
        avoid: [...blocked, ...labelsBut(id), ...holders.filter((h) => !around(h))],
        others,
        borders: holders.filter(around).map(outline),
        label: labelRect(route, texts.get(id) ?? ''),
      });
      if (lengthOf(points) > lengthOf(route.points) - 1) continue;
      if (crossings(points, others) > crossings(route.points, others)) continue;
      routes[id] = { ...route, points };
      changed = true;
    }
  }

  // An end that another line blocked before may be free now.
  for (const turn of notAhead) {
    const [route, ends] = [routes[turn.id], handles[turn.id]];
    arc(turn);
    routes[turn.id] = { ...routes[turn.id], points: tidy(routes[turn.id].points) };
    if (lengthOf(routes[turn.id].points) < lengthOf(route.points)) continue;
    routes[turn.id] = route;
    handles[turn.id] = ends;
  }

  for (const [id, text] of texts) {
    const route = routes[id];
    const rect = route && labelRect(route, text);
    if (!rect || !route.label?.side) continue;
    const drawn = Object.values(routes).flatMap(({ points }) => segments(points));
    const taken = [...blocked, ...labelsBut(id), ...drawn.map(([a, b]) => box(a, b))];
    const isClear = (r: Rect) => !taken.some((t) => rectsIntersect(r, t));
    const hangs = hangsOver(rect, route.label.side, route.points);
    if (isClear(rect) && !hangs) continue;
    const away = ({ x, y }: Point) => Math.abs(x - route.label!.x) + Math.abs(y - route.label!.y);
    const label = spotsBeside(route.points, text)
      .sort((a, b) => away(a) - away(b))
      .find((spot) => {
        const next = labelRect({ label: spot }, text)!;
        return isClear(next) && !(hangs && hangsOver(next, spot.side!, route.points));
      });
    if (label) routes[id] = { ...route, label };
  }
}
