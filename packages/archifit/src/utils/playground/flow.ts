// Turns diagram data into React Flow nodes and edges. Used by canvas, preview, and HTML file.

import type { Edge as RFEdge, Node as RFNode } from '@xyflow/react';

import type {
  EdgeData,
  FrameColor,
  FrameNode,
  GraphEdge,
  GraphNode,
  NodeData,
} from '@/types/playground';

import { nameIn, type Locale } from '@/i18n/localized';

import { EDGE_META, edgeLabelText } from './edges';
import { toneStroke, type FrameTones } from './frameTones';
import { isContainerNode } from './geometry';
import type { Diagram } from './shareLink';

// Lines are at 0 too, and React Flow paints nodes after them.
const HOLDER_Z = 0;
// Over the border of a holder, which can cross a label. Other nodes are at 1 too and painted later.
export const EDGE_LABEL_Z = 1;

// Color from frameTones. Only for drawing, so it is not in the saved data.
export interface Toned {
  tone?: FrameColor;
}

// Repaints a node of any shape: cards read their tone, and all shapes draw with these variables.
export const pickedStyle = ({ color }: Pick<NodeData, 'color'>) =>
  color && {
    '--field-class': toneStroke(color),
    '--rule': toneStroke(color),
    '--mark': toneStroke(color),
  };

interface Selected {
  nodeIds: string[];
  edgeIds: string[];
  frameIds: string[];
}

// Frames and holders sit behind the other nodes but over the lines, so a line never covers a name.
// HolderFill paints their background under the lines.
// The wrapper has pointerEvents:none so the empty body passes to the pane (marquee can start).
// Moving: the FrameNode title/border strip (pointer-events-auto) bubbles to the wrapper.
export function toFlowNodes(
  nodes: ReadonlyArray<GraphNode>,
  frames: ReadonlyArray<FrameNode>,
  selection?: Pick<Selected, 'nodeIds' | 'frameIds'>,
  tones?: FrameTones
): RFNode[] {
  const selectedSet = new Set(selection?.nodeIds);
  const frameSelectedSet = new Set(selection?.frameIds);

  const frameNodes: RFNode[] = frames.map((f) => ({
    id: f.id,
    type: 'frame',
    position: f.position,
    data: { label: f.label, titleX: f.titleX, color: f.color },
    style: { width: f.width, height: f.height, pointerEvents: 'none' },
    width: f.width,
    height: f.height,
    selected: frameSelectedSet.has(f.id),
    draggable: true,
    connectable: false,
    zIndex: HOLDER_Z,
  }));

  // A card shows the color of its frame by itself and keeps its border.
  const colorOf = (n: GraphNode) =>
    n.data.color ?? ((n.type ?? 'domain') === 'domain' ? undefined : tones?.nodes.get(n.id));

  const graphNodes: RFNode<NodeData>[] = nodes.map((n) => ({
    id: n.id,
    position: n.position,
    data: tones?.nodes.has(n.id) ? { ...n.data, tone: tones.nodes.get(n.id) } : n.data,
    type: n.type ?? 'domain',
    selected: selectedSet.has(n.id),
    style: {
      ...pickedStyle({ color: colorOf(n) }),
      // Clicks pass through Lifeline dashes and the inside of Fragments and holders.
      ...((n.type === 'seq-lifeline' || n.type === 'seq-fragment' || isContainerNode(n)) && {
        pointerEvents: 'none' as const,
      }),
    },
    // A Fragment fills its name tab itself, and messages are drawn over its body.
    zIndex: n.type === 'seq-fragment' ? -1 : isContainerNode(n) ? HOLDER_Z : 1,
  }));

  // Frames come first so they paint behind nodes.
  return [...frameNodes, ...graphNodes];
}

export function toFlowEdges(
  edges: ReadonlyArray<GraphEdge>,
  selection?: Pick<Selected, 'edgeIds'>,
  tones?: FrameTones
): RFEdge<EdgeData>[] {
  const selectedSet = new Set(selection?.edgeIds);
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? null,
    targetHandle: e.targetHandle ?? null,
    data: tones?.edges.has(e.id) ? { ...e.data, tone: tones.edges.get(e.id) } : e.data,
    type: e.type ?? 'semantic',
    selected: selectedSet.has(e.id),
  }));
}

// Nodes and edges of a diagram nobody edits. Each part is a button that opens its explanation.
export function toReadOnlyFlow(
  { nodes, edges, frames }: Diagram,
  tones: FrameTones,
  locale: Locale
): { nodes: RFNode[]; edges: RFEdge<EdgeData>[] } {
  const labels = new Map(nodes.map((n) => [n.id, n.data.label]));
  return {
    nodes: toFlowNodes(nodes, frames, undefined, tones).map((n) => ({
      ...n,
      // React Flow blocks the pointer when dragging and selecting are off. Parts that let clicks
      // through keep their own value.
      style: { pointerEvents: 'all' as const, ...n.style },
      focusable: n.type !== 'frame' && n.type !== 'seq-fragment',
      ariaRole: n.type === 'frame' ? undefined : ('button' as const),
      ariaLabel: String(n.data.label),
    })),
    edges: toFlowEdges(edges, undefined, tones).map((e) => ({
      ...e,
      ariaRole: 'button' as const,
      ariaLabel: [
        `${labels.get(e.source)} → ${labels.get(e.target)}`,
        edgeLabelText(e.data!) || nameIn(EDGE_META[e.data!.kind], locale),
      ].join(', '),
    })),
  };
}
