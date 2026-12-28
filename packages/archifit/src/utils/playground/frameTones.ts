// Colors that tell the frames of a drawing apart. A part takes the color of its frame, and a line
// the color of the part it reaches. Color keeps its usual meaning where that says more: the field
// of a part when several fields are drawn, or the kind of a line when the kinds differ in color.

import type { Domain, FrameColor, FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import { defaultProviderFor } from './catalog';
import { EDGE_META } from './edges';
import { findContainingFrameId, getNodeRect } from './geometry';

export interface FrameTones {
  nodes: ReadonlyMap<string, FrameColor>;
  edges: ReadonlyMap<string, FrameColor>;
}

const NO_FRAME: FrameColor = 'neutral';

// Every cloud provider has the same color.
const fieldOf = (domain: Domain) => (defaultProviderFor(domain) ? 'cloud' : domain);

export const toneStroke = (tone: FrameColor) => `var(--frame-${tone})`;

export function frameTones(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>
): FrameTones {
  const none = new Map<string, FrameColor>();
  // The other shapes have no field color.
  const parts = nodes.filter((n) => (n.type ?? 'domain') === 'domain');
  if (new Set(parts.map((n) => fieldOf(n.data.domain))).size !== 1) {
    return { nodes: none, edges: none };
  }

  const colorOf = new Map<string | null, FrameColor>(frames.map((f) => [f.id, f.color]));
  const framed = parts.map(
    (n) => [n.id, colorOf.get(findContainingFrameId(getNodeRect(n), frames))] as const
  );
  if (new Set(framed.flatMap(([, color]) => color ?? [])).size < 2) {
    return { nodes: none, edges: none };
  }
  const tones = new Map(framed.map(([id, color]) => [id, color ?? NO_FRAME]));

  const oneColor = new Set(edges.map((e) => EDGE_META[e.data.kind].stroke)).size === 1;
  if (!oneColor || !edges.every((e) => tones.has(e.target))) return { nodes: tones, edges: none };
  return { nodes: tones, edges: new Map(edges.map((e) => [e.id, tones.get(e.target)!])) };
}
