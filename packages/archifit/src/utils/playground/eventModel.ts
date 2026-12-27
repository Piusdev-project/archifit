// Event modeling: the row of each part, from the top.

import type { GraphNode } from '@/types/playground';

const ROW: Readonly<Record<string, number>> = {
  'backend:command': 0,
  'backend:domain-event': 1,
  'backend:read-model': 2,
};

export function eventModelRow(node: GraphNode): number | undefined {
  return ROW[node.data.catalogId];
}

// Ids of parts to lay out in rows: groups joined by lines that hold nothing but commands, domain
// events, and read models. Domain events alone also appear in ordinary backend drawings.
export function eventModelIds(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<{ source: string; target: string }>
): Set<string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const next = new Map(nodes.map((n) => [n.id, [] as string[]]));
  for (const { source, target } of edges) {
    next.get(source)?.push(target);
    next.get(target)?.push(source);
  }
  const found = new Set<string>();
  const seen = new Set<string>();
  for (const { id } of nodes) {
    if (seen.has(id)) continue;
    const group = new Set([id]);
    for (const member of group) for (const other of next.get(member) ?? []) group.add(other);
    for (const member of group) seen.add(member);
    const rows = [...group].map((member) => {
      const node = byId.get(member);
      return node && eventModelRow(node);
    });
    if (rows.includes(undefined) || rows.every((row) => row === 1)) continue;
    for (const member of group) found.add(member);
  }
  return found;
}
