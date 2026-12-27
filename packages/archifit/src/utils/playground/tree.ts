// Tree sizes. Node components and geometry use the same values.

import type { GraphNode } from '@/types/playground';

export const TREE_ITEM_SIZE = { width: 180, height: 56 };

export function isTreeItem(node: GraphNode): boolean {
  return node.type === 'tree-item';
}
