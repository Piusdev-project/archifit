// Sizes and notation for State Machine diagrams. Node components, geometry, and reference design
// layout use the same values.

import type {
  GraphNode,
  InternalTransition,
  PseudoStateKind,
  StateActivities,
} from '@/types/playground';

import { LocalizedError } from '@/i18n/localized';

import { EDGE_META, formatEdgeLabel } from './edges';

export const STATE_WIDTH = 200;
export const STATE_HEADER = 40;
export const ACTIVITY_ROW = 18;
export const ACTIVITY_PADDING_Y = 6;
export const COMPOSITE_HEADER = 32;

export const PSEUDO_SIZE: Record<PseudoStateKind, number> = {
  initial: 24,
  final: 28,
  choice: 36,
  'shallow-history': 30,
  'deep-history': 30,
};

export const ACTIVITY_KEYS = ['entry', 'do', 'exit'] as const satisfies ReadonlyArray<
  keyof StateActivities
>;

export type ActivityKey = (typeof ACTIVITY_KEYS)[number];

const PSEUDO_KINDS = Object.keys(PSEUDO_SIZE) as PseudoStateKind[];

// Text inside the circle. H for shallow history, H* for deep history.
export const HISTORY_MARK: Partial<Record<PseudoStateKind, string>> = {
  'shallow-history': 'H',
  'deep-history': 'H*',
};

type StateMachineNode = Extract<GraphNode, { type: 'sm-state' | 'sm-pseudo' | 'sm-composite' }>;

export function isStateMachineNode(node: GraphNode): node is StateMachineNode {
  return node.type === 'sm-state' || node.type === 'sm-pseudo' || node.type === 'sm-composite';
}

// Nodes that accept a self transition. Initial, Choice, and Final are not resting states.
export function acceptsSelfTransition(node: GraphNode): boolean {
  return node.type === 'sm-state' || node.type === 'sm-composite';
}

export function isPseudoStateKind(value: unknown): value is PseudoStateKind {
  return PSEUDO_KINDS.includes(value as PseudoStateKind);
}

export function emptyActivities(): StateActivities {
  return { entry: '', do: '', exit: '', internal: [] };
}

export function formatInternalTransition(t: InternalTransition): string {
  return formatEdgeLabel(t, EDGE_META['sm-transition'].labelFields!);
}

// Lines in the lower compartment: entry, do, exit, then internal transitions.
export function activityLines(a: StateActivities): string[] {
  return [
    ...ACTIVITY_KEYS.filter((key) => a[key] !== '').map((key) => `${key} / ${a[key]}`),
    ...a.internal.map(formatInternalTransition).filter((line) => line !== ''),
  ];
}

export function stateHeight(a: StateActivities): number {
  const rows = activityLines(a).length;
  return rows === 0
    ? STATE_HEADER
    : STATE_HEADER + 1 + rows * ACTIVITY_ROW + ACTIVITY_PADDING_Y * 2;
}

// Region divider heights in an orthogonal state. Splits below the name into regions equal parts.
export function regionDividers(height: number, regions: number): number[] {
  const step = (height - COMPOSITE_HEADER) / regions;
  return Array.from({ length: regions - 1 }, (_, i) => COMPOSITE_HEADER + step * (i + 1));
}

export function stateMachineNodeSize(node: StateMachineNode): { width: number; height: number } {
  switch (node.type) {
    case 'sm-state':
      return { width: STATE_WIDTH, height: stateHeight(node.data.activities) };
    case 'sm-pseudo': {
      const size = PSEUDO_SIZE[node.data.pseudo];
      return { width: size, height: size };
    }
    case 'sm-composite':
      return { width: node.data.width, height: node.data.height };
  }
}

const isInternalTransition = (t: unknown): t is InternalTransition => {
  const r = (typeof t === 'object' && t !== null ? t : {}) as Record<string, unknown>;
  return typeof r.event === 'string' && typeof r.guard === 'string' && typeof r.action === 'string';
};

// Old files without internal open with an empty list.
export function parseActivities(raw: unknown, id: string): StateActivities {
  const {
    entry,
    do: doing,
    exit,
    internal = [],
  } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  if (typeof entry !== 'string' || typeof doing !== 'string' || typeof exit !== 'string') {
    throw new LocalizedError({
      en: `Node ${id}: data.activities needs entry, do, and exit strings.`,
      ko: `노드 ${id} 의 data.activities 는 entry · do · exit 문자열이어야 합니다.`,
    });
  }
  if (!Array.isArray(internal) || !internal.every(isInternalTransition)) {
    throw new LocalizedError({
      en: `Node ${id}: data.activities.internal must be a list of event, guard, and action strings.`,
      ko: `노드 ${id} 의 data.activities.internal 은 event · guard · action 문자열의 목록이어야 합니다.`,
    });
  }
  return {
    entry,
    do: doing,
    exit,
    internal: internal.map(({ event, guard, action }) => ({ event, guard, action })),
  };
}
