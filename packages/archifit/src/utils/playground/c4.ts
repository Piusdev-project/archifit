// C4 model 부품의 크기와 [유형] 줄. 노드 컴포넌트, 기하 계산, 참조 설계 배치가 같은 값을 쓴다.

import type { C4BoundaryKind, C4ElementKind, GraphNode } from '@/types/playground';

export const C4_ELEMENT_WIDTH = 220;
export const C4_ELEMENT_HEIGHT = 130;
// Person 은 몸통 위에 머리 원이 얹혀 그만큼 높다.
export const C4_HEAD_SIZE = 44;
export const C4_HEAD_OVERLAP = 10;
export const C4_PERSON_HEIGHT = C4_ELEMENT_HEIGHT + C4_HEAD_SIZE - C4_HEAD_OVERLAP;
// Database 원통의 위아래 타원 세로 반지름.
export const C4_DB_RY = 14;

// [유형] 줄의 이름. 기술이 있으면 `[Container: Spring Boot]` 처럼 뒤에 붙는다.
const ELEMENT_TYPE: Record<C4ElementKind, string> = {
  'c4-person': 'Person',
  'c4-software-system': 'Software System',
  'c4-external-system': 'External System',
  'c4-container': 'Container',
  // 데이터 저장소도 C4 에서는 Container 다. 모양만 원통으로 다르다.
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

// 모델 수준이 Container 인 element. 원통으로 그리는 Database 도 포함한다.
export function isC4Container(kind: C4ElementKind): boolean {
  return ELEMENT_TYPE[kind] === 'Container';
}

// 원통 외곽선과 윗면 타원의 아랫부분(rim). 선 두께의 절반(inset)만큼 안으로 들여 잘리지 않게 한다.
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
