// Component diagram sizes. Node components, geometry, and reference design layout use the same
// values.

import type { GraphEdge, GraphNode, InterfaceKind, NodeSide } from '@/types/playground';

export const COMPONENT_WIDTH = 200;
export const COMPONENT_HEIGHT = 72;
export const PORT_SIZE = 14;
export const INTERFACE_SIZE = 24;
// Row for the name of an Interface, which is outside its box
export const INTERFACE_NAME_HEIGHT = 20;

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

// The side of an Interface its line attaches to. The socket opens away from it, and the name sits
// below the symbol, or above when the line is there.
export function attachedSide(id: string, edges: ReadonlyArray<GraphEdge>): NodeSide {
  const edge = edges.find(
    (e) => e.data.kind === 'cmp-interface' && (e.source === id || e.target === id)
  );
  const handle = edge?.source === id ? edge.sourceHandle : edge?.targetHandle;
  return handle === 'top' || handle === 'right' || handle === 'bottom' ? handle : 'left';
}
