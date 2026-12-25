// Nodes and edges to keep when something is pointed at. The rest dims.

import type { EdgeKind, GraphEdge, GraphNode } from '@/types/playground';

import { getNodeRect, isContainerNode, nodeIdsInsideRect } from './geometry';
import { carriedActivations } from './sequence';

export type HighlightTarget =
  | { type: 'node'; id: string }
  | { type: 'edge'; id: string }
  | { type: 'edge-kind'; id: EdgeKind }
  // id is the catalogId
  | { type: 'node-kind'; id: string };

export interface Highlighted {
  nodeIds: Set<string>;
  edgeIds: Set<string>;
}

export function sameTarget(a: HighlightTarget | null, b: HighlightTarget | null): boolean {
  return a?.type === b?.type && a?.id === b?.id;
}

const activationsOf = (nodes: ReadonlyArray<GraphNode>, lifeline: GraphNode) =>
  carriedActivations(nodes, lifeline, []);

// Nodes treated as one with the pointed node: a holder's contents, an Activation's Lifeline.
function unitOf(node: GraphNode, nodes: ReadonlyArray<GraphNode>): string[] {
  if (isContainerNode(node)) return [node.id, ...nodeIdsInsideRect(getNodeRect(node), nodes)];
  if (node.type !== 'seq-activation') return [node.id];
  const owner = nodes.find(
    (n) => n.type === 'seq-lifeline' && activationsOf(nodes, n).includes(node.id)
  );
  return owner ? [node.id, owner.id] : [node.id];
}

/** null if the target is not in the diagram */
export function highlightOf(
  target: HighlightTarget,
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>
): Highlighted | null {
  let lit: GraphEdge[] = [];
  let starts: string[] = [];
  if (target.type === 'node') {
    const node = nodes.find((n) => n.id === target.id);
    if (!node) return null;
    starts = unitOf(node, nodes);
    lit = edges.filter((e) => starts.includes(e.source) || starts.includes(e.target));
  } else if (target.type === 'edge') {
    lit = edges.filter((e) => e.id === target.id);
  } else if (target.type === 'edge-kind') {
    lit = edges.filter((e) => e.data.kind === target.id);
  } else {
    starts = nodes.filter((n) => n.data.catalogId === target.id).map((n) => n.id);
  }

  const nodeIds = new Set([...starts, ...lit.flatMap((e) => [e.source, e.target])]);
  if (nodeIds.size === 0) return null;

  // Also keep Activations of kept Lifelines and holders of kept nodes.
  for (const n of nodes) {
    if (n.type === 'seq-lifeline' && nodeIds.has(n.id)) {
      for (const id of activationsOf(nodes, n)) nodeIds.add(id);
    }
  }
  const around = nodes.filter(
    (n) =>
      isContainerNode(n) && nodeIdsInsideRect(getNodeRect(n), nodes).some((id) => nodeIds.has(id))
  );
  for (const n of around) nodeIds.add(n.id);

  return { nodeIds, edgeIds: new Set(lit.map((e) => e.id)) };
}

// Legend node rows. Each used part once, in order of appearance.
export function usedNodeKinds(nodes: ReadonlyArray<GraphNode>): string[] {
  return [...new Set(nodes.filter((n) => n.type !== 'legend').map((n) => n.data.catalogId))];
}
