// Component diagram sizes. Node components, geometry, and reference design layout use the same
// values.

import type { GraphNode, InterfaceKind, NodeSide } from '@/types/playground';

export const COMPONENT_WIDTH = 200;
export const COMPONENT_HEIGHT = 72;
export const PORT_SIZE = 14;
export const INTERFACE_SIZE = 24;

const INTERFACE_KINDS: ReadonlyArray<InterfaceKind> = ['provided-interface', 'required-interface'];
export const NODE_SIDES: ReadonlyArray<NodeSide> = ['top', 'right', 'bottom', 'left'];

type ComponentNode = Extract<GraphNode, { type: 'cmp-component' | 'cmp-interface' }>;

export function isComponentNode(node: GraphNode): node is ComponentNode {
  return node.type === 'cmp-component' || node.type === 'cmp-interface';
}

export function isInterfaceKind(value: unknown): value is InterfaceKind {
  return INTERFACE_KINDS.includes(value as InterfaceKind);
}

export function isNodeSide(value: unknown): value is NodeSide {
  return NODE_SIDES.includes(value as NodeSide);
}

export function componentNodeSize(node: ComponentNode): { width: number; height: number } {
  return node.type === 'cmp-component'
    ? { width: COMPONENT_WIDTH, height: COMPONENT_HEIGHT }
    : { width: INTERFACE_SIZE, height: INTERFACE_SIZE };
}
