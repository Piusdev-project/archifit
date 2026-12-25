// Pure calculations for sequence diagrams. Vertical position comes only from the message row
// (order). Node coordinates give only Lifeline x positions and the shared top.

import type {
  EdgeKind,
  FragmentNodeData,
  FragmentOperand,
  FragmentOperator,
  GraphEdge,
  GraphNode,
} from '@/types/playground';

import { EDGE_META } from './edges';

export const LIFELINE_WIDTH = 140;
export const LIFELINE_HEAD = 44;
export const ROW_HEIGHT = 44;
export const ACTIVATION_WIDTH = 16;
export const LANE_GAP = 250;
export const DEFAULT_ROWS = 6;

type SequenceNode = Extract<
  GraphNode,
  { type: 'seq-lifeline' | 'seq-activation' | 'seq-fragment' }
>;
export type LifelineNode = Extract<GraphNode, { type: 'seq-lifeline' }>;

export function isSequenceNode(node: GraphNode): node is SequenceNode {
  return (
    node.type === 'seq-lifeline' || node.type === 'seq-activation' || node.type === 'seq-fragment'
  );
}

export function isLifeline(node: GraphNode): node is LifelineNode {
  return node.type === 'seq-lifeline';
}

export function isMessageKind(kind: EdgeKind): boolean {
  return EDGE_META[kind].sequence === true;
}

// Distance of the message on row r from the Lifeline top.
export function rowOffset(row: number): number {
  return LIFELINE_HEAD + (row + 1) * ROW_HEIGHT;
}

export function lifelineHeight(rows: number): number {
  return LIFELINE_HEAD + (rows + 1) * ROW_HEIGHT;
}

export function fragmentHeight(operands: ReadonlyArray<FragmentOperand>): number {
  return operands.reduce((sum, o) => sum + o.rows, 0) * ROW_HEIGHT;
}

// one: operators UML 2.5 allows one operand. many: operators split into several.
export const OPERAND_ARITY: Record<FragmentOperator, 'one' | 'many'> = {
  alt: 'many',
  opt: 'one',
  loop: 'one',
  par: 'many',
  break: 'one',
  critical: 'one',
};

export const FRAGMENT_OPERATORS = Object.keys(OPERAND_ARITY) as FragmentOperator[];

// Operator tag. loop shows its count as loop(min,max), or loop(n) if both are equal.
export function fragmentTag({
  operator,
  loop,
}: Pick<FragmentNodeData, 'operator' | 'loop'>): string {
  if (operator !== 'loop' || !loop) return operator;
  return loop.min === loop.max ? `loop(${loop.min})` : `loop(${loop.min},${loop.max})`;
}

export interface MessageRow {
  to: string;
  kind: EdgeKind;
  order?: number;
}

// Rows where a Lifeline is alive. The head appears at the create message row and ends with an X
// at the destroy message row. Without one, that end stays open.
export function lifelineSpan(
  messages: Iterable<MessageRow>,
  lifeline: string
): { created?: number; destroyed?: number } {
  let created: number | undefined;
  let destroyed: number | undefined;
  for (const m of messages) {
    if (m.to !== lifeline || m.order === undefined) continue;
    if (m.kind === 'seq-create') created = Math.min(created ?? m.order, m.order);
    if (m.kind === 'seq-destroy') destroyed = Math.min(destroyed ?? m.order, m.order);
  }
  return { created, destroyed };
}

export function sequenceNodeSize(node: SequenceNode): { width: number; height: number } {
  switch (node.type) {
    case 'seq-lifeline':
      return { width: LIFELINE_WIDTH, height: lifelineHeight(node.data.rows) };
    case 'seq-activation':
      return { width: ACTIVATION_WIDTH, height: node.data.rows * ROW_HEIGHT };
    case 'seq-fragment':
      return { width: node.data.width, height: fragmentHeight(node.data.operands) };
  }
}

export function nextOrder(edges: ReadonlyArray<GraphEdge>): number {
  let max = -1;
  for (const e of edges) {
    if (e.data.order !== undefined && isMessageKind(e.data.kind)) max = Math.max(max, e.data.order);
  }
  return max + 1;
}

// Numbers messages with no order after the last row, in array order.
export function assignMissingOrders(edges: GraphEdge[]): GraphEdge[] {
  let next = nextOrder(edges);
  return edges.map((e) =>
    isMessageKind(e.data.kind) && e.data.order === undefined
      ? { ...e, data: { ...e.data, order: next++ } }
      : e
  );
}

// Swaps rows with the message just above (-1) or below (+1). null if there is none.
export function swapWithNeighbor(
  edges: ReadonlyArray<GraphEdge>,
  id: string,
  direction: -1 | 1
): { id: string; order: number }[] | null {
  const messages = edges
    .filter((e) => isMessageKind(e.data.kind) && e.data.order !== undefined)
    .sort((a, b) => a.data.order! - b.data.order!);
  const i = messages.findIndex((e) => e.id === id);
  const neighbor = messages[i + direction];
  if (i < 0 || !neighbor) return null;
  const self = messages[i]!;
  return [
    { id: self.id, order: neighbor.data.order! },
    { id: neighbor.id, order: self.data.order! },
  ];
}

const centerX = (n: GraphNode) => n.position.x + LIFELINE_WIDTH / 2;

