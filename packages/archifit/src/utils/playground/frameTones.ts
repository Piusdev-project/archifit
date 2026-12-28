// Colors that tell the frames of a drawing apart. A part takes the color of its frame, and a line
// the color of the part it reaches. Color keeps its usual meaning where that says more: the field
// of a part when several fields are drawn, or the kind of a line when the kinds differ in color.
// A color the user picked wins over all of this.

import type { Domain, FrameColor, FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import { defaultProviderFor } from './catalog';
import { isDeploymentNode } from './deployment';
import { EDGE_META } from './edges';
import { findContainingFrameId, getNodeRect } from './geometry';

export interface FrameTones {
  nodes: ReadonlyMap<string, FrameColor>;
  edges: ReadonlyMap<string, FrameColor>;
  // Every line has the color of the part it reaches, unless the user picked another
  byTarget: boolean;
}

const NO_FRAME: FrameColor = 'neutral';

// Every cloud provider has the same color.
const fieldOf = (domain: Domain) => (defaultProviderFor(domain) ? 'cloud' : domain);

export const toneStroke = (tone: FrameColor) => `var(--frame-${tone})`;

const hasOneColor = (edges: ReadonlyArray<GraphEdge>) =>
  new Set(edges.map((e) => EDGE_META[e.data.kind].stroke)).size === 1;

// Empty when the frames do not tell the parts apart.
function partTones(
  nodes: ReadonlyArray<GraphNode>,
  frames: ReadonlyArray<FrameNode>
): Map<string, FrameColor> {
  const isCard = (n: GraphNode) => (n.type ?? 'domain') === 'domain';
  // Only cards have a field color. Deployment shapes have no color of their own to keep.
  if (new Set(nodes.filter(isCard).map((n) => fieldOf(n.data.domain))).size > 1) return new Map();
  const parts = nodes.filter((n) => isCard(n) || isDeploymentNode(n));

  const colorOf = new Map<string | null, FrameColor>(frames.map((f) => [f.id, f.color]));
  const framed = parts.map(
    (n) => [n.id, colorOf.get(findContainingFrameId(getNodeRect(n), frames))] as const
  );
  if (new Set(framed.flatMap(([, color]) => color ?? [])).size < 2) return new Map();
  return new Map(framed.map(([id, color]) => [id, color ?? NO_FRAME]));
}

export function frameTones(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>
): FrameTones {
  const tones = partTones(nodes, frames);
  const oneColor = hasOneColor(edges);
  const byTarget = oneColor && edges.every((e) => tones.has(e.target));

  const picked = new Map(nodes.flatMap((n) => (n.data.color ? [[n.id, n.data.color]] : [])));
  for (const [id, color] of picked) tones.set(id, color);
  const reached = byTarget ? tones : oneColor ? picked : new Map<string, FrameColor>();
  return {
    nodes: tones,
    edges: new Map(
      edges.flatMap((e) => {
        const color = e.data.color ?? reached.get(e.target);
        return color ? [[e.id, color]] : [];
      })
    ),
    byTarget,
  };
}
