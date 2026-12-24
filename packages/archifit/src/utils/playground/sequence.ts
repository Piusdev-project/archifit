// 시퀀스 다이어그램의 순수 계산. 세로 위치는 메시지 행(order)에서만 나오고,
// 노드 좌표는 Lifeline 의 가로 위치와 공통 윗변만 뜻한다.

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

// 행 r 의 메시지가 Lifeline 윗변에서 떨어진 거리.
export function rowOffset(row: number): number {
  return LIFELINE_HEAD + (row + 1) * ROW_HEIGHT;
}

export function lifelineHeight(rows: number): number {
  return LIFELINE_HEAD + (rows + 1) * ROW_HEIGHT;
}

export function fragmentHeight(operands: ReadonlyArray<FragmentOperand>): number {
  return operands.reduce((sum, o) => sum + o.rows, 0) * ROW_HEIGHT;
}

// UML 2.5 가 operand 를 하나만 허용하는 operator 는 one, 여러 칸으로 나누는 operator 는 many.
export const OPERAND_ARITY: Record<FragmentOperator, 'one' | 'many'> = {
  alt: 'many',
  opt: 'one',
  loop: 'one',
  par: 'many',
  break: 'one',
  critical: 'one',
};

export const FRAGMENT_OPERATORS = Object.keys(OPERAND_ARITY) as FragmentOperator[];

// 연산자 꼬리표. loop 는 반복 횟수를 loop(min,max) 로, 둘이 같으면 loop(n) 으로 적는다.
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

// Lifeline 이 살아 있는 행 구간. create message 를 받은 행에서 머리 상자가 생기고,
// destroy message 를 받은 행에서 X 로 끝난다. 받은 적이 없으면 그 끝은 열려 있다.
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

// order 가 없는 메시지에 배열 순서대로 마지막 행 다음 번호를 붙인다.
export function assignMissingOrders(edges: GraphEdge[]): GraphEdge[] {
  let next = nextOrder(edges);
  return edges.map((e) =>
    isMessageKind(e.data.kind) && e.data.order === undefined
      ? { ...e, data: { ...e.data, order: next++ } }
      : e
  );
}

// 바로 위(-1) 또는 아래(+1) 메시지와 행을 맞바꾼다. 바꿀 상대가 없으면 null.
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

// Lifeline 을 끌 때 함께 옮길 Activation. 프레임처럼 저장된 소속 없이 드래그 시작 때 위치로 정하고,
// 이미 선택된 것은 다중 드래그가 따로 옮기므로 뺀다. 같은 가로 위치의 다른 다이어그램 것은 세로 구간으로 거른다.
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

// Activation 과 Fragment, 놓이는 Lifeline 이 따르는 Lifeline: 세로로 겹치는 것 가운데 왼쪽 끝(Activation 과 Lifeline 은 가운데)이
// 가장 가까운 것. 겹치는 것이 없으면 전체에서 고른다.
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

// 캔버스의 시퀀스 부품을 다이어그램별로 나눈다. 메시지로 이어진 Lifeline 끼리 한 다이어그램이고,
// 메시지가 없는 Lifeline 은 윗변이 같은 가장 가까운 Lifeline 을 따른다.
// Activation 과 Fragment 는 따르는 Lifeline 의 다이어그램에 든다.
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

// source 와 target 이 든 다이어그램의 Lifeline 과 메시지. 새 행 번호, Lifeline 길이, 순서 바꾸기는 이 안에서만 센다.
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

// 놓거나 끄는 Lifeline 이 윗변과 길이를 맞출 Lifeline. 다른 Lifeline 과 메시지로 이어져 있으면 그 다이어그램의
// 것이고, 아니면 놓인 자리 옆의 것(세로로 겹치는 것 가운데 가로로 가장 가까운 것)이다.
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

// 한 다이어그램 안에서 Lifeline 은 지금의 좌우 순서대로 같은 간격에 세우고, Activation 과 Fragment 는
// 가장 가까운 Lifeline 을 따라 같은 거리만큼 옮긴다. 메시지 행은 건드리지 않는다.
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
