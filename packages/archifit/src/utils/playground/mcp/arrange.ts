// Auto layout reads membership from coordinates. Gives a diagram that has membership but no
// coordinates a first placement without overlaps.

import type { FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import {
  boundsOf,
  getFrameRect,
  getNodeRect,
  isContainerNode,
  rectContains,
  type Rect,
} from '../geometry';
import { isLayer } from '../layerStack';
import { isSequenceNode, sequenceDiagrams } from '../sequence';

type LayerNode = Extract<GraphNode, { type: 'ls-layer' }>;

const GAP = 60;
const PAD = 60;

export type ParentOf = ReadonlyMap<string, string>;

const area = (r: Rect) => r.width * r.height;

// Membership read from current coordinates. The smallest of several holders is the parent.
export function readParents(
  nodes: ReadonlyArray<GraphNode>,
  frames: ReadonlyArray<FrameNode>
): Map<string, string> {
  const holders = [
    ...frames.map((f) => ({ id: f.id, rect: getFrameRect(f) })),
    ...nodes.filter(isContainerNode).map((n) => ({ id: n.id, rect: getNodeRect(n) })),
  ].sort((a, b) => area(a.rect) - area(b.rect));
  const items = [
    ...frames.map((f) => ({ id: f.id, rect: getFrameRect(f) })),
    ...nodes.map((n) => ({ id: n.id, rect: getNodeRect(n) })),
  ];
  const parents = new Map<string, string>();
  for (const { id, rect } of items) {
    const holder = holders.find((h) => area(h.rect) > area(rect) && rectContains(h.rect, rect));
    if (holder) parents.set(id, holder.id);
  }
  return parents;
}

// Lays children side by side in the parent and grows it. Mutates the given node and frame coords.
// A sequence diagram moves as one block, since relative positions inside it carry meaning.
export function arrange(
  graph: { nodes: GraphNode[]; edges: GraphEdge[]; frames: FrameNode[] },
  parentOf: ParentOf,
  origin: { x: number; y: number }
): void {
  type Unit = {
    id: string;
    x: number;
    parent: string | undefined;
    // Moves the top left and returns the size taken.
    place: (x: number, y: number) => { width: number; height: number };
  };
  const units: Unit[] = [];

  const placeChildren = (parent: string | undefined, x: number, y: number) => {
    let right = x;
    let bottom = y;
    for (const unit of units.filter((u) => u.parent === parent).sort((a, b) => a.x - b.x)) {
      const size = unit.place(right, y);
      right += size.width + GAP;
      bottom = Math.max(bottom, y + size.height);
    }
    return { width: Math.max(0, right - GAP - x), height: bottom - y };
  };
  const placeHolder = (id: string, current: Rect, x: number, y: number) => {
    const inner = placeChildren(id, x + PAD, y + PAD);
    return {
      width: Math.max(current.width, inner.width + PAD * 2),
      height: Math.max(current.height, inner.height + PAD * 2),
    };
  };

  for (const frame of graph.frames) {
    units.push({
      id: frame.id,
      x: frame.position.x,
      parent: parentOf.get(frame.id),
      place: (x, y) => {
        const size = placeHolder(frame.id, getFrameRect(frame), x, y);
        Object.assign(frame, { position: { x, y } }, size);
        return size;
      },
    });
  }
  for (const node of graph.nodes) {
    if (node.type === 'legend' || isSequenceNode(node) || isLayer(node)) continue;
    units.push({
      id: node.id,
      x: node.position.x,
      parent: parentOf.get(node.id),
      place: (x, y) => {
        node.position = { x, y };
        const rect = getNodeRect(node);
        if (!isContainerNode(node)) return rect;
        const size = placeHolder(node.id, rect, x, y);
        Object.assign(node.data, size);
        return size;
      },
    });
  }
  // Layers of one stack keep their order from top to bottom.
  const stacks = new Map<string | undefined, LayerNode[]>();
  for (const node of graph.nodes.filter(isLayer).sort((a, b) => a.position.y - b.position.y)) {
    const parent = parentOf.get(node.id);
    stacks.set(parent, [...(stacks.get(parent) ?? []), node]);
  }
  for (const [parent, layers] of stacks) {
    units.push({
      id: layers[0]!.id,
      x: Math.min(...layers.map((l) => l.position.x)),
      parent,
      place: (x, y) => {
        let bottom = y;
        let width = 0;
        for (const layer of layers) {
          layer.position = { x, y: bottom };
          const size = placeHolder(layer.id, getNodeRect(layer), x, bottom);
          Object.assign(layer.data, size);
          bottom += size.height;
          width = Math.max(width, size.width);
        }
        return { width, height: bottom - y };
      },
    });
  }
  for (const members of sequenceDiagrams(graph.nodes, graph.edges)) {
    const rect = boundsOf(members.map(getNodeRect));
    units.push({
      id: members[0]!.id,
      x: rect.x,
      parent: members.map((n) => parentOf.get(n.id)).find((p) => p !== undefined),
      place: (x, y) => {
        for (const n of members) {
          n.position = { x: n.position.x + x - rect.x, y: n.position.y + y - rect.y };
        }
        return rect;
      },
    });
  }

  placeChildren(undefined, origin.x, origin.y);
}
