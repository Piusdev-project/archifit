// Playground geometry utils: pure functions for frame creation (snug-include), preset placement
// without collisions, and frame child membership.
// All coordinates are top-left based, per the RF standard (Rect.x/y = top-left).

import type { FrameNode, GraphNode } from '@/types/playground';

import { getCatalogItem } from './catalog';
import {
  CLASS_BOX_NODE_HEIGHT,
  DEFAULT_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH,
  classBoxHeight,
} from './layout';
import { isSequenceNode, sequenceNodeSize } from './sequence';
import { isStateMachineNode, stateMachineNodeSize } from './stateMachine';
import { activityNodeSize, isActivityNode } from './activity';
import { flowchartNodeSize, isFlowchartNode } from './flowchart';
import { dataFlowNodeSize, isDataFlowNode } from './dataFlow';
import { componentNodeSize, isComponentNode } from './component';
import { deploymentNodeSize, isDeploymentNode } from './deployment';
import { entityNodeSize, isErdNode } from './erd';
import { c4NodeSize, isC4Node } from './c4';
import { isLayer } from './layerStack';
import { TREE_ITEM_SIZE, isTreeItem } from './tree';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const CAPSULE_HEIGHT = 40;
// Row above a frame that holds its name
export const FRAME_TITLE_HEIGHT = 28;
const TERMINAL_WIDTH = 140;

// A structural node without description is drawn as a capsule. null if not a capsule.
export function capsuleSize(
  catalogId: string,
  description: string | undefined
): { width: number; height: number } | null {
  if (description || getCatalogItem(catalogId)?.axis !== 'structural') return null;
  const terminal = catalogId === 'langgraph:start' || catalogId === 'langgraph:end';
  return { width: terminal ? TERMINAL_WIDTH : DEFAULT_NODE_WIDTH, height: CAPSULE_HEIGHT };
}

// Pixel size of DomainNode (the store has no size, so uses the same source as layout).
function domainNodeSize({ catalogId, description }: GraphNode['data']) {
  const capsule = capsuleSize(catalogId, description);
  if (capsule) return capsule;
  const shape = getCatalogItem(catalogId)?.shape;
  return {
    width: DEFAULT_NODE_WIDTH,
    height: shape === 'class-box' ? CLASS_BOX_NODE_HEIGHT : DEFAULT_NODE_HEIGHT,
  };
}

// Node that wraps parts placed inside (Composite state, Swimlane). Set by contains in the catalog.
export function isContainerNode(node: GraphNode): boolean {
  return getCatalogItem(node.data.catalogId)?.contains === true;
}

// AABB of a node (top-left based).
export function getNodeRect(node: GraphNode): Rect {
  const { width, height } =
    node.type === 'uml-class'
      ? { width: DEFAULT_NODE_WIDTH, height: classBoxHeight(node.data.members) }
      : isSequenceNode(node)
        ? sequenceNodeSize(node)
        : isStateMachineNode(node)
          ? stateMachineNodeSize(node)
          : isActivityNode(node)
            ? activityNodeSize(node)
            : isComponentNode(node)
              ? componentNodeSize(node)
              : isDeploymentNode(node)
                ? deploymentNodeSize(node)
                : isErdNode(node)
                  ? entityNodeSize(node)
                  : isC4Node(node)
                    ? c4NodeSize(node)
                    : isFlowchartNode(node)
                      ? flowchartNodeSize(node)
                      : isDataFlowNode(node)
                        ? dataFlowNodeSize(node)
                        : isLayer(node)
                          ? { width: node.data.width, height: node.data.height }
                          : isTreeItem(node)
                            ? TREE_ITEM_SIZE
                            : domainNodeSize(node.data);
  return { x: node.position.x, y: node.position.y, width, height };
}

// Whether two rects overlap. Touching edges do not count (strict).
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

// Whether outer fully contains inner.
export function rectContains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

