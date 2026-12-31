// Turns the ends of lines that lead back so that a loop reads as an arc above or below the flow. The
// layout routes every line out of the forward side and into the entry side, which wraps both nodes.
// It also sends some lines around the drawing, so those take the short way instead.

import type { EdgeRoute, NodeSide } from '@/types/playground';

import { edgeLabelSize } from './edgePath';
import { boundsOf, inflate, rectContains, rectsIntersect, type Rect } from './geometry';

export type Point = { x: number; y: number };
export type Axis = 'x' | 'y';

export interface Turn {
  id: string;
  source: Rect;
  target: Rect;
  // Ends that may meet the node only at the middle of a side
  corners: { source: boolean; target: boolean };
}

interface Drawn {
  routes: Record<string, EdgeRoute>;
  texts: ReadonlyMap<string, string>;
  // Areas a line must not enter: parts, reason text, holder titles
  blocked: ReadonlyArray<Rect>;
  // Frames and boundaries. A line may leave the ones around its node, not enter others.
  holders: ReadonlyArray<Rect>;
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
  // Whether to take the short way too
  shorten: boolean;
  // Whether the flow is cut into several rows or columns. Only read when lines take the short way.
  wrapped: boolean;
}

const AXES = ['x', 'y'] as const;
export const SIZE = { x: 'width', y: 'height' } as const;
// Clear space beside a line, and between two lines that run side by side
export const CLEAR = 8;
export const TRACK_GAP = 14;
// Room that the layout keeps between a line and a part, and that lines side by side get if they can
export const LINE_ROOM = 24;
// From a line to the label beside it
export const LABEL_OFFSET = 3;
// Keeps ends off node corners
const CORNER = 20;
// Room for the arrowhead and the bend
export const STUB = 20;
// Spots along a node side, from the middle outward
const SPOTS = [0.5, 0.35, 0.65, 0.2, 0.8];

const segments = (points: Point[]) => points.slice(1).map((p, i) => [points[i], p] as const);
export const box = (a: Point, b: Point, pad = 0): Rect => ({
  x: Math.min(a.x, b.x) - pad,
  y: Math.min(a.y, b.y) - pad,
  width: Math.abs(a.x - b.x) + 2 * pad,
  height: Math.abs(a.y - b.y) + 2 * pad,
});

export const outline = ({ x, y, width, height }: Rect): Point[] => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
  { x, y },
];

// Every line is compared with every other one many times, so its boxes are built once. No code may
// change a list of points after this has seen it.
const known = new WeakMap<Point[], { parts: Rect[]; bounds: Rect }>();
export function boxesOf(points: Point[]) {
  let boxes = known.get(points);
  if (!boxes) {
    const parts = segments(points).map(([a, b]) => box(a, b));
    boxes = { parts, bounds: boundsOf(parts) };
    known.set(points, boxes);
  }
  return boxes;
}

export const touches = (points: Point[], area: Rect) => {
  const { parts, bounds } = boxesOf(points);
  return rectsIntersect(bounds, area) && parts.some((part) => rectsIntersect(part, area));
};

export const crossings = (points: Point[], others: ReadonlyArray<Point[]>): number => {
  const parts = others.flatMap((other) => boxesOf(other).parts);
  return boxesOf(points).parts.reduce(
    (sum, part) => sum + parts.filter((other) => rectsIntersect(part, other)).length,
    0
  );
};

// Compares whole layouts. A part that meets the same line twice counts once.
export const crossingCount = (lines: Point[][]): number =>
  lines.reduce(
    (sum, line, i) =>
      sum +
      boxesOf(line).parts.reduce(
        (n, part) => n + lines.slice(i + 1).filter((o) => touches(o, part)).length,
        0
      ),
    0
  );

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

export const lengthOf = (points: Point[]) =>
  segments(points).reduce((sum, [a, b]) => sum + Math.abs(a.x - b.x) + Math.abs(a.y - b.y), 0);

// Whether a line runs far around instead of straight to its end
export const goesAround = (points: Point[]) => {
  const [start, end] = [points[0], points[points.length - 1]];
  return lengthOf(points) > 1.5 * lengthOf([start, end]) + 200;
};

