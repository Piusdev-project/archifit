// What a drag selects and what a copy of the selection holds. No DOM, so it can be tested.
//
// A drag that covers a whole frame selects the frame as one unit. A drag that covers part of it, or
// that starts inside it, selects the parts inside.

import type { FrameNode, GraphEdge, GraphNode, PlaygroundSnapshot } from '@/types/playground';

import { INTERFACE_NAME_HEIGHT, attachedSide } from './component';
import { NODE_DEPTH } from './deployment';
import { textEm } from './edgePath';
import { DATA_SLANT } from './flowchart';
import {
  FRAME_TITLE_HEIGHT,
  boundsOf,
  getFrameRect,
  getNodeRect,
  inflate,
  isContainerNode,
  rectContainedByAny,
  rectContains,
  rectsIntersect,
  type Rect,
} from './geometry';
import { reasonRect } from './layout';
import { carriedActivations } from './sequence';
import type { Diagram } from './shareLink';
import { exportSnapshot } from './snapshot';

export interface RectItem {
  id: string;
  rect: Rect;
  // Set when the part draws outside its rect, such as a name or a reason. Covers all of it.
  drawn?: Rect;
  // How much further out than on other parts its selected outline sits (theme.css).
  outlineRoom?: number;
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

const isSlanted = (node: GraphNode) => node.type === 'fc-step' && node.data.step === 'flow-data';

// What a part draws outside its rect. Sizes match the node components.
function outsideRects(node: GraphNode, edges: ReadonlyArray<GraphEdge>): Rect[] {
  const { x, y, width, height } = getNodeRect(node);
  const rects: Rect[] = [];
  const reason = reasonRect(node);
  if (reason) rects.push(reason);
  if (node.type === 'cmp-interface') {
    const name = 12 * textEm(node.data.label);
    const above = attachedSide(node.id, edges) === 'bottom';
    rects.push({
      x: x + (width - name) / 2,
      y: above ? y - INTERFACE_NAME_HEIGHT : y + height,
      width: name,
      height: INTERFACE_NAME_HEIGHT,
    });
  }
  if (isSlanted(node)) {
    rects.push({ x: x - DATA_SLANT, y, width: width + DATA_SLANT * 2, height });
  }
  if (node.type === 'dep-node') {
    rects.push({ x, y: y - NODE_DEPTH, width: width + NODE_DEPTH, height });
  }
  return rects;
}

export function pickParts(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>
): PickParts {
  const holds = (n: GraphNode) => isContainerNode(n) || n.type === 'seq-fragment';
  const item = (n: GraphNode): RectItem => {
    const rect = getNodeRect(n);
    const outside = outsideRects(n, edges);
    return {
      id: n.id,
      rect,
      ...(outside.length > 0 && { drawn: boundsOf([rect, ...outside]) }),
      ...(isSlanted(n) && { outlineRoom: DATA_SLANT }),
    };
  };
  const holders: RectItem[] = [
    ...frames.map((f) => {
      const rect = getFrameRect(f);
      const drawn = {
        ...rect,
        y: rect.y - FRAME_TITLE_HEIGHT,
        height: rect.height + FRAME_TITLE_HEIGHT,
      };
      return { id: f.id, rect, drawn };
    }),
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

// What a copy of the picked parts holds, as a diagram the edit canvas can paste. The whole diagram
// when nothing is picked.
export function pickedSnapshot(
  picked: ReadonlySet<string>,
  { nodes, edges, frames }: Diagram,
  parts: PickParts
): PlaygroundSnapshot {
  if (picked.size === 0) return exportSnapshot(nodes, edges, [], [], frames);
  const { nodeIds, edgeIds } = copiedParts(picked, parts);
  return exportSnapshot(
    nodes.filter((n) => nodeIds.has(n.id)),
    edges.filter((e) => edgeIds.has(e.id)),
    [],
    [],
    frames.filter((f) => nodeIds.has(f.id))
  );
}

// The box around all that the picked parts draw, in diagram units, and how many there are. A line
// around them starts from `outlined`, which has room for their outlines. null for fewer than two.
export function selectionBounds(
  picked: Iterable<string>,
  { nodes, holders }: Pick<PickParts, 'nodes' | 'holders'>
): { rect: Rect; outlined: Rect; count: number } | null {
  const ids = new Set(picked);
  const found = [...holders, ...nodes].filter((n) => ids.has(n.id));
  if (found.length < 2) return null;
  const rect = boundsOf(found.map((n) => n.drawn ?? n.rect));
  return {
    rect,
    outlined: boundsOf([rect, ...found.map((n) => inflate(n.rect, n.outlineRoom ?? 0))]),
    count: found.length,
  };
}
