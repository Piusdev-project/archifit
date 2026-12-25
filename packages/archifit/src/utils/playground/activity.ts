// Activity diagram sizes. Node components, geometry, and reference design layout use the same
// values.

import type { ActivityControlKind, BarOrientation, GraphNode } from '@/types/playground';

export const ACTION_WIDTH = 180;
export const ACTION_HEIGHT = 56;
export const BAR_LENGTH = 160;
export const BAR_THICKNESS = 8;
export const PARTITION_HEADER = 32;

export const CONTROL_SIZE: Record<ActivityControlKind, number> = {
  'initial-node': 24,
  'activity-final': 28,
  'flow-final': 28,
  decision: 36,
};

const CONTROL_KINDS = Object.keys(CONTROL_SIZE) as ActivityControlKind[];
const ORIENTATIONS: ReadonlyArray<BarOrientation> = ['horizontal', 'vertical'];

type ActivityNode = Extract<
  GraphNode,
  { type: 'act-action' | 'act-control' | 'act-bar' | 'act-partition' }
>;

export function isActivityNode(node: GraphNode): node is ActivityNode {
  return (
    node.type === 'act-action' ||
    node.type === 'act-control' ||
    node.type === 'act-bar' ||
    node.type === 'act-partition'
  );
}

export function isActivityControlKind(value: unknown): value is ActivityControlKind {
  return CONTROL_KINDS.includes(value as ActivityControlKind);
}

export function isBarOrientation(value: unknown): value is BarOrientation {
  return ORIENTATIONS.includes(value as BarOrientation);
}

export function barSize(orientation: BarOrientation): { width: number; height: number } {
  return orientation === 'horizontal'
    ? { width: BAR_LENGTH, height: BAR_THICKNESS }
    : { width: BAR_THICKNESS, height: BAR_LENGTH };
}

export function activityNodeSize(node: ActivityNode): { width: number; height: number } {
  switch (node.type) {
    case 'act-action':
      return { width: ACTION_WIDTH, height: ACTION_HEIGHT };
    case 'act-control': {
      const size = CONTROL_SIZE[node.data.control];
      return { width: size, height: size };
    }
    case 'act-bar':
      return barSize(node.data.orientation);
    case 'act-partition':
      return { width: node.data.width, height: node.data.height };
  }
}