// Steps in the middle of a line that are too short to read as a turn
export const smallSteps = (points: Point[]) =>
  segments(points)
    .slice(1, -1)
    .filter(([a, b]) => lengthOf([a, b]) < STUB).length;

// Whether a line comes closer to an area than lines come to each other, and did not before
export const comesClose = (points: Point[], before: Point[], areas: ReadonlyArray<Rect>) =>
  areas
    .map((r) => inflate(r, TRACK_GAP - 1))
    .some((r) => touches(points, r) && !touches(before, r));

// Leaves out repeated points and points where the line does not turn.
const tidy = (points: Point[]) =>
  points.reduce<Point[]>((kept, p) => {
    const [a, b] = kept.slice(-2);
    const straight = b && AXES.some((k) => [a, b].every((q) => Math.abs(q[k] - p[k]) < 1));
    return [...(straight ? kept.slice(0, -1) : kept), p];
  }, []);

const alongOf = (a: Point, b: Point): Axis => (Math.abs(a.y - b.y) < 1 ? 'x' : 'y');
const acrossOf = (along: Axis): Axis => (along === 'x' ? 'y' : 'x');

const isBeside = (label: Rect, parts: ReadonlyArray<readonly [Point, Point]>) =>
  parts.some(([a, b]) => rectsIntersect(box(a, b, CLEAR), label));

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
export function shortcut(
  points: Point[],
  { avoid, others, borders, label }: Around,
  room = CLEAR
): Point[] {
  const wallsAcross = (along: Axis) => [
    ...avoid.map((r) => inflate(r, room)),
    ...[...others, ...borders]
      .flatMap((line) => boxesOf(line).parts)
      .filter((part) => part[SIZE[along]] < 1)
      .map((part) => inflate(part, TRACK_GAP)),
    // A join ends on the line, which is closer to the label than other lines may come.
    ...(label
      ? [{ ...label, [along]: label[along] - CLEAR, [SIZE[along]]: label[SIZE[along]] + 2 * CLEAR }]
      : []),
  ];
  const walls = { x: wallsAcross('x'), y: wallsAcross('y') };
  const edgesOf = (along: Axis) =>
    walls[along].flatMap((r) => [r[along], r[along] + r[SIZE[along]]]);
  const edges = { x: edgesOf('x'), y: edgesOf('y') };

  const joinOnce = (line: Point[]): Point[] => {
    const parts = segments(line);
    // Where a join may meet a part, from its start. The ends keep room for the arrowhead and the
    // bend.
    const reach = (i: number, along: Axis) => {
      const [a, b] = parts[i].map((p) => p[along]);
      const way = Math.sign(b - a);
      const from = i === 0 ? a + way * STUB : a;
      const to = i === parts.length - 1 ? b - way * STUB : b;
      return (to - from) * way < 0
        ? null
        : { from, low: Math.min(from, to), high: Math.max(from, to) };
    };
    const allowed = crossings(line, others);

    let best = line;
    let saved = 1;
    for (let i = 0; i < parts.length; i++) {
      const along = alongOf(...parts[i]);
      const across = acrossOf(along);
      const first = reach(i, along);
      if (!first) continue;
      for (let j = i + 2; j < parts.length; j++) {
        const last = alongOf(...parts[j]) === along ? reach(j, along) : null;
        if (!last) continue;
        const [low, high] = [Math.max(first.low, last.low), Math.min(first.high, last.high)];
        if (low > high) continue;
        const on = (k: number, at: number) =>
          ({ [along]: at, [across]: parts[k][0][across] }) as unknown as Point;
        const between = lengthOf(line.slice(i, j + 2));
        const saves = (at: number) =>
          between - lengthOf([line[i], on(i, at), on(j, at), line[j + 1]]);
        const inWay = walls[along].filter((r) => rectsIntersect(box(on(i, low), on(j, high)), r));
        const spots = [low, high, ...edges[along]]
          .filter((at) => at >= low && at <= high && saves(at) >= saved)
          .sort((p, q) => Math.abs(p - first.from) - Math.abs(q - first.from));
        for (const at of spots) {
          if (saves(at) < saved) continue;
          const join = [on(i, at), on(j, at)] as const;
          if (inWay.some((r) => rectsIntersect(box(...join), r))) continue;
          const [head, tail] = [
            [...line.slice(0, i + 1), join[0]],
            [join[1], ...line.slice(j + 1)],
          ];
          const kept = [...segments(head), ...segments(tail)];
          if (label && !isBeside(label, kept)) continue;
          const next = [...head, ...tail];
          if (crossings(next, others) > allowed) continue;
          best = next;
          saved = saves(at) + 1;
        }
      }
    }
    return best;
  };

  for (;;) {
    const next = joinOnce(points);
    if (next === points) return points;
    points = tidy(next);
  }
}

