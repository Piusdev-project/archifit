// Layer stack sizes. Node components, geometry, and layout use the same values.

import type { GraphNode } from '@/types/playground';

type LayerNode = Extract<GraphNode, { type: 'ls-layer' }>;

// The name and the note stand in a column on the left. Parts go to the right of it.
export const LAYER_NAME_WIDTH = 220;
export const LAYER_WIDTH = 360;
export const LAYER_HEIGHT = 72;

export function isLayer(node: GraphNode): node is LayerNode {
  return node.type === 'ls-layer';
}