// Activations to move with a dragged Lifeline. Like frames, no stored membership: decided from
// positions at drag start, minus selected ones. Vertical range excludes other diagrams at same x.
export function carriedActivations(
  nodes: ReadonlyArray<GraphNode>,
  lifeline: GraphNode,
  selectedIds: ReadonlyArray<string>
): string[] {
  const line = centerX(lifeline);
  const top = lifeline.position.y;
  const bottom = top + (isLifeline(lifeline) ? sequenceNodeSize(lifeline).height : 0);
  return nodes
    .filter(
      (n) =>
        n.type === 'seq-activation' &&
        !selectedIds.includes(n.id) &&
        Math.abs(n.position.x + ACTIVATION_WIDTH / 2 - line) < ACTIVATION_WIDTH &&
        n.position.y < bottom &&
        top < n.position.y + sequenceNodeSize(n).height
    )
    .map((n) => n.id);
}

// The Lifeline an Activation, Fragment, or dropped Lifeline follows: among those overlapping
// vertically, the nearest by left edge (center for Activation, Lifeline). If none, among all.
function anchorOf(n: GraphNode, lifelines: ReadonlyArray<LifelineNode>): LifelineNode {
  const x =
    n.type === 'seq-activation'
      ? n.position.x + ACTIVATION_WIDTH / 2
      : isLifeline(n)
        ? centerX(n)
        : n.position.x;
  const top = n.position.y;
  const bottom = top + (isSequenceNode(n) ? sequenceNodeSize(n).height : 0);
  const beside = lifelines.filter(
    (l) => l.position.y <= bottom && top <= l.position.y + sequenceNodeSize(l).height
  );
  return (beside.length > 0 ? beside : lifelines).reduce((best, l) =>
    Math.abs(centerX(l) - x) < Math.abs(centerX(best) - x) ? l : best
  );
}

// Splits sequence parts by diagram. Lifelines linked by messages form one diagram, and a Lifeline
// with no message follows the nearest Lifeline with the same top.
// Activations and Fragments join the diagram of the Lifeline they follow.
export function sequenceDiagrams(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>
): GraphNode[][] {
  const lifelines = nodes.filter(isLifeline);
  if (lifelines.length === 0) return [];
  const parent = new Map(lifelines.map((l) => [l.id, l.id]));
  const find = (id: string): string => {
    while (parent.get(id) !== id) id = parent.get(id)!;
    return id;
  };
  const join = (a: string, b: string) => parent.set(find(a), find(b));
  const linked = new Set<string>();
  for (const e of edges) {
    if (!isMessageKind(e.data.kind) || !parent.has(e.source) || !parent.has(e.target)) continue;
    join(e.source, e.target);
    linked.add(e.source).add(e.target);
  }
  for (const l of lifelines) {
    if (linked.has(l.id)) continue;
    const row = lifelines.filter((o) => o !== l && o.position.y === l.position.y);
    if (row.length > 0) join(l.id, anchorOf(l, row).id);
  }

  const diagrams = new Map<string, GraphNode[]>();
  const add = (id: string, n: GraphNode) => {
    const key = find(id);
    diagrams.set(key, [...(diagrams.get(key) ?? []), n]);
  };
  for (const n of nodes) {
    if (isLifeline(n)) add(n.id, n);
    else if (n.type === 'seq-activation' || n.type === 'seq-fragment') {
      add(anchorOf(n, lifelines).id, n);
    }
  }
  return [...diagrams.values()];
}

// Lifelines and messages of the source/target diagram. Row numbers, length, and swaps stay inside.
export function messageScope(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  source: string,
  target: string
): { lifelines: Set<string>; messages: GraphEdge[] } {
  const lifelines = new Set<string>();
  for (const diagram of sequenceDiagrams(nodes, edges)) {
    if (!diagram.some((n) => n.id === source || n.id === target)) continue;
    for (const n of diagram) if (isLifeline(n)) lifelines.add(n.id);
  }
  const messages = edges.filter((e) => isMessageKind(e.data.kind) && lifelines.has(e.source));
  return { lifelines, messages };
}

// Lifeline whose top and length a dropped or dragged Lifeline matches. If linked by messages, one
// in its diagram; otherwise the one beside the drop spot (nearest in x among vertical overlaps).
export function lifelineAnchor(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  lifeline: LifelineNode
): LifelineNode | undefined {
  const others = nodes.filter((n): n is LifelineNode => isLifeline(n) && n.id !== lifeline.id);
  if (others.length === 0) return undefined;
  const linked = edges.some(
    (e) =>
      isMessageKind(e.data.kind) &&
      e.source !== e.target &&
      (e.source === lifeline.id || e.target === lifeline.id)
  );
  if (!linked) return anchorOf(lifeline, others);
  const { lifelines } = messageScope(nodes, edges, lifeline.id, lifeline.id);
  return others.find((o) => lifelines.has(o.id));
}

// Within a diagram, Lifelines keep their order at equal spacing. Activations and Fragments move
// the same distance as their nearest Lifeline. Message rows do not change.
export function layoutSequence(
  nodes: ReadonlyArray<GraphNode>
): Record<string, { x: number; y: number }> {
  const lifelines = nodes.filter(isLifeline).sort((a, b) => a.position.x - b.position.x);
  if (lifelines.length === 0) return {};

  const left = lifelines[0]!.position.x;
  const top = Math.min(...lifelines.map((n) => n.position.y));
  const positions: Record<string, { x: number; y: number }> = {};
  lifelines.forEach((n, i) => {
    positions[n.id] = { x: left + i * LANE_GAP, y: top };
  });

  for (const n of nodes) {
    if (n.type !== 'seq-activation' && n.type !== 'seq-fragment') continue;
    const anchor = anchorOf(n, lifelines);
    const moved = positions[anchor.id]!;
    positions[n.id] = {
      x: n.position.x + moved.x - anchor.position.x,
      y: n.position.y + moved.y - anchor.position.y,
    };
  }
  return positions;
}