// Moves part `i` of a line sideways to `to`, and the label with it if it would lose its line. null if
// something is in the way. The first and the last part stay where they meet their node.
function slide(
  route: EdgeRoute,
  text: string,
  i: number,
  to: number,
  { avoid, others, borders }: Omit<Around, 'label'>
): EdgeRoute | null {
  const { points } = route;
  if (i < 1 || i > points.length - 3) return null;
  const along = alongOf(points[i], points[i + 1]);
  const across = acrossOf(along);
  const next = points.map((p, k) => (k === i || k === i + 1 ? { ...p, [across]: to } : p));
  const isClear = (a: Point, b: Point) => {
    const thin = SIZE[acrossOf(alongOf(a, b))];
    const runsBeside = (lines: ReadonlyArray<Point[]>, gap: number) =>
      lines.some((line) =>
        boxesOf(line).parts.some((part) => part[thin] < 1 && rectsIntersect(box(a, b, gap), part))
      );
    return (
      !avoid.some((r) => rectsIntersect(box(a, b, CLEAR), r)) &&
      !runsBeside(others, TRACK_GAP) &&
      !runsBeside(borders, CLEAR)
    );
  };
  if (!isClear(next[i], next[i + 1])) return null;
  for (const [end, corner] of [
    [i - 1, i],
    [i + 2, i + 1],
  ]) {
    const [was, is] = [points, next].map((line) => line[corner][across] - line[end][across]);
    const isEnd = end === 0 || end === points.length - 1;
    if (isEnd && is * Math.sign(was) < Math.min(STUB, Math.abs(was))) return null;
    const isShorter = is * was >= 0 && Math.abs(is) <= Math.abs(was);
    if (!isShorter && !isClear(points[corner], next[corner])) return null;
  }
  if (crossings(next, others) > crossings(points, others)) return null;

  // Two parts that run back over each other become one, which may end before the label.
  const kept = tidy(next);
  const { label } = route;
  if (!label) return { ...route, points: kept };
  const hits = [...avoid, ...others.flatMap((o) => boxesOf(o).parts)];
  const spot = [label, { ...label, [across]: label[across] + to - points[i][across] }].find((l) => {
    const rect = labelRect({ label: l }, text)!;
    return (
      isBeside(rect, segments(kept)) &&
      !touches(kept, rect) &&
      (l === label || !hits.some((r) => rectsIntersect(r, rect)))
    );
  });
  return spot ? { ...route, points: kept, label: spot } : null;
}

// Brings a part in line with the one after the next, which leaves out the step between them.
function straighten(route: EdgeRoute, text: string, around: Omit<Around, 'label'>): EdgeRoute {
  const { points } = route;
  for (let i = 1; i < points.length - 2; i++) {
    const across = acrossOf(alongOf(points[i], points[i + 1]));
    for (const other of [points[i - 2], points[i + 3]]) {
      const next = other && slide(route, text, i, other[across], around);
      if (!next || lengthOf(next.points) > lengthOf(points) + 0.01) continue;
      return straighten(next, text, around);
    }
  }
  return route;
}

// Parts of other lines that run beside a part, as a line across it and how much room is missing
export const squeezed = (a: Point, b: Point, others: ReadonlyArray<Point[]>) => {
  const across = acrossOf(alongOf(a, b));
  return others.flatMap((line) =>
    boxesOf(line)
      .parts.filter(
        (part) => part[SIZE[across]] < 1 && rectsIntersect(box(a, b, LINE_ROOM - 0.5), part)
      )
      .map((part) => ({
        at: part[across],
        missing: LINE_ROOM - Math.abs(part[across] - a[across]),
      }))
  );
};
const missingRoom = (points: Point[], others: ReadonlyArray<Point[]>) =>
  segments(points)
    .flatMap(([a, b]) => squeezed(a, b, others))
    .reduce((sum, { missing }) => sum + missing, 0);

