// Data flow diagram sizes and type names. Node components and geometry use the same values.

import type { DataFlowElementKind, GraphNode } from '@/types/playground';

export const DATA_FLOW_WIDTH = 200;
export const DATA_FLOW_HEIGHT = 80;

// A source and a consumer are both external entities with the same box, so the name tells them apart.
export const DATA_FLOW_TYPE: Record<DataFlowElementKind, string> = {
  'data-source': 'Source',
  'data-process': 'Process',
  'data-store': 'Data store',
  'data-consumer': 'Consumer',
};

type DataFlowNode = Extract<GraphNode, { type: 'df-element' | 'df-boundary' }>;

export function isDataFlowNode(node: GraphNode): node is DataFlowNode {
  return node.type === 'df-element' || node.type === 'df-boundary';
}

export function isDataSource(node: GraphNode): boolean {
  return node.type === 'df-element' && node.data.element === 'data-source';
}

export function isDataFlowElementKind(value: unknown): value is DataFlowElementKind {
  return typeof value === 'string' && Object.hasOwn(DATA_FLOW_TYPE, value);
}

export function dataFlowNodeSize(node: DataFlowNode): { width: number; height: number } {
  return node.type === 'df-boundary'
    ? { width: node.data.width, height: node.data.height }
    : { width: DATA_FLOW_WIDTH, height: DATA_FLOW_HEIGHT };
}
