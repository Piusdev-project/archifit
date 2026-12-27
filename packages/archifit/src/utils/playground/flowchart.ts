// Flowchart sizes. Node components and geometry use the same values.

import type { FlowStepKind, GraphNode } from '@/types/playground';

// Every shape has the same width, so steps line up in a column. A decision is taller because only
// the middle of a diamond has room for text.
export const STEP_WIDTH = 200;
export const STEP_HEIGHT: Record<FlowStepKind, number> = {
  'flow-terminator': 48,
  'flow-process': 56,
  'flow-decision': 112,
  'flow-data': 56,
};

// How far the slanted sides of the input/output shape lean out of the node box.
export const DATA_SLANT = 8;

const STEP_KINDS = Object.keys(STEP_HEIGHT) as FlowStepKind[];

type FlowchartNode = Extract<GraphNode, { type: 'fc-step' }>;

export function isFlowchartNode(node: GraphNode): node is FlowchartNode {
  return node.type === 'fc-step';
}

// Lines meet a diamond only at its corners.
export function isDiamond(node: GraphNode): boolean {
  return node.type === 'fc-step' && node.data.step === 'flow-decision';
}

export function isFlowStepKind(value: unknown): value is FlowStepKind {
  return STEP_KINDS.includes(value as FlowStepKind);
}

export function flowchartNodeSize(node: FlowchartNode): { width: number; height: number } {
  return { width: STEP_WIDTH, height: STEP_HEIGHT[node.data.step] };
}
