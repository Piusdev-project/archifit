'use client';

import { useStore, type Edge, type EdgeProps, type ReactFlowState } from '@xyflow/react';

import type { EdgeData } from '@/types/playground';
import { edgePath, routePoints, toBorder, type EdgePath } from '@/utils/playground/edgePath';
import type { Toned } from '@/utils/playground/flow';

// React Flow Edge type alias: a 'semantic' edge carries EdgeData as data.
export type SemanticEdgeType = Edge<EdgeData & Toned, 'semantic'>;

export const positionOf = (s: ReactFlowState, id: string) =>
  s.nodeLookup.get(id)?.internals.userNode.position;

// Shape of an edge other than a sequence message, as SemanticEdge draws it.
export function useEdgeShape({
  source,
  target,
  sourceX: rawSourceX,
  sourceY: rawSourceY,
  targetX: rawTargetX,
  targetY: rawTargetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<SemanticEdgeType>): EdgePath {
  const route = data?.route;
  const sourceAt = useStore((s) => (route ? positionOf(s, source) : undefined));
  const targetAt = useStore((s) => (route ? positionOf(s, target) : undefined));
  const [sourceX, sourceY] = toBorder(rawSourceX, rawSourceY, sourcePosition);
  const [targetX, targetY] = toBorder(rawTargetX, rawTargetY, targetPosition);

  // Drawn with right angles. Only a cycle/back-edge sharing the same side goes around outside.
  return edgePath({
    self: source === target,
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    route: routePoints(route, sourceAt, targetAt),
  });
}
