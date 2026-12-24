// 그림 데이터를 React Flow 노드와 선으로 바꾼다. 캔버스, 미리보기, HTML 파일이 함께 쓴다.

import type { Edge as RFEdge, Node as RFNode } from '@xyflow/react';

import type { EdgeData, FrameNode, GraphEdge, GraphNode, NodeData } from '@/types/playground';

import { isContainerNode } from './geometry';

interface Selected {
  nodeIds: string[];
  edgeIds: string[];
  frameIds: string[];
}

// 프레임은 그래프 노드 뒤(낮은 zIndex)에 깔리는 컨테이너.
// wrapper 는 pointerEvents:none 으로 빈 본문이 pane 까지 통과(내부에서 marquee 시작 가능).
// 이동은 FrameNode 의 타이틀/테두리 strip(pointer-events-auto)이 wrapper 로 bubbling 해 처리.
export function toFlowNodes(
  nodes: ReadonlyArray<GraphNode>,
  frames: ReadonlyArray<FrameNode>,
  selection?: Pick<Selected, 'nodeIds' | 'frameIds'>
): RFNode[] {
  const selectedSet = new Set(selection?.nodeIds);
  const frameSelectedSet = new Set(selection?.frameIds);

  const frameNodes: RFNode[] = frames.map((f) => ({
    id: f.id,
    type: 'frame',
    position: f.position,
    data: { label: f.label, color: f.color },
    style: { width: f.width, height: f.height, pointerEvents: 'none' },
    width: f.width,
    height: f.height,
    selected: frameSelectedSet.has(f.id),
    draggable: true,
    connectable: false,
    // 엣지(z 0)보다도 뒤에 둔다. 프레임 바탕이 불투명해 0 이면 연결선을 덮는다.
    zIndex: -1,
  }));

  const graphNodes: RFNode<NodeData>[] = nodes.map((n) => ({
    id: n.id,
    position: n.position,
    data: n.data,
    type: n.type ?? 'domain',
    selected: selectedSet.has(n.id),
    // Lifeline 점선과 Fragment · 감싸는 부품 안쪽은 클릭을 통과시킨다.
    // 품는 부품(Fragment, Composite state, Swimlane)은 프레임처럼 연결선 뒤에 깐다.
    ...(n.type === 'seq-lifeline' || n.type === 'seq-fragment' || isContainerNode(n)
      ? { style: { pointerEvents: 'none' as const } }
      : {}),
    zIndex: n.type === 'seq-fragment' || isContainerNode(n) ? -1 : 1,
  }));

  // 프레임을 먼저 두어 paint order 상 노드 뒤에 깔리게 한다.
  return [...frameNodes, ...graphNodes];
}

export function toFlowEdges(
  edges: ReadonlyArray<GraphEdge>,
  selection?: Pick<Selected, 'edgeIds'>
): RFEdge<EdgeData>[] {
  const selectedSet = new Set(selection?.edgeIds);
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? null,
    targetHandle: e.targetHandle ?? null,
    data: e.data,
    type: e.type ?? 'semantic',
    selected: selectedSet.has(e.id),
  }));
}