// Moves the part of a line that gains most from it away from lines that run close beside it. The line
// gets no longer than `limit`.
function spread(
  route: EdgeRoute,
  text: string,
  around: Omit<Around, 'label'>,
  limit: number
): EdgeRoute {
  const { points } = route;
  const { others } = around;
  const steps = (line: Point[]) =>
    segments(line).filter(([a, b]) => lengthOf([a, b]) < STUB).length;
  let best = route;
  let missing = missingRoom(points, others);
  for (let i = 1; missing > 0 && i < points.length - 2; i++) {
    const across = acrossOf(alongOf(points[i], points[i + 1]));
    const beside = squeezed(points[i], points[i + 1], others);
    const tracks = beside.flatMap(({ at }) => [at - LINE_ROOM, at + LINE_ROOM]);
    const isTight = beside.some((line) => line.missing > LINE_ROOM - TRACK_GAP);
    for (const to of tracks) {
      if (Math.abs(to - points[i][across]) > LINE_ROOM) continue;
      const next = slide(route, text, i, to, around);
      if (!next || lengthOf(next.points) > limit || steps(next.points) > steps(points)) continue;
      if (!isTight && comesClose(next.points, points, around.avoid)) continue;
      const left = missingRoom(next.points, others);
      if (left > missing - 1) continue;
      best = next;
      missing = left;
    }
  }
  return best;
}

// Label box beside a line that runs from `a` to `b`, with its middle at `at`. It goes below or to
// the right of the line, or to the opposite side with `flip`.
function labelBeside(a: Point, b: Point, at: Point, flip = false): NonNullable<EdgeRoute['label']> {
  const offset = flip ? -LABEL_OFFSET : LABEL_OFFSET;
  return Math.abs(a.y - b.y) < 1
    ? { x: at.x, y: a.y + offset, side: flip ? 'top' : 'bottom' }
    : { x: a.x + offset, y: at.y, side: flip ? 'left' : 'right' };
}

// Beside the start of the line, where the layout puts an answer in a flow that is not cut
function answerSpot([start, bend]: Point[], text: string) {
  const { width, height } = edgeLabelSize(text);
  const after = (from: number, to: number, size: number) =>
    from + Math.sign(to - from) * (2 + size / 2);
  const at = { x: after(start.x, bend.x, width), y: after(start.y, bend.y, height) };
  return labelBeside(start, bend, at);
}

// Spots for a label near both ends and at the middle of every part of a line, on either side of it.
export const spotsBeside = (points: Point[], text: string) =>
  segments(points).flatMap(([a, b]) => {
    const along: Axis = Math.abs(a.y - b.y) < 1 ? 'x' : 'y';
    const inset = Math.sign(b[along] - a[along]) * (CLEAR + edgeLabelSize(text)[SIZE[along]] / 2);
    return [a[along] + inset, (a[along] + b[along]) / 2, b[along] - inset].flatMap((middle) =>
      [false, true].map((flip) => labelBeside(a, b, { ...a, [along]: middle }, flip))
    );
  });

