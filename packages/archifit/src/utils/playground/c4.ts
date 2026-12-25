// Sizes and [type] line for C4 model parts. Node components, geometry, and reference design layout
// use the same values.

import type { C4BoundaryKind, C4ElementKind, GraphNode } from '@/types/playground';

export const C4_ELEMENT_WIDTH = 220;
export const C4_ELEMENT_HEIGHT = 130;
// Person is taller by the head circle on top of the body.
export const C4_HEAD_SIZE = 44;
export const C4_HEAD_OVERLAP = 10;
export const C4_PERSON_HEIGHT = C4_ELEMENT_HEIGHT + C4_HEAD_SIZE - C4_HEAD_OVERLAP;
// Vertical radius of the Database cylinder's top and bottom ellipses.
export const C4_DB_RY = 14;

// Names for the [type] line. A technology is appended, as in `[Container: Spring Boot]`.
const ELEMENT_TYPE: Record<C4ElementKind, string> = {
  'c4-person': 'Person',
  'c4-software-system': 'Software System',
  'c4-external-system': 'External System',
  'c4-container': 'Container',
  // A data store is also a Container in C4. Only the cylinder shape differs.
  'c4-database': 'Container',
  'c4-component': 'Component',
};

const BOUNDARY_TYPE: Record<C4BoundaryKind, string> = {
  'c4-system-boundary': 'Software System',
  'c4-container-boundary': 'Container',
};

type C4Node = Extract<GraphNode, { type: 'c4-element' | 'c4-boundary' }>;

export function isC4Node(node: GraphNode): node is C4Node {
  return node.type === 'c4-element' || node.type === 'c4-boundary';
}

export function isC4ElementKind(value: unknown): value is C4ElementKind {
  return typeof value === 'string' && Object.hasOwn(ELEMENT_TYPE, value);
}

export function isC4BoundaryKind(value: unknown): value is C4BoundaryKind {
  return typeof value === 'string' && Object.hasOwn(BOUNDARY_TYPE, value);
}

// Elements at the Container level, including the Database drawn as a cylinder.
export function isC4Container(kind: C4ElementKind): boolean {
  return ELEMENT_TYPE[kind] === 'Container';
}

// Cylinder outline and lower half of the top ellipse (rim). Inset by half the stroke to not clip.
export function c4CylinderPaths(
  width: number,
  height: number,
  ry: number,
  inset: number
): { outline: string; rim: string } {
  const l = inset;
  const r = width - inset;
  const rx = (r - l) / 2;
  const top = inset + ry;
  const bottom = height - inset - ry;
  return {
    outline: `M${l} ${top}A${rx} ${ry} 0 0 1 ${r} ${top}V${bottom}A${rx} ${ry} 0 0 1 ${l} ${bottom}Z`,
    rim: `M${l} ${top}A${rx} ${ry} 0 0 0 ${r} ${top}`,
  };
}

export function c4ElementSize(kind: C4ElementKind): { width: number; height: number } {
  return {
    width: C4_ELEMENT_WIDTH,
    height: kind === 'c4-person' ? C4_PERSON_HEIGHT : C4_ELEMENT_HEIGHT,
  };
}

export function c4NodeSize(node: C4Node): { width: number; height: number } {
  return node.type === 'c4-boundary'
    ? { width: node.data.width, height: node.data.height }
    : c4ElementSize(node.data.c4Kind);
}

export function c4TypeLine(kind: C4ElementKind | C4BoundaryKind, technology = ''): string {
  const name = isC4ElementKind(kind) ? ELEMENT_TYPE[kind] : BOUNDARY_TYPE[kind];
  return technology ? `[${name}: ${technology}]` : `[${name}]`;
}