// Smallest rect around both rects.
export function rectUnion(a: Rect, b: Rect): Rect {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxX = Math.max(a.x + a.width, b.x + b.width);
  const maxY = Math.max(a.y + a.height, b.y + b.height);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

// Union bounding box of several rects. Size 0 for an empty array.
export function boundsOf(rects: ReadonlyArray<Rect>): Rect {
  if (rects.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

// Expands a rect by `by` on all sides.
export function inflate(rect: Rect, by: number): Rect {
  return {
    x: rect.x - by,
    y: rect.y - by,
    width: rect.width + by * 2,
    height: rect.height + by * 2,
  };
}

// snug-include: if the dragged rect touches a node, expand to contain that node fully.
// Expanding may hit new nodes, so repeat until stable (guard against infinite loops).
export function expandRectToContainIntersecting(rect: Rect, nodeRects: ReadonlyArray<Rect>): Rect {
  let current = rect;
  let changed = true;
  let guard = 0;
  while (changed && guard < 200) {
    changed = false;
    guard += 1;
    for (const nr of nodeRects) {
      if (rectsIntersect(current, nr) && !rectContains(current, nr)) {
        current = rectUnion(current, nr);
        changed = true;
      }
    }
  }
  return current;
}

// Ids of nodes fully inside the rect, for frame child membership (moving together on drag).
export function nodeIdsInsideRect(rect: Rect, nodes: ReadonlyArray<GraphNode>): string[] {
  return nodes.filter((n) => rectContains(rect, getNodeRect(n))).map((n) => n.id);
}

// AABB of a frame (top-left based).
export function getFrameRect(frame: FrameNode): Rect {
  return { x: frame.position.x, y: frame.position.y, width: frame.width, height: frame.height };
}

// Nodes and frames to move when dragging a selection. A selected frame takes the nodes and frames
// fully
// inside it. Selecting a frame and its contents keeps each id once, so nothing moves twice.
export function moveGroupOf(
  nodes: ReadonlyArray<GraphNode>,
  frames: ReadonlyArray<FrameNode>,
  selection: { nodeIds: ReadonlyArray<string>; frameIds: ReadonlyArray<string> }
): { nodeIds: string[]; frameIds: string[] } {
  const nodeIds = new Set(selection.nodeIds);
  const frameIds = new Set(selection.frameIds);
  for (const frame of frames) {
    if (!selection.frameIds.includes(frame.id)) continue;
    const rect = getFrameRect(frame);
    for (const id of nodeIdsInsideRect(rect, nodes)) nodeIds.add(id);
    for (const inner of frames) {
      if (rectContains(rect, getFrameRect(inner))) frameIds.add(inner.id);
    }
  }
  return { nodeIds: [...nodeIds], frameIds: [...frameIds] };
}

// true if any of outers fully contains inner.
// The single rule for frame membership ("fully contains") across frames. Used to gather what is
// deleted with a frame (nodes, nested frames), whatever the component kind.
export function rectContainedByAny(inner: Rect, outers: ReadonlyArray<Rect>): boolean {
  return outers.some((o) => rectContains(o, inner));
}

export interface FindFreeRegionOptions {
  // Margin to keep between candidates.
  gap?: number;
  // Origin used when occupied is empty.
  startNear?: { x: number; y: number };
}

// Finds a top-left spot for a size rect that avoids occupied (existing nodes/frames).
// Scans top to bottom, left-aligned with content, and takes an empty row; if all blocked, places it
// below the content (lower than everything, so always free). Prevents overlap on repeated presets.
export function findFreeRegion(
  size: { width: number; height: number },
  occupied: ReadonlyArray<Rect>,
  options?: FindFreeRegionOptions
): { x: number; y: number } {
  const gap = options?.gap ?? 48;
  if (occupied.length === 0) {
    const s = options?.startNear ?? { x: 50, y: 50 };
    return { x: s.x, y: s.y };
  }
  const b = boundsOf(occupied);
  const x = b.x;
  const stepY = size.height + gap;
  for (let y = b.y; y <= b.y + b.height + stepY; y += stepY) {
    const candidate = inflate({ x, y, width: size.width, height: size.height }, gap / 2);
    if (!occupied.some((r) => rectsIntersect(candidate, r))) {
      return { x, y };
    }
  }
  // fallback: below all content (never collides).
  return { x: b.x, y: b.y + b.height + gap };
}

// Id of the smallest (innermost) frame that fully contains the node rect.
// For the drop target highlight while dragging. Uses the same "fully contains" rule as membership
// (nodeIdsInsideRect at frame drag start), so highlight ⟺ actual containment. null if none.
export function findContainingFrameId(
  nodeRect: Rect,
  frames: ReadonlyArray<FrameNode>
): string | null {
  let id: string | null = null;
  let bestArea = Infinity;
  for (const f of frames) {
    const fr: Rect = { x: f.position.x, y: f.position.y, width: f.width, height: f.height };
    const area = f.width * f.height;
    if (area < bestArea && rectContains(fr, nodeRect)) {
      id = f.id;
      bestArea = area;
    }
  }
  return id;
}
