// What a drag selects and what a copy of the selection holds. No DOM, so it can be tested.
//
// A drag that covers a whole frame selects the frame as one unit. A drag that covers part of it, or
// that starts inside it, selects the parts inside.

import type { FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import {
  FRAME_TITLE_HEIGHT,
  boundsOf,
  getFrameRect,
  getNodeRect,
  isContainerNode,
  rectContainedByAny,
  rectContains,
  rectsIntersect,
  type Rect,
} from './geometry';
import { carriedActivations } from './sequence';

export interface RectItem {
  id: string;
  rect: Rect;
  // Its name sits in a row above the rect.
  titled?: boolean;
}

export interface MarqueeEdge {
  id: string;
  source: string;
  target: string;
}

export interface MarqueeSelection {
  nodeIds: string[];
  frameIds: string[];
  edgeIds: string[];
}

// The innermost (smallest) frame around a point, or null
function frameAtPoint(p: { x: number; y: number }, frames: ReadonlyArray<RectItem>): string | null {
  const point: Rect = { x: p.x, y: p.y, width: 0, height: 0 };
  let id: string | null = null;
  let bestArea = Infinity;
  for (const f of frames) {
    if (!rectContains(f.rect, point)) continue;
    const area = f.rect.width * f.rect.height;
    if (area < bestArea) {
      id = f.id;
      bestArea = area;
    }
  }
  return id;
}

// start is where the drag began. The frame around it is never selected as a unit.
export function partitionMarqueeSelection(
  marquee: Rect,
  start: { x: number; y: number } | null,
  nodes: ReadonlyArray<RectItem>,
  frames: ReadonlyArray<RectItem>,
  edges: ReadonlyArray<MarqueeEdge>
): MarqueeSelection {
  const scopedId = start ? frameAtPoint(start, frames) : null;
  const covered = frames.filter((f) => f.id !== scopedId && rectContains(marquee, f.rect));
  const coveredRects = covered.map((f) => f.rect);

  // A covered frame stands for the nodes inside it.
  const kept = nodes.filter(
    (n) => rectsIntersect(marquee, n.rect) && !rectContainedByAny(n.rect, coveredRects)
  );
  const keptIds = new Set(kept.map((n) => n.id));
  const edgeIds = edges
    .filter((e) => keptIds.has(e.source) || keptIds.has(e.target))
    .map((e) => e.id);

  return { nodeIds: kept.map((n) => n.id), frameIds: covered.map((f) => f.id), edgeIds };
}

// The diagram as the read-only views need it to select and copy
export interface PickParts {
  nodes: RectItem[];
  // Frames and parts that hold others
  holders: RectItem[];
  edges: MarqueeEdge[];
  // Ids that come along when a holder or a Lifeline is copied
  brings: Record<string, string[]>;
}

export function pickParts(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>
): PickParts {
  const holds = (n: GraphNode) => isContainerNode(n) || n.type === 'seq-fragment';
  const item = (n: GraphNode): RectItem => ({ id: n.id, rect: getNodeRect(n) });
  const holders = [
    ...frames.map((f) => ({ id: f.id, rect: getFrameRect(f), titled: true })),
    ...nodes.filter(holds).map(item),
  ];
  const all = [...holders, ...nodes.filter((n) => !holds(n)).map(item)];
  const brings = [
    ...holders.map(({ id, rect }): [string, string[]] => [
      id,
      all.filter((n) => n.id !== id && rectContains(rect, n.rect)).map((n) => n.id),
    ]),
    ...nodes
      .filter((n) => n.type === 'seq-lifeline')
      .map((n): [string, string[]] => [n.id, carriedActivations(nodes, n, [])]),
  ];
  return {
    nodes: all.slice(holders.length),
    holders,
    edges: edges.map(({ id, source, target }) => ({ id, source, target })),
    brings: Object.fromEntries(brings.filter(([, ids]) => ids.length > 0)),
  };
}

// Everything a copy of the picked parts shows: the parts, what they hold, and the lines between them.
export function copiedParts(
  picked: Iterable<string>,
  { edges, brings }: PickParts
): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const nodeIds = new Set(picked);
  // Ids added on the way are visited too, so Lifelines inside a frame bring their Activations.
  for (const id of nodeIds) for (const inner of brings[id] ?? []) nodeIds.add(inner);
  return {
    nodeIds,
    edgeIds: new Set(
      edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target)).map((e) => e.id)
    ),
  };
}

// The box around the picked parts in diagram units, and how many there are. null for fewer than two.
export function selectionBounds(
  picked: Iterable<string>,
  { nodes, holders }: Pick<PickParts, 'nodes' | 'holders'>
): { rect: Rect; count: number } | null {
  const ids = new Set(picked);
  const rects = [...holders, ...nodes]
    .filter((n) => ids.has(n.id))
    .map(({ rect, titled }) => {
      const above = titled ? FRAME_TITLE_HEIGHT : 0;
      return { ...rect, y: rect.y - above, height: rect.height + above };
    });
  return rects.length < 2 ? null : { rect: boundsOf(rects), count: rects.length };
}
