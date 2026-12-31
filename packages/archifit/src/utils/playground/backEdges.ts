// Turns the ends of backward edges so that a loop reads as an arc above or below the flow.
// The layout routes them out of the forward side and into the entry side, which wraps both nodes.

import type { EdgeRoute, NodeSide } from '@/types/playground';

import { edgeLabelSize } from './edgePath';
import { rectContains, rectsIntersect, type Rect } from './geometry';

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
}

const SIZE = { x: 'width', y: 'height' } as const;
// Clear space beside a line, and between two lines that run side by side
const CLEAR = 8;
const TRACK_GAP = 14;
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

function crossings(points: Point[], others: Point[][]): number {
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

export function labelRect({ label }: EdgeRoute, text: string): Rect | null {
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

// Edits routes and handles in place. An end stays as it was when no clear spot is found.
export function arcBackEdges(
  turns: ReadonlyArray<Turn>,
  routes: Record<string, EdgeRoute>,
  handles: Record<string, { sourceHandle: NodeSide; targetHandle: NodeSide }>,
  texts: ReadonlyMap<string, string>,
  { flow, before, after, blocked, holders }: Scene
): void {
  const cross: Axis = flow === 'x' ? 'y' : 'x';
  const at = (f: number, c: number): Point => (flow === 'x' ? { x: f, y: c } : { x: c, y: f });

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

    const others = Object.entries(routes)
      .filter(([other]) => other !== id)
      .map(([, route]) => route.points);
    const labels = [...texts].flatMap(([edgeId, text]) => {
      const rect = routes[edgeId] && labelRect(routes[edgeId], text);
      return rect ? [rect] : [];
    });
    const avoid = [...blocked, ...labels, ...holders.filter((h) => !rectContains(h, node))];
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

  for (const { id, source, target, corners } of turns) {
    const route = routes[id];
    // A target beside the source is not ahead either: its ends face each other across the flow.
    if (!route || target[flow] >= source[flow] + source[SIZE[flow]]) continue;
    const start = turnEnd(route.points, source, id, -1, corners.source);
    if (start) {
      routes[id] = { ...route, points: start.points };
      if (start.side) handles[id] = { ...handles[id], sourceHandle: start.side };
    }
    const end = turnEnd([...routes[id].points].reverse(), target, id, 1, corners.target);
    if (end) {
      routes[id] = { ...routes[id], points: end.points.reverse() };
      if (end.side) handles[id] = { ...handles[id], targetHandle: end.side };
    }
  }
}