// Whether a label sticks out past the end of a part of the line that is long enough for it.
export function hangsOver(label: Rect, side: NodeSide, points: Point[]): boolean {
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

// The lines and labels as they are now, and what is around them
function viewOf({ routes, texts, blocked, holders }: Drawn) {
  const labels = new Map<EdgeRoute, Rect | null>();
  const labelOf = (id: string) => {
    const [route, text] = [routes[id], texts.get(id)];
    if (!route || text === undefined) return null;
    if (!labels.has(route)) labels.set(route, labelRect(route, text));
    return labels.get(route)!;
  };
  const inside = (r: Rect, area?: Rect) => !area || rectsIntersect(r, area);
  const linesBut = (id: string, area?: Rect) =>
    Object.keys(routes).flatMap((other) => {
      const { points } = routes[other];
      return other !== id && inside(boxesOf(points).bounds, area) ? [points] : [];
    });
  const labelsBut = (id?: string, area?: Rect) =>
    [...texts.keys()].flatMap((other) => {
      const rect = other === id ? null : labelOf(other);
      return rect && inside(rect, area) ? [rect] : [];
    });
  // Frames and boundaries that a line between two parts has no reason to enter
  const foreign = ({ source, target }: Turn) =>
    holders.filter((h) => !rectContains(h, source) && !rectContains(h, target));

  const aroundOf = (turn: Turn, area?: Rect) => ({
    avoid: [...blocked, ...labelsBut(turn.id, area), ...foreign(turn)].filter((r) =>
      inside(r, area)
    ),
    others: linesBut(turn.id, area),
    borders: holders
      .filter((h) => rectContains(h, turn.source) || rectContains(h, turn.target))
      .map(outline),
  });
  return { labelOf, linesBut, labelsBut, foreign, aroundOf };
}

// Edits routes and handles in place. An end stays as it was when no clear spot is found.
export function arcBackEdges(
  turns: ReadonlyArray<Turn>,
  routes: Record<string, EdgeRoute>,
  handles: Record<string, { sourceHandle: NodeSide; targetHandle: NodeSide }>,
  texts: ReadonlyMap<string, string>,
  { flow, before, after, blocked, holders, shorten, wrapped }: Scene
): void {
  const cross: Axis = flow === 'x' ? 'y' : 'x';
  const at = (f: number, c: number): Point => (flow === 'x' ? { x: f, y: c } : { x: c, y: f });

  const { labelOf, linesBut, labelsBut, foreign, aroundOf } = viewOf({
    routes,
    texts,
    blocked,
    holders,
  });

  // Straight line between two parts that sit side by side across the flow. null if something is in
  // the way or they do not face each other.
  const direct = (turn: Turn, area: Rect): EdgeRoute | null => {
    const { id, source, target, corners } = turn;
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
    const others = linesBut(id, area);
    const taken = [...blocked, ...labelsBut(id, area)];
    const outside = box(at(f, from + CLEAR + 1), at(f, to - CLEAR - 1), CLEAR);
    if ([...taken, ...foreign(turn)].some((r) => rectsIntersect(outside, r))) return null;
    const beside = box(...line, TRACK_GAP);
    if (others.some((o) => touches(o, beside))) return null;

    const points = source === near ? [...line] : [line[1], line[0]];
    const text = texts.get(id);
    if (!routes[id].label || !text) return { ...routes[id], points };
    const label = labelBeside(...line, at(f, (from + to) / 2));
    const route = { ...routes[id], points, label };
    const rect = labelRect(route, text)!;
    if (rect[SIZE[cross]] + 2 * CLEAR > to - from) return null;
    const room = inflate(rect, CLEAR);
    const covered =
      taken.some((r) => rectsIntersect(rect, r)) || others.some((o) => touches(o, room));
    return covered ? null : route;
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
        boxesOf(o).parts.some(
          (part) => part[SIZE[flow]] < 1 && rectsIntersect(box(a, b, TRACK_GAP), part)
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
  const cut = shorten && wrapped;
  if (cut) {
    // Where the flow is cut, the layout leaves an answer in a corner of the frame, far from its line.
    for (const { id, corners } of turns) {
      const route = routes[id];
      if (!corners.source || !route?.label) continue;
      routes[id] = { ...route, label: answerSpot(route.points, texts.get(id) ?? '') };
    }
  }

  // Where a flow is cut, a target beside the source is not ahead either: its ends face each other
  // across the flow.
  const notAhead = turns.filter(
    ({ id, source, target }) =>
      routes[id] &&
      (cut
        ? target[flow] < source[flow] + source[SIZE[flow]]
        : target[flow] + target[SIZE[flow]] <= source[flow])
  );
  if (cut || !shorten) notAhead.forEach(arc);
  if (!shorten) return;

  // Where the flow is not cut, only lines that go around change. The others keep the even tracks that
  // the layout gave them.
  const loose = turns.filter(({ id }) => routes[id] && (cut || goesAround(routes[id].points)));

  // Everything that can change how a line runs is inside `area`, so a line is looked at again only
  // when another one changes there. Each time it starts from the full route, so an early shortcut
  // does not hide a better one.
  const open = loose.map((turn) => {
    const full = tidy(routes[turn.id].points);
    const { width, height } = edgeLabelSize(texts.get(turn.id) ?? '');
    const reach = boundsOf([boxesOf(full).bounds, turn.source, turn.target]);
    return { turn, full, area: inflate(reach, Math.max(width, height) + 2 * TRACK_GAP) };
  });
  const stale = new Set(open);
  const replace = (id: string, route: EdgeRoute) => {
    const before = [boxesOf(routes[id].points).bounds, labelOf(id)];
    routes[id] = route;
    const changed = [...before, boxesOf(route.points).bounds, labelOf(id)];
    for (const other of open) {
      if (other.turn.id !== id && changed.some((r) => r && rectsIntersect(r, other.area))) {
        stale.add(other);
      }
    }
  };
  while (stale.size > 0) {
    for (const line of open.filter((o) => stale.has(o))) {
      stale.delete(line);
      const { turn, full, area } = line;
      const { id, source, target } = turn;
      const route = routes[id];
      const straight = direct(turn, area);
      if (straight && lengthOf(straight.points) < lengthOf(route.points) - 1) {
        const down = source[cross] < target[cross];
        handles[id] = {
          sourceHandle: down ? after : before,
          targetHandle: down ? before : after,
        };
        replace(id, straight);
        continue;
      }
      const around = aroundOf(turn, area);
      const label = labelOf(id);
      let points = shortcut(full, { ...around, label }, cut ? CLEAR : TRACK_GAP);
      // Closer to a part is worth it only to end the way around.
      if (!cut && goesAround(points)) {
        const closer = shortcut(full, { ...around, label });
        if (!goesAround(closer)) points = closer;
      }
      if (lengthOf(points) > lengthOf(route.points) - 1) continue;
      if (crossings(points, around.others) > crossings(route.points, around.others)) continue;
      if (!cut && smallSteps(points) > smallSteps(route.points)) continue;
      replace(id, { ...route, points });
    }
  }

  // An end that another line blocked before may be free now.
  for (const turn of notAhead.filter((t) => loose.includes(t))) {
    const [route, ends] = [routes[turn.id], handles[turn.id]];
    arc(turn);
    routes[turn.id] = { ...routes[turn.id], points: tidy(routes[turn.id].points) };
    if (lengthOf(routes[turn.id].points) < lengthOf(route.points)) continue;
    routes[turn.id] = route;
    handles[turn.id] = ends;
  }
  settleLines(loose, new Map(open.map(({ turn, full }) => [turn.id, lengthOf(full)])), {
    routes,
    texts,
    blocked,
    holders,
  });
}

// The last step for lines that changed: clears their labels, takes out small steps and gives them room.
// `longest` is how long each line may get. Edits routes in place.
export function settleLines(
  turns: ReadonlyArray<Turn>,
  longest: ReadonlyMap<string, number>,
  drawn: Drawn
): void {
  const { routes, texts, blocked } = drawn;
  const { labelOf, labelsBut, aroundOf } = viewOf(drawn);
  // Moves each label that a line runs behind, or that sticks out, to the nearest clear spot.
  const clearLabels = () => {
    for (const { id } of turns) {
      const text = texts.get(id) ?? '';
      const route = routes[id];
      const rect = labelOf(id);
      if (!rect || !route.label?.side) continue;
      const taken = [...blocked, ...labelsBut(id)];
      const drawn = Object.values(routes);
      const isClear = (r: Rect) =>
        !taken.some((t) => rectsIntersect(r, t)) && !drawn.some(({ points }) => touches(points, r));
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
  };

  clearLabels();
  for (const adjust of [straighten, spread, straighten]) {
    for (let isDone = false; !isDone; ) {
      isDone = true;
      for (const turn of turns) {
        const route = routes[turn.id];
        const text = texts.get(turn.id) ?? '';
        const { width, height } = edgeLabelSize(text);
        const area = inflate(boxesOf(route.points).bounds, Math.max(width, height) + 2 * LINE_ROOM);
        const next = adjust(route, text, aroundOf(turn, area), longest.get(turn.id)!);
        if (next === route) continue;
        routes[turn.id] = next;
        isDone = false;
      }
    }
  }
  clearLabels();
}
