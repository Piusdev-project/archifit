// 자동 정렬은 소속을 좌표로 읽는다. 좌표 없이 소속만 아는 그림에 서로 겹치지 않는 첫 자리를 잡아 준다.

import type { FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import {
  boundsOf,
  getFrameRect,
  getNodeRect,
  isContainerNode,
  rectContains,
  type Rect,
} from '../geometry';
import { isSequenceNode, sequenceDiagrams } from '../sequence';

const GAP = 60;
const PAD = 60;

export type ParentOf = ReadonlyMap<string, string>;

const area = (r: Rect) => r.width * r.height;

// 지금 좌표에서 읽은 소속. 여럿이 감싸면 가장 작은 쪽이 부모다.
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

// 부모 안에 자식을 옆으로 늘어놓고 부모를 그만큼 키운다. 넘긴 노드와 프레임의 좌표를 직접 바꾼다.
// 시퀀스 다이어그램은 안의 상대 위치가 뜻을 가지므로 한 덩어리로 옮긴다.
export function arrange(
  graph: { nodes: GraphNode[]; edges: GraphEdge[]; frames: FrameNode[] },
  parentOf: ParentOf,
  origin: { x: number; y: number }
): void {
  type Unit = {
    id: string;
    x: number;
    parent: string | undefined;
    // 왼쪽 위를 옮기고 차지한 크기를 돌려준다.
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
    if (node.type === 'legend' || isSequenceNode(node)) continue;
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
