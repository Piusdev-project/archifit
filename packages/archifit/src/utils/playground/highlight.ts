// 무엇을 가리켰을 때 함께 남길 노드와 선. 나머지는 화면에서 흐려진다.

import type { EdgeKind, GraphEdge, GraphNode } from '@/types/playground';

import { getNodeRect, isContainerNode, nodeIdsInsideRect } from './geometry';
import { carriedActivations } from './sequence';

export type HighlightTarget =
  | { type: 'node'; id: string }
  | { type: 'edge'; id: string }
  | { type: 'edge-kind'; id: EdgeKind }
  // id 는 catalogId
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

// 가리킨 노드와 한 몸으로 보는 노드. 감싸는 부품은 안에 놓인 것, Activation 은 자기 Lifeline 이다.
function unitOf(node: GraphNode, nodes: ReadonlyArray<GraphNode>): string[] {
  if (isContainerNode(node)) return [node.id, ...nodeIdsInsideRect(getNodeRect(node), nodes)];
  if (node.type !== 'seq-activation') return [node.id];
  const owner = nodes.find(
    (n) => n.type === 'seq-lifeline' && activationsOf(nodes, n).includes(node.id)
  );
  return owner ? [node.id, owner.id] : [node.id];
}

/** 가리킨 대상이 그림에 없으면 null */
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

  // 남은 Lifeline 의 Activation 과, 남은 노드를 감싼 부품도 함께 남긴다.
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

// 범례의 노드 줄. 쓰인 부품을 나온 순서로 한 번씩 낸다.
export function usedNodeKinds(nodes: ReadonlyArray<GraphNode>): string[] {
  return [...new Set(nodes.filter((n) => n.type !== 'legend').map((n) => n.data.catalogId))];
}
