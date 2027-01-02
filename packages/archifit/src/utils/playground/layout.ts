import type {
  BarOrientation,
  EdgeRoute,
  FrameNode,
  GraphEdge,
  GraphNode,
  NodeSide,
  ReasonSide,
  UmlMembers,
} from '@/types/playground';

import { barSize } from './activity';
import {
  arcBackEdges,
  CLEAR,
  comesClose,
  crossingCount,
  labelRect,
  LINE_ROOM,
  lengthOf,
  settleLines,
  smallSteps,
} from './backEdges';
import { isDataSource } from './dataFlow';
import { edgeLabelSize, SELF_LOOP, textEm } from './edgePath';
import { c4TypeLine } from './c4';
import { EDGE_META, edgeLabelText } from './edges';
import { eventModelIds, eventModelRow } from './eventModel';
import { isDiamond } from './flowchart';
import { drawStraight, rerouteLines } from './reroute';
import {
  boundsOf,
  getFrameRect,
  getNodeRect,
  inflate,
  isContainerNode,
  rectContains,
  rectsIntersect,
  type Rect,
} from './geometry';
import { isLayer, LAYER_HEIGHT, LAYER_NAME_WIDTH, LAYER_WIDTH } from './layerStack';
import { isSequenceNode, layoutSequence, sequenceDiagrams } from './sequence';
import { isTreeItem } from './tree';

// Options for the ELK layered algorithm.
export interface LayoutOptions {
  direction: 'DOWN' | 'RIGHT';
  // Minimum holder sizes. Defaults to current sizes; unlisted parts shrink to fit content.
  minSizes?: ReadonlyMap<string, { width: number; height: number }>;
}

// Default node size. Only class-box (UML) is a little taller.
// Exported because geometry.ts and other modules must use the same sizes.
export const DEFAULT_NODE_WIDTH = 200;
export const DEFAULT_NODE_HEIGHT = 80;
export const CLASS_BOX_NODE_HEIGHT = 100;
// Distance of the reason text (NodeReason) from the node's left edge, and its width.
export const REASON_LEFT = 20;
export const REASON_WIDTH = 240;
// Default leader line length, and the middle of the title's first line it points at on the right.
export const REASON_DROP = 28;
export const REASON_TITLE_MID = 10;
// NodeReason font and line sizes. Title 15px with leading-snug, body 14px with leading-normal.
const REASON_TITLE_PX = 15;
const REASON_BODY_PX = 14;
const REASON_LINE = 21;
const REASON_TITLE_GAP = 6;
const REASON_BODY_GAP = 2;

export const CLASS_BOX_HEADER_HEIGHT = 44;
export const MEMBER_ROW_HEIGHT = 18;
export const COMPARTMENT_PADDING_Y = 6;
const CLASS_BOX_OUTER_BORDERS = 2;
const COMPARTMENT_DIVIDER = 1;

export function classBoxHeight(members: UmlMembers): number {
  const compartment = (rows: number) => rows * MEMBER_ROW_HEIGHT + COMPARTMENT_PADDING_Y * 2;
  const natural =
    CLASS_BOX_HEADER_HEIGHT +
    compartment(members.attributes.length) +
    compartment(members.operations.length) +
    CLASS_BOX_OUTER_BORDERS +
    COMPARTMENT_DIVIDER;
  return Math.max(CLASS_BOX_NODE_HEIGHT, natural);
}

// Overestimates lines: Hangul 1em, other characters 0.6em, spaces 0.3em, wrapped by word.
function lineCount(text: string, px: number): number {
  let lines = 1;
  let x = 0;
  for (const word of text.split(' ')) {
    const w = [...word].reduce((sum, ch) => sum + (/[\u1100-\uD7FF]/.test(ch) ? 1 : 0.6) * px, 0);
    const next = x === 0 ? w : x + 0.3 * px + w;
    if (x > 0 && next > REASON_WIDTH) {
      lines += 1;
      x = w;
    } else {
      x = next;
    }
  }
  return lines;
}

function reasonTextHeight(text: string): number {
  const [title, ...rest] = text.split('\n');
  const body = rest.join(' ');
  return (
    lineCount(title, REASON_TITLE_PX) * REASON_LINE +
    (body ? REASON_BODY_GAP + lineCount(body, REASON_BODY_PX) * REASON_LINE : 0)
  );
}

// Reason text area (with leader) from the node's top left. Same spot where NodeReason draws it.
export function reasonFootprint(
  size: { width: number; height: number },
  text: string,
  side: ReasonSide = 'bottom',
  drop: number = REASON_DROP
): Rect {
  const height = reasonTextHeight(text);
  // Includes the dot (8px across) at the end of the leader.
  if (side === 'bottom') {
    return {
      x: REASON_LEFT - 4,
      y: size.height,
      width: REASON_WIDTH + 4,
      height: drop + REASON_TITLE_GAP + height,
    };
  }
  const top = Math.min(size.height / 2, REASON_TITLE_MID) - REASON_TITLE_MID;
  return { x: size.width, y: top, width: drop + REASON_WIDTH, height };
}

export function reasonRect(node: GraphNode): Rect | null {
  if (!node.data.reason) return null;
  const rect = getNodeRect(node);
  const f = reasonFootprint(rect, node.data.reason, node.data.reasonSide, node.data.reasonDrop);
  return { ...f, x: rect.x + f.x, y: rect.y + f.y };
}

// Width of the name row of a holder, from its left. A row without a fill takes only its text, so
// lines may pass beside it. Sizes match the node components.
function nameWidth(node: GraphNode): number {
  const { width } = getNodeRect(node);
  const name = 12 + 14 * textEm(node.data.label);
  const type = (text: string) => 8 + 11 * textEm(text);
  const note = node.data.description ? 8 + 12 * textEm(node.data.description) : 0;
  switch (node.type) {
    case 'df-boundary':
      return Math.min(width, name + type('[Trust boundary]') + note);
    case 'c4-boundary':
      return Math.min(width, name + type(c4TypeLine(node.data.boundary)) + note);
    case 'dep-node':
      return Math.min(width, Math.max(name + note, 12 + 12 * textEm('«executionEnvironment»')));
    default:
      return width;
  }
}

const frameNameWidth = (label: string) => FRAME_SWATCH + 12 * textEm(label);

// Where the name of a frame starts, from the left edge: the first place above the border that is
// free, or the edge itself if there is none.
function frameNameX(frame: Rect, label: string, taken: ReadonlyArray<Rect>): number {
  const width = Math.min(frame.width, frameNameWidth(label));
  const row = { ...frame, y: frame.y - FRAME_TITLE, height: FRAME_TITLE };
  let x = frame.x;
  for (const r of taken.filter((t) => rectsIntersect(t, row)).sort((a, b) => a.x - b.x)) {
    if (r.x >= x + width + FRAME_NAME_GAP) break;
    x = Math.max(x, r.x + r.width + FRAME_NAME_GAP);
  }
  return x + width <= frame.x + frame.width ? x - frame.x : 0;
}

type Direction = LayoutOptions['direction'];

// Flow axis and the axis beside it (cross).
const AXIS = {
  DOWN: { flow: 'y', cross: 'x', flowSize: 'height', crossSize: 'width' },
  RIGHT: { flow: 'x', cross: 'y', flowSize: 'width', crossSize: 'height' },
} as const;

// Sides per direction. out/in face each other along the flow; after/before are on the cross axis.
// Reason text goes on the after side, clear of the flow. Backward edges with no route use before.
// Swimlanes sit side by side on the cross axis, so they put reason text at the flow end.
const SIDES: Record<
  Direction,
  {
    out: NodeSide;
    in: NodeSide;
    after: NodeSide;
    before: NodeSide;
    reason: ReasonSide;
    laneReason: ReasonSide;
  }
> = {
  DOWN: {
    out: 'bottom',
    in: 'top',
    after: 'right',
    before: 'left',
    reason: 'right',
    laneReason: 'bottom',
  },
  RIGHT: {
    out: 'right',
    in: 'left',
    after: 'bottom',
    before: 'top',
    reason: 'bottom',
    laneReason: 'right',
  },
};

// ELK outside label spot. It reserves a margin of label size so reason text overlaps nothing.
const LABEL_PLACEMENT: Record<ReasonSide, string> = {
  bottom: 'OUTSIDE V_BOTTOM H_LEFT',
  right: 'OUTSIDE V_TOP H_RIGHT H_PRIORITY',
};

const LOOP_PLACEMENT: Record<NodeSide, string> = {
  top: 'OUTSIDE V_TOP H_CENTER',
  bottom: 'OUTSIDE V_BOTTOM H_CENTER',
  left: 'OUTSIDE V_CENTER H_LEFT',
  right: 'OUTSIDE V_CENTER H_RIGHT',
};

export const isSelfLoop = (e: GraphEdge) =>
  e.source === e.target && !EDGE_META[e.data.kind].sequence;
const loopSide = (e: GraphEdge) => (e.sourceHandle ?? 'bottom') as NodeSide;

// Moves self-loops to the sides across the flow, where no line leaves or enters. Reason text sits
// on the `after` side, so `before` comes first.
function turnSelfLoops(edges: ReadonlyArray<GraphEdge>, direction: Direction): GraphEdge[] {
  const { before, after } = SIDES[direction];
  const seen = new Map<string, number>();
  return edges.map((e) => {
    if (!isSelfLoop(e)) return e;
    const nth = seen.get(e.source) ?? 0;
    seen.set(e.source, nth + 1);
    const side = nth % 2 === 0 ? before : after;
    return { ...e, sourceHandle: side, targetHandle: side };
  });
}

// From the node border to the label
const LOOP_REACH = SELF_LOOP + 4;

// Size of a self-loop with its label
function loopSize(e: GraphEdge): { width: number; height: number } {
  const { width, height } = edgeLabelSize(edgeLabelText(e.data) ?? '');
  const upright = loopSide(e) === 'top' || loopSide(e) === 'bottom';
  return upright ? { width, height: height + LOOP_REACH } : { width: width + LOOP_REACH, height };
}

// Area beside the node that a self-loop and its label take
export function loopRect(e: GraphEdge, node: Rect): Rect {
  const size = loopSize(e);
  const side = loopSide(e);
  const middle = {
    x: node.x + (node.width - size.width) / 2,
    y: node.y + (node.height - size.height) / 2,
  };
  if (side === 'top') return { ...size, ...middle, y: node.y - size.height };
  if (side === 'bottom') return { ...size, ...middle, y: node.y + node.height };
  if (side === 'left') return { ...size, ...middle, x: node.x - size.width };
  return { ...size, ...middle, x: node.x + node.width };
}

const PORT_SIDE: Record<NodeSide, string> = {
  top: 'NORTH',
  right: 'EAST',
  bottom: 'SOUTH',
  left: 'WEST',
};

function middleOf(side: NodeSide, { width, height }: { width: number; height: number }): Point {
  if (side === 'top') return { x: width / 2, y: 0 };
  if (side === 'bottom') return { x: width / 2, y: height };
  return { x: side === 'left' ? 0 : width, y: height / 2 };
}

// Corner of a diamond that each line leaves from, by edge id. One line follows the flow and the
// next two take the sides, except the side that holds reason text. A line that leads back to the
// diamond gives way to one that moves on.
function diamondExits(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  direction: Direction,
  first: 'after' | 'before'
): Map<string, NodeSide> {
  const { out, after, before } = SIDES[direction];
  const flanks = first === 'after' ? [after, before] : [before, after];
  const leadsBack = (edge: GraphEdge) => {
    const seen = new Set([edge.target]);
    for (const id of seen) for (const e of edges) if (e.source === id) seen.add(e.target);
    return seen.has(edge.source);
  };
  const exits = new Map<string, NodeSide>();
  for (const node of nodes.filter(isDiamond)) {
    const leaving = edges.filter((e) => e.source === node.id && !isSelfLoop(e));
    const free = flanks.filter((side) => side !== after || !node.data.reason);
    const straight = leaving.find((e) => !leadsBack(e)) ?? leaving[0];
    leaving.filter((e) => e !== straight).forEach((e, i) => exits.set(e.id, free[i] ?? out));
    if (straight) exits.set(straight.id, out);
  }
  return exits;
}

// Node data that layout changes: holder size, reason side, Fork/Join bar orientation.
export interface NodePatch {
  width?: number;
  height?: number;
  reasonSide?: ReasonSide;
  reasonDrop?: number;
  orientation?: BarOrientation;
}

// Result of one auto layout. Only holders have a frame rectangle.
export interface LayoutResult {
  positions: Record<string, { x: number; y: number }>;
  nodeData: Record<string, NodePatch>;
  frames: Record<string, Rect & { titleX?: number }>;
  // Edge end sides picked again from the laid out positions.
  handles: Record<string, { sourceHandle: NodeSide; targetHandle: NodeSide }>;
  // Edge routes. Even when skipping layers or going back, they avoid nodes, reasons, and labels.
  routes: Record<string, EdgeRoute>;
}

// Writes the layout result into the graph. Mutates the given objects.
export function applyLayoutResult(
  graph: { nodes: GraphNode[]; edges: GraphEdge[]; frames: FrameNode[] },
  { positions, nodeData, frames, handles, routes }: LayoutResult
): void {
  for (const node of graph.nodes) {
    const next = positions[node.id];
    if (next) node.position = { x: next.x, y: next.y };
    const patch = nodeData[node.id];
    if (patch) Object.assign(node.data, patch);
  }
  for (const edge of graph.edges) {
    const sides = handles[edge.id];
    if (sides) Object.assign(edge, sides);
    if (routes[edge.id]) edge.data.route = routes[edge.id];
    else delete edge.data.route;
  }
  for (const frame of graph.frames) {
    const rect = frames[frame.id];
    if (!rect) continue;
    frame.position = { x: rect.x, y: rect.y };
    frame.width = rect.width;
    frame.height = rect.height;
    if (rect.titleX) frame.titleX = rect.titleX;
    else delete frame.titleX;
  }
}

interface Part {
  id: string;
  rect: Rect;
  reason?: string;
}

// A box given to ELK. Sequence parts are laid out first, then moved as one block per parent and
// diagram. Swimlanes under one parent form one pool block with its own layout (layoutPool). Layers
// under one parent, and the parts of an event model, form one block of rows (layoutRows).
type LayoutBox =
  | ({ kind: 'node' } & Part)
  | { kind: 'sequence'; id: string; rect: Rect; memberIds: string[] }
  | ({ kind: 'frame' | 'container' } & Part)
  | { kind: 'pool'; id: string; rect: Rect; lanes: Part[]; members: (Part & { lane: string })[] }
  // Layers are the holders of the rows, from top to bottom. An event model has none.
  | { kind: 'rows'; id: string; rect: Rect; layers: Part[]; rowOf: ReadonlyMap<string, number> };

type RowsBox = Extract<LayoutBox, { kind: 'rows' }>;

// Inner padding of a holder (ELK padding). contains nodes leave extra room on top for the header.
const PAD = 24;
const HEAD = 56;
const CONTAINER_PADDING = `[top=${HEAD},left=${PAD},bottom=${PAD},right=${PAD}]`;
// Height of the frame name above its border
const FRAME_TITLE = 28;
// Color swatch and gap before the title
const FRAME_SWATCH = 20;
// Clear space between a frame name and a line beside it
const FRAME_NAME_GAP = 8;
const NODE_SPACING = 60;
// Room for an arrowhead between a label and the part below it, and between a label and a line
const ARROW_ROOM = 16;
const LABEL_GAP = 6;
// Clear space around reason text
const REASON_ROOM = LABEL_GAP * 2;
// Size that still fits the name when shrinking to content
const HOLDER_MIN = { width: 200, height: 120 };

interface ElkLabel {
  id: string;
  text: string;
  x?: number;
  y?: number;
  width: number;
  height: number;
  layoutOptions?: Record<string, string>;
}

interface ElkNode {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  children?: ElkNode[];
  labels?: ElkLabel[];
  ports?: { id: string; x: number; y: number; layoutOptions: Record<string, string> }[];
  edges?: ElkEdge[];
  layoutOptions?: Record<string, string>;
}

type Point = { x: number; y: number };

interface ElkEdge {
  id: string;
  sources: string[];
  targets: string[];
  layoutOptions?: Record<string, string>;
  container?: string;
  labels?: ElkLabel[];
  sections?: { startPoint: Point; endPoint: Point; bendPoints?: Point[] }[];
}

interface Elk {
  layout(graph: ElkNode): Promise<unknown>;
}

const area = (r: Rect) => r.width * r.height;
const shift = <T extends Point>(r: T, by: Point): T => ({
  ...r,
  x: r.x + by.x,
  y: r.y + by.y,
});

// Orientation for the direction. Fork/Join bars lie across the flow.
function orientationFor(direction: Direction): BarOrientation {
  return direction === 'DOWN' ? 'horizontal' : 'vertical';
}

function layoutRect(n: GraphNode, direction: Direction): Rect {
  const rect = getNodeRect(n);
  return n.type === 'act-bar' ? { ...rect, ...barSize(orientationFor(direction)) } : rect;
}

// With `overhang`, reason text wider than its node takes that width from the gap beside the node.
function reasonLabels(part: Part, side: ReasonSide, overhang = false): ElkLabel[] | undefined {
  if (!part.reason) return undefined;
  const f = reasonFootprint(part.rect, part.reason, side);
  const width = f.x + f.width;
  return [
    {
      // With empty text, ELK treats the label as absent and reserves no space.
      id: `${part.id}:reason`,
      text: part.reason,
      // ELK aligns a bottom label to the node's left edge, so add the leader offset to the width.
      width: side === 'right' ? f.width : overhang ? Math.min(width, part.rect.width) : width,
      height: f.height,
      layoutOptions: { 'elk.nodeLabels.placement': LABEL_PLACEMENT[side] },
    },
  ];
}

// Canvas area of a common laptop screen
export const SCREEN = { width: 1200, height: 700 };
// Below this zoom, node text is too small to read once the drawing fits the screen.
export const READABLE_ZOOM = 0.5;
// Enlargement that is worth wrapping lines or changing direction for
const CLEAR_GAIN = 1.2;

// How to make a drawing smaller when it is too small to read
interface Fit {
  // Where the flow may be cut: only where one line passes, or anywhere
  wrap?: 'SINGLE_EDGE' | 'MULTI_EDGE';
  // Closer layers and thinner frame padding
  dense?: boolean;
  // Which lines have a label that takes a layer of its own
  labeled?: 'some' | 'all';
}

// Centers a parent over its children and keeps the order of siblings.
const TREE_OPTIONS = {
  'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
  // Puts the line that joins siblings halfway between them and the parent.
  'elk.layered.spacing.nodeNodeBetweenLayers': '64',
  'elk.layered.spacing.edgeNodeBetweenLayers': '32',
  'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
};

// Every label takes a layer gap on both sides, so labels need a closer gap. A line without a label has
// only one, so it needs more when both kinds are drawn. Nested frames add up their padding.
const LAYER_SPACING = { none: 100, some: 60, all: 40 };
// The name of an inner frame sits above its border, and a line down the first part passes to the
// right of it, so the top and left keep more room.
const FRAME_PADDING = {
  normal: '[top=40,left=40,bottom=40,right=40]',
  dense: `[top=${FRAME_TITLE + 4},left=40,bottom=24,right=24]`,
};

function layeredOptions(
  direction: Direction,
  { wrap, dense, labeled }: Fit
): Record<string, string> {
  const spacing = LAYER_SPACING[dense ? 'all' : (labeled ?? 'none')];
  return {
    'elk.algorithm': 'layered',
    'elk.direction': direction,
    'elk.layered.spacing.nodeNodeBetweenLayers': String(spacing),
    'elk.spacing.nodeNode': String(NODE_SPACING),
    'elk.spacing.labelNode': '0',
    // Room for an arrowhead between a part and a line that passes above or below it.
    'elk.spacing.edgeNode': String(LINE_ROOM),
    'elk.layered.crossingMinimization.semiInteractive': 'true',
    // Backward edges also leave the out side, loop back to the in side, and avoid forward ones.
    'elk.layered.feedbackEdges': 'true',
    ...(wrap && {
      'elk.layered.wrapping.strategy': wrap,
      // The default way of moving cuts to a legal spot crashes on some nested graphs.
      'elk.layered.wrapping.validify.strategy': 'LOOK_BACK',
      'elk.aspectRatio': String(SCREEN.width / SCREEN.height),
    }),
  };
}

// Containment comes from positions before layout. Same "fully inside" rule as frame membership,
// and the smallest of several holders is the parent.
function buildBoxes(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  sequence: Record<string, { x: number; y: number }>,
  diagramOf: ReadonlyMap<string, number>,
  direction: Direction
) {
  const containers = nodes.filter(isContainerNode);
  const holders: LayoutBox[] = [
    ...frames.map((f) => ({ kind: 'frame' as const, id: f.id, rect: getFrameRect(f) })),
    ...containers.map((n) => ({
      kind: 'container' as const,
      id: n.id,
      rect: getNodeRect(n),
      reason: n.data.reason,
    })),
  ];
  const holderOf = (rect: Rect) =>
    holders
      .filter((h) => area(h.rect) > area(rect) && rectContains(h.rect, rect))
      .sort((a, b) => area(a.rect) - area(b.rect))[0]?.id ?? null;

  let boxes = [...holders];
  const parentOf = new Map<string, string | null>(holders.map((h) => [h.id, holderOf(h.rect)]));
  const boxOf = new Map<string, string>();
  const sequenceBoxes = new Map<string, Extract<LayoutBox, { kind: 'sequence' }>>();

  for (const n of nodes) {
    const rect = getNodeRect(n);
    const parent = holderOf(rect);
    if (isSequenceNode(n)) {
      const moved = { ...rect, ...sequence[n.id] };
      // Reason text of sequence parts moves with the block, so it counts in the block size.
      const reason = reasonRect({ ...n, position: moved });
      const rects = reason ? [moved, reason] : [moved];
      const key = `${parent}:${diagramOf.get(n.id)}`;
      let box = sequenceBoxes.get(key);
      if (box) {
        box.rect = boundsOf([box.rect, ...rects]);
        box.memberIds.push(n.id);
      } else {
        box = {
          kind: 'sequence',
          id: `sequence:${n.id}`,
          rect: boundsOf(rects),
          memberIds: [n.id],
        };
        sequenceBoxes.set(key, box);
        boxes.push(box);
        parentOf.set(box.id, parent);
      }
      boxOf.set(n.id, box.id);
    } else {
      boxOf.set(n.id, n.id);
      if (!isContainerNode(n)) {
        boxes.push({
          kind: 'node',
          id: n.id,
          rect: layoutRect(n, direction),
          reason: n.data.reason,
        });
        parentOf.set(n.id, parent);
      }
    }
  }

  // Swimlanes with the same parent form a pool. With holders or sequences inside, use the normal
  // hierarchical layout.
  const lanesByParent = new Map<string | null, Part[]>();
  for (const n of containers.filter((c) => c.type === 'act-partition')) {
    const parent = parentOf.get(n.id) ?? null;
    const lane = boxes.find((b) => b.id === n.id) as Part;
    lanesByParent.set(parent, [...(lanesByParent.get(parent) ?? []), lane]);
  }
  for (const [parent, lanes] of lanesByParent) {
    const laneIds = new Set(lanes.map((l) => l.id));
    const inside = boxes.filter((b) => laneIds.has(parentOf.get(b.id) ?? ''));
    if (inside.some((b) => b.kind !== 'node')) continue;
    const pool: LayoutBox = {
      kind: 'pool',
      id: `pool:${lanes[0].id}`,
      rect: boundsOf(lanes.map((l) => l.rect)),
      lanes,
      members: inside.map((b) => ({ ...(b as Part), lane: parentOf.get(b.id) ?? '' })),
    };
    const moved = new Set([...laneIds, ...inside.map((b) => b.id)]);
    boxes = [...boxes.filter((b) => !moved.has(b.id)), pool];
    parentOf.set(pool.id, parent);
    for (const id of moved) boxOf.set(id, pool.id);
  }

  const addRows = (parent: string | null, layers: Part[], rowOf: Map<string, number>) => {
    const inside = boxes.filter((b) => rowOf.has(b.id));
    const rows: LayoutBox = {
      kind: 'rows',
      id: `rows:${(layers[0] ?? inside[0]).id}`,
      rect: boundsOf((layers.length > 0 ? layers : inside).map((p) => p.rect)),
      layers,
      rowOf,
    };
    boxes = [...boxes.filter((b) => !layers.some((l) => l.id === b.id)), rows];
    parentOf.set(rows.id, parent);
    for (const layer of layers) boxOf.set(layer.id, rows.id);
    for (const id of rowOf.keys()) parentOf.set(id, rows.id);
  };

  const layersByParent = new Map<string | null, Part[]>();
  for (const n of nodes.filter(isLayer)) {
    const parent = parentOf.get(n.id) ?? null;
    const layer = boxes.find((b) => b.id === n.id) as Part;
    layersByParent.set(parent, [...(layersByParent.get(parent) ?? []), layer]);
  }
  // Inner stacks first, so that an outer layer finds them as one block.
  const largest = (layers: Part[]) => Math.max(...layers.map((l) => area(l.rect)));
  for (const [parent, layers] of [...layersByParent].sort(
    ([, p], [, q]) => largest(p) - largest(q)
  )) {
    layers.sort((p, q) => p.rect.y - q.rect.y || p.rect.x - q.rect.x);
    const rowOf = new Map(layers.map((l, i) => [l.id, i]));
    addRows(
      parent,
      layers,
      new Map(
        boxes.flatMap((b) => {
          const row = rowOf.get(parentOf.get(b.id) ?? '');
          return row === undefined ? [] : [[b.id, row] as const];
        })
      )
    );
  }

  const eventIds = eventModelIds(nodes, edges);
  const eventsByParent = new Map<string | null, Map<string, number>>();
  for (const n of nodes) {
    const parent = parentOf.get(n.id) ?? null;
    if (!eventIds.has(n.id) || boxOf.get(n.id) !== n.id) continue;
    const rowOf = eventsByParent.get(parent) ?? new Map<string, number>();
    eventsByParent.set(parent, rowOf.set(n.id, eventModelRow(n)!));
  }
  for (const [parent, rowOf] of eventsByParent) {
    // A layer already is a row, and a part alone has nothing to line up with.
    if (rowOf.size > 1 && !parent?.startsWith('rows:')) addRows(parent, [], rowOf);
  }
  return { boxes, parentOf, boxOf };
}

// Swimlane layout. Lays out all parts once in layers without lanes to get flow axis positions,
// then gives each lane a band on the cross axis. Parts in one lane and layer move to side rows.
// An edge across several layers gets a row in the target lane, follows it, and has its label there.
async function layoutPool(
  elk: Elk,
  pool: Extract<LayoutBox, { kind: 'pool' }>,
  edges: ElkEdge[],
  direction: Direction,
  { dense }: Fit
) {
  const a = AXIS[direction];
  const sides = SIDES[direction];
  const ids = new Set(pool.members.map((m) => m.id));
  const laid = (await elk.layout({
    id: pool.id,
    // Unconnected groups must share layers so the gaps between layers cross every lane.
    layoutOptions: {
      ...layeredOptions(direction, { dense }),
      'elk.separateConnectedComponents': 'false',
    },
    children: pool.members.map((m) => ({
      id: m.id,
      width: m.rect.width,
      height: m.rect.height,
      labels: reasonLabels(m, sides.reason),
    })),
    edges: edges.filter((e) => ids.has(e.sources[0]) && ids.has(e.targets[0])),
  })) as ElkNode & { edges: ElkEdge[] };
  const at = new Map((laid.children ?? []).map((c) => [c.id, { x: c.x ?? 0, y: c.y ?? 0 }]));
  const members = pool.members.map((m) => {
    const node = { ...m.rect, ...at.get(m.id)! };
    const reason = m.reason ? shift(reasonFootprint(node, m.reason, sides.reason), node) : null;
    return { ...m, node, foot: reason ? boundsOf([node, reason]) : node };
  });
  const memberOf = new Map(members.map((m) => [m.id, m]));
  const end = (r: Rect) => r[a.flow] + r[a.flowSize];
  const centerOf = (r: Rect) => r[a.cross] + r[a.crossSize] / 2;
  const flowEdges = laid.edges.flatMap((e) => {
    if (e.sources[0] === e.targets[0]) return [];
    const l = e.labels?.[0];
    const label = l && { x: l.x ?? 0, y: l.y ?? 0, width: l.width, height: l.height };
    return [
      { id: e.id, source: memberOf.get(e.sources[0])!, target: memberOf.get(e.targets[0])!, label },
    ];
  });

  // A layer is a band that parts and labels take on the flow axis. Gaps between bands are empty in
  // every lane, so an edge crossing there on the cross axis passes through nothing.
  const bands: [number, number][] = [];
  const occupied = [...members.map((m) => m.foot), ...flowEdges.flatMap((e) => e.label ?? [])];
  for (const r of occupied.sort((p, q) => p[a.flow] - q[a.flow])) {
    const last = bands[bands.length - 1];
    if (last && r[a.flow] < last[1]) last[1] = Math.max(last[1], end(r));
    else bands.push([r[a.flow], end(r)]);
  }
  const bandOf = (r: Rect) => bands.findIndex(([s, e]) => r[a.flow] >= s && r[a.flow] < e);
  // Middle of the gap after band i. After the last and before the first it is inside lane padding.
  const gapAfter = (i: number) =>
    i + 1 < bands.length ? (bands[i][1] + bands[i + 1][0]) / 2 : bands[i][1] + PAD / 2;
  const gapBefore = (i: number) => (i > 0 ? gapAfter(i - 1) : bands[0][0] - PAD / 2);

  // Edges turn to the cross axis only in the gaps after the source and before the target.
  // With layers between, or going back, an edge gets a free row (corridor) in the target lane.
  const paths = flowEdges.flatMap((e) => {
    const [i, j] = [bandOf(e.source.foot), bandOf(e.target.foot)];
    if (i === j) return [];
    const [from, to] = [gapAfter(i), gapBefore(j)];
    let corridor: {
      id: string;
      lane: string;
      node: Rect;
      foot: Rect;
      span: [number, number];
    } | null = null;
    if (e.label || from !== to) {
      const ends = [from, to, ...(e.label ? [e.label[a.flow], end(e.label)] : [])];
      const node = e.label ?? { x: 0, y: 0, width: 0, height: 0 };
      if (!e.label) node[a.cross] = (centerOf(e.source.node) + centerOf(e.target.node)) / 2;
      // Widen by 1px so rows that meet in a gap do not share a row.
      const span: [number, number] = [Math.min(...ends) - 1, Math.max(...ends) + 1];
      corridor = { id: `${e.id}:path`, lane: e.target.lane, node, foot: node, span };
    }
    return [{ ...e, from, to, corridor }];
  });
  // Parts in one lane and layer move to side rows even with different flow positions, so no edge
  // passes through another part inside a layer.
  const items = [
    ...members.map((m) => ({ ...m, span: bands[bandOf(m.foot)] })),
    ...paths.flatMap((p) => p.corridor ?? []),
  ];

  const [flowHead, crossHead] = direction === 'DOWN' ? [HEAD, PAD] : [PAD, HEAD];
  const span = boundsOf(occupied);
  const flowLength = flowHead + span[a.flowSize] + PAD;
  // The cross axis size of reason text does not depend on node size.
  const laneReasonSize = (lane: Part) =>
    lane.reason ? reasonFootprint({ width: 0, height: 0 }, lane.reason, sides.laneReason) : null;

  const lanes: Record<string, Rect> = {};
  const positions: Record<string, { x: number; y: number }> = {};
  let cursor = 0;
  for (const lane of [...pool.lanes].sort((p, q) => p.rect.x - q.rect.x || p.rect.y - q.rect.y)) {
    const tracks: { before: number; after: number; spans: [number, number][] }[] = [];
    const trackOf = new Map<string, number>();
    const own = items
      .filter((i) => i.lane === lane.id)
      .sort((p, q) => centerOf(p.node) - centerOf(q.node));
    for (const item of own) {
      const s = item.span;
      let t = tracks.findIndex((tr) => tr.spans.every(([b, e]) => s[1] <= b || e <= s[0]));
      if (t < 0) t = tracks.push({ before: 0, after: 0, spans: [] }) - 1;
      const c = centerOf(item.node);
      tracks[t].before = Math.max(tracks[t].before, c - item.foot[a.cross]);
      tracks[t].after = Math.max(tracks[t].after, item.foot[a.cross] + item.foot[a.crossSize] - c);
      tracks[t].spans.push(s);
      trackOf.set(item.id, t);
    }
    const content =
      tracks.reduce((sum, t) => sum + t.before + t.after, 0) +
      NODE_SPACING * Math.max(0, tracks.length - 1);
    const size = Math.max(crossHead + content + PAD, laneReasonSize(lane)?.[a.crossSize] ?? 0);

    let start = cursor + crossHead + (size - crossHead - PAD - content) / 2;
    const centers = tracks.map((t) => {
      const center = start + t.before;
      start += t.before + t.after + NODE_SPACING;
      return center;
    });
    for (const item of own) {
      const p = { x: 0, y: 0 };
      p[a.flow] = item.node[a.flow] - span[a.flow] + flowHead;
      p[a.cross] = centers[trackOf.get(item.id)!] - item.node[a.crossSize] / 2;
      positions[item.id] = p;
    }
    const rect = { x: 0, y: 0, width: 0, height: 0 };
    rect[a.cross] = cursor;
    rect[a.crossSize] = size;
    rect[a.flowSize] = flowLength;
    lanes[lane.id] = rect;
    cursor += size;
  }

  const point = (flow: number, cross: number) => {
    const p = { x: 0, y: 0 };
    p[a.flow] = flow - span[a.flow] + flowHead;
    p[a.cross] = cross;
    return p;
  };
  const routes: Record<string, { points: Point[]; label?: Point }> = {};
  for (const e of paths) {
    const [s, t] = [e.source, e.target].map((m) => centerOf({ ...m.node, ...positions[m.id] }));
    const c = e.corridor && centerOf({ ...e.corridor.node, ...positions[e.corridor.id] });
    // Drop the middle bend when three points are in a line.
    const points: Point[] = [];
    for (const p of [
      point(end(e.source.node), s),
      point(e.from, s),
      ...(c === null ? [] : [point(e.from, c), point(e.to, c)]),
      point(e.to, t),
      point(e.target.node[a.flow], t),
    ]) {
      const [q, o] = points.slice(-2);
      if (q && o && [q, o, p].every((v) => Math.abs(v[a.cross] - o[a.cross]) < 1e-6)) points.pop();
      else if (q && o && [q, o, p].every((v) => Math.abs(v[a.flow] - o[a.flow]) < 1e-6))
        points.pop();
      points.push(p);
    }
    routes[e.id] = {
      points,
      ...(e.label && c !== null && { label: point(e.label[a.flow] + e.label[a.flowSize] / 2, c) }),
    };
  }

  const size = { width: 0, height: 0 };
  size[a.crossSize] = cursor;
  size[a.flowSize] =
    flowLength + Math.max(0, ...pool.lanes.map((l) => laneReasonSize(l)?.[a.flowSize] ?? 0));
  return { size, lanes, positions, routes };
}

interface LaidRows {
  size: { width: number; height: number };
  layers: Record<string, Rect>;
  // Everything inside, at any depth, from the top left of the block
  placed: Map<string, Rect>;
  routes: Record<string, Pick<EdgeRoute, 'points' | 'label'>>;
}

// Layout of rows that keep their order whatever the lines say. Layers get equal widths and touch
// each other, with a column for the names on the left.
// `lowerRow` has the lower of the two rows for every line that joins different rows.
async function layoutRows(
  elk: Elk,
  box: RowsBox,
  children: ElkNode[],
  edges: ElkEdge[],
  lowerRow: ReadonlyMap<string, number>,
  { dense }: Fit
): Promise<LaidRows> {
  const isStack = box.layers.length > 0;
  const laid = (await elk.layout({
    id: box.id,
    layoutOptions: {
      ...layeredOptions('DOWN', { dense }),
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.separateConnectedComponents': 'false',
      'elk.partitioning.activate': 'true',
      'elk.layered.spacing.nodeNodeBetweenLayers': String(PAD * 2),
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      // Stages of an event model run from left to right in the order given.
      ...(!isStack && {
        'elk.layered.crossingMinimization.forceNodeModelOrder': 'true',
        'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      }),
    },
    children: children.map((c) => ({
      ...c,
      layoutOptions: {
        ...c.layoutOptions,
        'elk.partitioning.partition': String(box.rowOf.get(c.id)),
      },
    })),
    // ELK gives a label its own layer, which would split a row in two. Labels between rows are
    // placed below instead.
    edges: edges.map((e) => (lowerRow.has(e.id) ? { ...e, labels: undefined } : e)),
  })) as ElkNode;

  const placed = placeAll(laid);
  const routes: LaidRows['routes'] = {};
  for (const e of laid.edges ?? []) {
    const route = routeOf(e, placed);
    if (route) routes[e.id] = route;
  }
  const lines = Object.values(routes).map((r) => r.points);
  const feet = (laid.children ?? []).map((c) => {
    const rect = placed.get(c.id)!;
    const labels = (c.labels ?? []).map((l) => shift(sized(l), rect));
    return { row: box.rowOf.get(c.id)!, rect: boundsOf([rect, ...labels]) };
  });
  const rowCount = Math.max(box.layers.length, ...feet.map((f) => f.row + 1));
  const rows = Array.from({ length: rowCount }, (_, row) => {
    const own = feet.filter((f) => f.row === row).map((f) => f.rect);
    return own.length > 0 ? boundsOf(own) : null;
  });

  // Labels stand beside their lines just above the lower row, where every line runs straight down.
  // Labels that would overlap go one above the other.
  const labels = edges
    .flatMap((e) => {
      const row = lowerRow.get(e.id);
      const [label] = e.labels ?? [];
      if (row === undefined || !label || !routes[e.id]) return [];
      const y = rows[row]!.y - 1;
      return [{ id: e.id, row, size: label, x: crossingAt(routes[e.id].points, y)! }];
    })
    .sort((p, q) => p.x - q.x);
  const slots = rows.map((): { x: number; width: number }[][] => []);
  const spots = labels.map(({ id, row, size: { width, height }, x }) => {
    const beside = lines.flatMap((l) => crossingAt(l, rows[row]!.y - 1) ?? []);
    const covered = (left: number) => beside.filter((b) => b > left && b < left + width).length;
    const [right, left] = [x + LABEL_GAP, x - LABEL_GAP - width];
    const side = covered(left) < covered(right) ? ('left' as const) : ('right' as const);
    const range = { x: side === 'left' ? left : right, width };
    const taken = slots[row];
    let slot = taken.findIndex((others) =>
      others.every((o) => range.x >= o.x + o.width || o.x >= range.x + range.width)
    );
    if (slot < 0) slot = taken.push([]) - 1;
    taken[slot].push(range);
    return { id, row, slot, height, range, side };
  });
  const slotHeight = Math.max(0, ...labels.map((l) => l.size.height)) + LABEL_GAP;

  const all = boundsOf([
    ...feet.map((f) => f.rect),
    ...lines.flat().map((p) => ({ ...p, width: 0, height: 0 })),
    ...spots.map((s) => ({ ...s.range, y: rows[s.row]!.y, height: 0 })),
  ]);
  // Where each row starts and ends before it is stretched. An empty one takes no height.
  const margin = isStack ? PAD : 0;
  const spans: { row: number; top: number; bottom: number; extra: number }[] = [];
  rows.forEach((rect, row) => {
    if (!rect) return;
    const last = spans[spans.length - 1];
    let top = all.y - margin;
    let extra = 0;
    if (last) {
      const turns = lines.flat().filter((p) => p.y > last.bottom && p.y < rect.y);
      top = Math.max(last.bottom + PAD, ...turns.map((p) => p.y + LABEL_GAP));
      extra = slots[row].length * slotHeight + Math.max(0, top + PAD - rect.y);
      last.bottom = top;
    }
    spans.push({ row, top, bottom: rect.y + rect.height, extra });
  });
  const lastSpan = spans[spans.length - 1];
  if (lastSpan) lastSpan.bottom = all.y + all.height + margin;

  const width = isStack
    ? Math.max(LAYER_WIDTH, lastSpan ? LAYER_NAME_WIDTH + all.width + PAD : 0)
    : all.width;
  const layers: Record<string, Rect> = {};
  const startOf = new Map<number, number>();
  let bottom = 0;
  let right = width;
  rows.forEach((_, row) => {
    const span = spans.find((s) => s.row === row);
    const content = span ? span.bottom - span.top + span.extra : 0;
    const layer = box.layers[row];
    if (!layer) {
      startOf.set(row, bottom);
      bottom += content;
      return;
    }
    const reason =
      layer.reason &&
      reasonFootprint({ width, height: LAYER_HEIGHT }, layer.reason, SIDES.DOWN.reason);
    const height = Math.max(LAYER_HEIGHT, content, reason ? reason.height + PAD : 0);
    if (reason) right = Math.max(right, reason.x + reason.width);
    layers[layer.id] = { x: 0, y: bottom, width, height };
    startOf.set(row, bottom + (height - content) / 2);
    // Two layers share one border line.
    bottom += height - 1;
  });

  const by = (isStack ? LAYER_NAME_WIDTH : 0) - all.x;
  const move = <T extends Point>(p: T): T => {
    const { row, top, extra } = spans.find((s) => p.y < s.bottom) ?? lastSpan;
    return shift(p, { x: by, y: startOf.get(row)! - top + extra });
  };
  const moved = Object.fromEntries(
    Object.entries(routes).map(([id, { points, label }]) => [
      id,
      { points: points.map(move), ...(label && { label: move(label) }) } as (typeof routes)[string],
    ])
  );
  for (const { id, row, slot, range, side } of spots) {
    const { y } = move(rows[row]!);
    moved[id].label = {
      x: by + (side === 'left' ? range.x + range.width : range.x),
      y: y - ARROW_ROOM - (slot + 0.5) * slotHeight,
      side,
    };
  }
  return {
    size: { width: right, height: isStack ? bottom + 1 : bottom },
    layers,
    placed: new Map([...placed].map(([id, rect]) => [id, move(rect)])),
    routes: moved,
  };
}

// Where a line crosses a height. undefined if it does not.
function crossingAt(points: Point[], y: number): number | undefined {
  const i = points.findIndex((p, n) => {
    const q = points[n + 1];
    return q && Math.min(p.y, q.y) <= y && y <= Math.max(p.y, q.y);
  });
  return points[i]?.x;
}

const sized = ({ x = 0, y = 0, width = 0, height = 0 }: Partial<Rect>): Rect => ({
  x,
  y,
  width,
  height,
});

// Positions from the top left of the graph. ELK gives them from the top left of each holder.
function placeAll(graph: ElkNode): Map<string, Rect> {
  const placed = new Map<string, Rect>();
  const walk = (parent: ElkNode, origin: Point) => {
    for (const c of parent.children ?? []) {
      const rect = shift(sized(c), origin);
      placed.set(c.id, rect);
      walk(c, rect);
    }
  };
  walk(graph, { x: 0, y: 0 });
  return placed;
}

// Route from the top left of the graph. null if ELK drew none.
function routeOf(
  edge: ElkEdge,
  placed: ReadonlyMap<string, Rect>
): Pick<EdgeRoute, 'points' | 'label'> | null {
  const section = edge.sections?.[0];
  if (!section) return null;
  const origin = (edge.container && placed.get(edge.container)) || { x: 0, y: 0 };
  const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map((p) =>
    shift(p, origin)
  );
  const label = edge.labels?.[0];
  return { points, ...(label && { label: labelSpot(shift(sized(label), origin), points) }) };
}

// ELK puts a label box beside the nearest segment. Keep the middle of the side facing the line, so
// the box stays the same distance away when text changes. If the line crosses it, keep the center.
function labelSpot(r: Rect, points: Point[]): NonNullable<EdgeRoute['label']> {
  const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  const distance = (a: Point, b: Point) => {
    const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const t = Math.max(
      0,
      Math.min(1, ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / len)
    );
    return Math.hypot(a.x + t * (b.x - a.x) - c.x, a.y + t * (b.y - a.y) - c.y);
  };
  const [a, b] = points
    .slice(1)
    .map((b, i) => [points[i], b])
    .sort(([a1, b1], [a2, b2]) => distance(a1, b1) - distance(a2, b2))[0];
  if (Math.abs(a.x - b.x) < 1 && Math.abs(c.x - a.x) >= r.width / 2) {
    return c.x > a.x
      ? { x: r.x, y: c.y, side: 'right' }
      : { x: r.x + r.width, y: c.y, side: 'left' };
  }
  if (Math.abs(a.y - b.y) < 1 && Math.abs(c.y - a.y) >= r.height / 2) {
    return c.y > a.y
      ? { x: c.x, y: r.y, side: 'bottom' }
      : { x: c.x, y: r.y + r.height, side: 'top' };
  }
  return c;
}

// End sides for edges with no route. Along the flow they face each other, in one layer they face
// on the cross axis, and backward edges use the before side on both ends.
// If one node holds the other, no side applies, so leave it.
export function facingHandles(
  source: Rect,
  target: Rect,
  direction: Direction
): { sourceHandle: NodeSide; targetHandle: NodeSide } | null {
  if (rectsIntersect(source, target)) return null;
  const a = AXIS[direction];
  const sides = SIDES[direction];
  if (target[a.flow] >= source[a.flow] + source[a.flowSize]) {
    return { sourceHandle: sides.out, targetHandle: sides.in };
  }
  if (target[a.flow] + target[a.flowSize] <= source[a.flow]) {
    return { sourceHandle: sides.before, targetHandle: sides.before };
  }
  const center = (r: Rect) => r[a.cross] + r[a.crossSize] / 2;
  return center(target) >= center(source)
    ? { sourceHandle: sides.after, targetHandle: sides.before }
    : { sourceHandle: sides.before, targetHandle: sides.after };
}

// Which side of the rectangle the point is on. null if on none.
function sideAt(r: Rect, p: Point): NodeSide | null {
  const near = (u: number, v: number) => Math.abs(u - v) < 1;
  const withinX = p.x >= r.x - 1 && p.x <= r.x + r.width + 1;
  const withinY = p.y >= r.y - 1 && p.y <= r.y + r.height + 1;
  if (withinX && near(p.y, r.y)) return 'top';
  if (withinX && near(p.y, r.y + r.height)) return 'bottom';
  if (withinY && near(p.x, r.x)) return 'left';
  if (withinY && near(p.x, r.x + r.width)) return 'right';
  return null;
}

function routeHandles(
  source: Rect,
  target: Rect,
  points: Point[]
): { sourceHandle: NodeSide; targetHandle: NodeSide } | null {
  const sourceHandle = sideAt(source, points[0]);
  const targetHandle = sideAt(target, points[points.length - 1]);
  return sourceHandle && targetHandle ? { sourceHandle, targetHandle } : null;
}

// Holders go to ELK as hierarchy nodes (children) in one pass. Edges across boundaries count in
// crossing minimization of the same graph. Reason text is an outside label that reserves room.
export async function autoLayout(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  options: LayoutOptions
): Promise<LayoutResult> {
  const { result, shorten } = await layoutReadable(nodes, edges, frames, options);
  shorten();
  return result;
}

// The other direction when it makes the drawing clearly easier to read, otherwise null.
export async function recommendDirection(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  current: Direction
): Promise<Direction | null> {
  if (nodes.length === 0) return null;
  const other = current === 'DOWN' ? 'RIGHT' : 'DOWN';
  // Drawings are not enlarged past their own size, so above 1 there is nothing to gain.
  const zoomOf = async (direction: Direction) =>
    Math.min(1, (await layoutReadable(nodes, edges, frames, { direction })).zoom);
  const [now, then] = await Promise.all([zoomOf(current), zoomOf(other)]);
  const becomesReadable = now < READABLE_ZOOM && then >= READABLE_ZOOM;
  return becomesReadable || then >= now * CLEAR_GAIN ? other : null;
}

async function layoutReadable(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  options: LayoutOptions
): Promise<Laid> {
  const first = await layoutClear(nodes, edges, frames, options);
  if (first.zoom >= READABLE_ZOOM) return first;

  // Too small to read: drop the empty space that holders keep from their old size, then wrap.
  const tight = { ...options, minSizes: options.minSizes ?? new Map() };
  const shrunk = options.minSizes ? first : await layoutClear(nodes, edges, frames, tight);
  const wrapped = await layoutWrapped(nodes, edges, frames, tight, shrunk);
  if (wrapped.zoom >= READABLE_ZOOM && !wrapped.detours) return wrapped;

  // Still too small, or lines run back past other parts: pack parts closer.
  const fit = { dense: true };
  const packed = await layoutClear(nodes, edges, frames, tight, fit);
  const dense = await layoutWrapped(nodes, edges, frames, tight, packed, fit);
  const gain = wrapped.detours && !dense.detours ? CLEAR_GAIN : 1;
  return dense.zoom * gain > wrapped.zoom && noWorse(dense, wrapped) ? dense : wrapped;
}

// Wraps the outermost flow when that is clearly easier to read, otherwise returns `straight`.
async function layoutWrapped(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  options: LayoutOptions,
  straight: Laid,
  fit: Fit = {}
): Promise<Laid> {
  if (straight.zoom >= READABLE_ZOOM) return straight;
  const wrapAt = async (wrap: Fit['wrap']) => {
    // ELK's wrapping can throw on nested graphs. The unwrapped drawing is still correct then.
    const laid = await layoutClear(nodes, edges, frames, options, { ...fit, wrap }).catch(
      () => null
    );
    if (!laid || laid.zoom < straight.zoom * CLEAR_GAIN || !noWorse(laid, straight)) return null;
    return aroundShort(laid) <= aroundShort(straight) ? laid : null;
  };
  const anywhere = await wrapAt('MULTI_EDGE');
  if (!anywhere) return straight;
  // A wrap that is still too small to read or that adds bends has to gain more.
  const costs = anywhere.zoom < READABLE_ZOOM || bendsShort(anywhere) > bendsShort(straight);
  if (costs && anywhere.zoom < straight.zoom * CLEAR_GAIN * CLEAR_GAIN) return straight;
  // Every line that passes a cut runs back to the start of the next column, so cut where one line
  // passes unless other cuts give clearly larger text.
  const single = await wrapAt('SINGLE_EDGE');
  return single && anywhere.zoom < single.zoom * CLEAR_GAIN
    ? single
    : { ...anywhere, detours: true };
}

interface Laid {
  result: LayoutResult;
  // Zoom at which the whole drawing fits the screen
  zoom: number;
  // Takes lines the short way. It runs only on the drawing that is picked, because fewer crossings in
  // one candidate would change the pick.
  shorten: () => void;
  // Wrapped where several lines pass, so all of them run back to the start of the next column
  detours?: boolean;
}

const lines = ({ result }: Laid) => Object.values(result.routes).map((r) => r.points);

// Line count and crossings as first drawn. Taking lines the short way would change the pick.
const firstDrawn = new WeakMap<LayoutResult, { count: number; crossings: number }>();
function drawn(laid: Laid) {
  const known = firstDrawn.get(laid.result);
  if (known) return known;
  const now = { count: lines(laid).length, crossings: crossingCount(lines(laid)) };
  firstDrawn.set(laid.result, now);
  return now;
}

// Lines that still run far around once every line takes the short way
function aroundShort(laid: Laid) {
  drawn(laid);
  laid.shorten();
  return lines(laid).filter(
    (points) => lengthOf(points) > 1.5 * lengthOf([points[0], points[points.length - 1]]) + 200
  ).length;
}

// Bends in all lines once every line takes the short way
function bendsShort(laid: Laid) {
  drawn(laid);
  laid.shorten();
  return lines(laid).reduce((sum, points) => sum + points.length - 2, 0);
}

// Loses no line and adds no crossing
const noWorse = (a: Laid, b: Laid) =>
  drawn(a).count >= drawn(b).count && drawn(a).crossings <= drawn(b).crossings;

// Which side a diamond uses first decides where a branch goes, so take the one with fewer crossings.
async function layoutClear(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  options: LayoutOptions,
  fit: Fit = {}
): Promise<Laid> {
  const laid = await layoutOnce(nodes, edges, frames, options, fit);
  if (!nodes.some(isDiamond) || crossingCount(lines(laid)) === 0) return laid;
  const other = await layoutOnce(nodes, edges, frames, options, fit, 'before');
  return crossingCount(lines(other)) < crossingCount(lines(laid)) ? other : laid;
}

// The area between two parts that sit side by side across the flow. null if they do not.
function gapBetween(a: Rect, b: Rect, flow: 'x' | 'y'): Rect | null {
  const [left, right] = [Math.max(a.x, b.x), Math.min(a.x + a.width, b.x + b.width)];
  const [top, bottom] = [Math.max(a.y, b.y), Math.min(a.y + a.height, b.y + b.height)];
  const isBeside = flow === 'x' ? right > left && top > bottom : bottom > top && left > right;
  return isBeside
    ? {
        x: Math.min(left, right),
        y: Math.min(top, bottom),
        width: Math.abs(right - left),
        height: Math.abs(bottom - top),
      }
    : null;
}

// Edges that lead back to the one part where a loop is entered from outside. A loop that is entered
// at several parts, or at none, has no such edge.
function loopClosers(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>
): Set<string> {
  const links = edges.filter((e) => !isSelfLoop(e));
  const out = new Map<string, string[]>();
  for (const e of links) out.set(e.source, [...(out.get(e.source) ?? []), e.target]);

  // Tarjan: parts that reach each other share a loop.
  const loopOf = new Map<string, number>();
  const seen = new Map<string, { index: number; low: number }>();
  const stack: string[] = [];
  const visit = (id: string) => {
    const at = { index: seen.size, low: seen.size };
    seen.set(id, at);
    stack.push(id);
    for (const next of out.get(id) ?? []) {
      if (!seen.has(next)) {
        visit(next);
        at.low = Math.min(at.low, seen.get(next)!.low);
      } else if (stack.includes(next)) {
        at.low = Math.min(at.low, seen.get(next)!.index);
      }
    }
    if (at.low !== at.index) return;
    for (let member = stack.pop()!; ; member = stack.pop()!) {
      loopOf.set(member, at.index);
      if (member === id) break;
    }
  };
  for (const n of nodes) if (!seen.has(n.id)) visit(n.id);

  const entries = new Map<number, Set<string>>();
  for (const e of links) {
    const loop = loopOf.get(e.target)!;
    if (loopOf.get(e.source) === loop) continue;
    entries.set(loop, (entries.get(loop) ?? new Set()).add(e.target));
  }
  return new Set(
    links
      .filter((e) => {
        const loop = loopOf.get(e.target)!;
        const into = entries.get(loop);
        return loopOf.get(e.source) === loop && into?.size === 1 && into.has(e.target);
      })
      .map((e) => e.id)
  );
}

interface SideDocument {
  // The step that reads or writes the document
  host: string;
  edge: GraphEdge;
  rect: Rect;
  // Room between the two for the line and its label
  gap: number;
}

// A document that one step reads or writes is not a step of the flow, so it goes beside that step
// and takes no layer. A document that starts or ends the path stays on it.
function sideDocuments(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  boxes: ReadonlyArray<LayoutBox>,
  parentOf: ReadonlyMap<string, string | null>
): Map<string, SideDocument> {
  const links = edges.filter((e) => e.source !== e.target);
  const plain = new Set(boxes.filter((b) => b.kind === 'node').map((b) => b.id));
  const isDocument = (n: GraphNode) => n.type === 'fc-step' && n.data.step === 'flow-data';
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const found = new Map<string, SideDocument>();
  const hosts = new Set<string>();
  for (const n of nodes) {
    const own = links.filter((e) => e.source === n.id || e.target === n.id);
    if (!isDocument(n) || n.data.reason || own.length !== 1 || !plain.has(n.id)) continue;
    const [edge] = own;
    const reads = edge.source === n.id;
    const host = byId.get(reads ? edge.target : edge.source);
    if (!host || !plain.has(host.id) || hosts.has(host.id)) continue;
    if (host.type !== 'fc-step' || host.data.step !== 'flow-process') continue;
    if (parentOf.get(host.id) !== parentOf.get(n.id)) continue;
    if (edges.some((e) => e.source === host.id && e.target === host.id)) continue;
    const onPath = links.every((e) => e === edge || (reads ? e.target : e.source) !== host.id);
    if (onPath) continue;
    const text = edgeLabelText(edge.data);
    const label = text ? edgeLabelSize(text) : null;
    found.set(n.id, {
      host: host.id,
      edge,
      rect: getNodeRect(n),
      gap: (label ? Math.max(label.width, label.height) : LINE_ROOM) + 2 * ARROW_ROOM,
    });
    hosts.add(host.id);
  }
  return found;
}

async function layoutOnce(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  options: LayoutOptions,
  fit: Fit,
  first: 'after' | 'before' = 'after',
  // Nodes whose reason text would run into something unless the layout makes room for its full width
  roomy: ReadonlySet<string> = new Set()
): Promise<Laid> {
  // The legend explains from outside the graph, so it stays where the user put it.
  nodes = nodes.filter((n) => n.type !== 'legend');
  const { direction } = options;
  edges = turnSelfLoops(edges, direction);
  const sides = SIDES[direction];
  // Activations and Fragments with no Lifeline belong to no diagram, so they keep their position.
  const diagrams = sequenceDiagrams(nodes, edges);
  const sequence = Object.assign(
    Object.fromEntries(nodes.filter(isSequenceNode).map((n) => [n.id, n.position])),
    ...diagrams.map(layoutSequence)
  );
  const diagramOf = new Map(diagrams.flatMap((d, i) => d.map((n) => [n.id, i])));
  const { boxes, parentOf, boxOf } = buildBoxes(
    nodes,
    edges,
    frames,
    sequence,
    diagramOf,
    direction
  );
  // Rows always run from top to bottom, so everything inside flows down.
  const rowsAround = (id: string): string[] => {
    const around: string[] = [];
    for (let at = parentOf.get(id); at; at = parentOf.get(at)) {
      if (at.startsWith('rows:')) around.push(at);
    }
    return around;
  };
  const directionIn = (id: string): Direction => (rowsAround(id).length > 0 ? 'DOWN' : direction);
  const isTree = nodes.some(isTreeItem);
  const beside = isTree
    ? new Map<string, SideDocument>()
    : sideDocuments(nodes, edges, boxes, parentOf);
  const besideOf = new Map([...beside].map(([id, { host }]) => [host, id]));
  const documentLines = new Map([...beside.values()].map((d) => [d.edge.id, d]));

  // Passes each edge's EDGE_META.weight as ELK priority. Sequence and pool edges also use node ids.
  // Labels are passed as center labels so they get room between layers. An answer sits right where it
  // leaves the decision, which takes no layer of its own.
  // ELK turns the lighter line of a cycle around, so a line out of a data source weighs double.
  const dataSources = new Set(nodes.filter(isDataSource).map((n) => n.id));
  // A line back to the part where its loop is entered weighs nothing, so ELK turns that one around and
  // not the line that goes forward.
  const closesLoop = loopClosers(nodes, edges);
  const decisions = new Set(nodes.filter(isDiamond).map((n) => n.id));
  const takesLayer = (e: GraphEdge) =>
    !!edgeLabelText(e.data) &&
    !decisions.has(e.source) &&
    !isSelfLoop(e) &&
    !EDGE_META[e.data.kind].sequence;
  const labeled = edges.every((e) => takesLayer(e) || isSelfLoop(e)) ? 'all' : 'some';
  fit = { ...fit, labeled: !isTree && edges.some(takesLayer) ? labeled : undefined };
  const toElkEdge = (edge: GraphEdge, source: string, target: string): ElkEdge => {
    const text = edgeLabelText(edge.data);
    return {
      id: edge.id,
      sources: [source],
      targets: [target],
      labels: text
        ? [
            {
              id: `${edge.id}:label`,
              text,
              ...edgeLabelSize(text),
              layoutOptions: {
                'elk.edgeLabels.placement': decisions.has(edge.source) ? 'TAIL' : 'CENTER',
              },
            },
          ]
        : undefined,
      layoutOptions: {
        'elk.layered.priority.direction': String(
          closesLoop.has(edge.id)
            ? 0
            : EDGE_META[edge.data.kind].weight * (dataSources.has(edge.source) ? 2 : 1)
        ),
      },
    };
  };

  const layered = {
    ...layeredOptions(direction, { ...fit, wrap: isTree ? undefined : fit.wrap }),
    ...(isTree && TREE_OPTIONS),
  };
  const inRows = (n: GraphNode) => rowsAround(boxOf.get(n.id) ?? n.id).length > 0;
  const exits = new Map([
    ...diamondExits(
      nodes.filter((n) => !inRows(n)),
      edges,
      direction,
      first
    ),
    ...diamondExits(nodes.filter(inRows), edges, 'DOWN', first),
  ]);
  // Lines meet a diamond at its corners. Lines to the children of one item share a trunk.
  const portsOf = new Map(
    nodes.filter((n) => isDiamond(n) || isTreeItem(n)).map((n) => [n.id, new Set<NodeSide>()])
  );
  const portAt = (id: string, side: NodeSide | undefined) => {
    const ports = portsOf.get(id);
    if (!ports || !side) return id;
    ports.add(side);
    return `${id}:${side}`;
  };
  // An edge belongs to the innermost block of rows that holds both ends, or to the whole drawing
  // ('root'). An end deeper than that is drawn from the block around it.
  const levels = (id: string): Map<string, string> => {
    const found = new Map<string, string>();
    let end = boxOf.get(id) ?? id;
    for (const rows of rowsAround(end)) {
      found.set(rows, end);
      end = rows;
    }
    return found.set('root', end);
  };
  const elkEdges = new Map<string, ElkEdge[]>();
  for (const edge of edges) {
    const targets = levels(edge.target);
    const [level, source] = [...levels(edge.source)].find(([id]) => targets.has(id))!;
    const target = targets.get(level)!;
    if (source === target || documentLines.has(edge.id)) continue;
    const { out, in: into } = SIDES[level === 'root' ? direction : 'DOWN'];
    const elkEdge = toElkEdge(
      edge,
      portAt(source, exits.get(edge.id) ?? out),
      portAt(target, into)
    );
    elkEdges.set(level, [...(elkEdges.get(level) ?? []), elkEdge]);
  }

  // Dynamic import keeps elkjs out of the client bundle and the test cold start.
  const ELK = (await import('elkjs/lib/elk.bundled.js')).default;
  const elk = new ELK() as Elk;

  const memberEdges = edges.map((e) => toElkEdge(e, e.source, e.target));
  const pools = new Map<string, Awaited<ReturnType<typeof layoutPool>>>();
  for (const box of boxes) {
    if (box.kind !== 'pool') continue;
    const laid = await layoutPool(elk, box, memberEdges, direction, fit);
    box.rect = { ...box.rect, ...laid.size };
    pools.set(box.id, laid);
  }

  // Lines can pass right beside a node, so its self-loops need their own room.
  const loopLabels = (id: string): ElkLabel[] =>
    edges
      .filter((e) => e.source === id && isSelfLoop(e))
      .map((e) => ({
        id: `${e.id}:loop`,
        text: 'loop',
        ...loopSize(e),
        layoutOptions: { 'elk.nodeLabels.placement': LOOP_PLACEMENT[loopSide(e)] },
      }));

  // A document beside a step takes room on the side where no reason text goes.
  const documentLabels = (id: string): ElkLabel[] => {
    const document = beside.get(besideOf.get(id) ?? '');
    if (!document) return [];
    const { width, height } = document.rect;
    const across = sides.before === 'left';
    return [
      {
        id: `${id}:document`,
        text: 'document',
        width: width + (across ? document.gap : 0),
        height: height + (across ? 0 : document.gap),
        layoutOptions: { 'elk.nodeLabels.placement': LOOP_PLACEMENT[sides.before] },
      },
    ];
  };

  // Siblings of a tree and parts in rows keep the order they have across the flow.
  const childrenOf = (parent: string | null) => {
    const children = boxes.filter((b) => parentOf.get(b.id) === parent && !beside.has(b.id));
    const rows = parent?.startsWith('rows:');
    if (!rows && !isTree) return children;
    const { cross, flow } = AXIS[rows ? 'DOWN' : direction];
    return children.sort((p, q) => p.rect[cross] - q.rect[cross] || p.rect[flow] - q.rect[flow]);
  };
  const toElk = (box: LayoutBox): ElkNode => {
    switch (box.kind) {
      case 'frame':
      case 'container': {
        const children = childrenOf(box.id).map(toElk);
        const flow = directionIn(box.id);
        const min =
          options.minSizes && children.length > 0
            ? (options.minSizes.get(box.id) ?? HOLDER_MIN)
            : box.rect;
        return {
          id: box.id,
          children,
          labels: [...(reasonLabels(box, SIDES[flow].reason) ?? []), ...loopLabels(box.id)],
          // Holders only grow to fit, never below the size the user set.
          layoutOptions: {
            // The whole drawing and the holders at its top level wrap. Folding a holder inside another
            // one too makes the flow hard to follow.
            ...(parentOf.get(box.id) === null
              ? layered
              : {
                  ...layeredOptions(flow, { ...fit, wrap: undefined }),
                  ...(isTree && TREE_OPTIONS),
                }),
            'elk.padding':
              box.kind === 'frame'
                ? FRAME_PADDING[fit.dense ? 'dense' : 'normal']
                : CONTAINER_PADDING,
            'elk.nodeSize.constraints': 'MINIMUM_SIZE',
            // With INCLUDE_CHILDREN, ELK reads this pair the other way round in a DOWN layout.
            'elk.nodeSize.minimum':
              flow === 'DOWN' ? `(${min.height}, ${min.width})` : `(${min.width}, ${min.height})`,
          },
        };
      }
      case 'node':
        return {
          id: box.id,
          width: box.rect.width,
          height: box.rect.height,
          labels: [
            ...(reasonLabels(box, SIDES[directionIn(box.id)].reason, !roomy.has(box.id)) ?? []),
            ...loopLabels(box.id),
            ...documentLabels(box.id),
          ],
          ...(portsOf.has(box.id) && {
            ports: [...portsOf.get(box.id)!].map((side) => ({
              id: `${box.id}:${side}`,
              ...middleOf(side, box.rect),
              layoutOptions: { 'elk.port.side': PORT_SIDE[side] },
            })),
            layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
          }),
        };
      case 'sequence':
      case 'pool':
      case 'rows':
        return { id: box.id, width: box.rect.width, height: box.rect.height };
    }
  };

  const rowsLaid = new Map<string, LaidRows>();
  const rowsBoxes = boxes.filter((b) => b.kind === 'rows');
  for (const box of rowsBoxes.sort((p, q) => rowsAround(q.id).length - rowsAround(p.id).length)) {
    const children = childrenOf(box.id).map(toElk);
    const rowAt = (id: string) => {
      let at = boxOf.get(id) ?? id;
      while (parentOf.get(at) !== box.id) at = parentOf.get(at)!;
      return box.rowOf.get(at)!;
    };
    const own = elkEdges.get(box.id) ?? [];
    const ids = new Set(own.map((e) => e.id));
    const lowerRow = new Map(
      edges.flatMap((e) => {
        if (!ids.has(e.id)) return [];
        const [source, target] = [rowAt(e.source), rowAt(e.target)];
        return source === target ? [] : [[e.id, Math.max(source, target)] as const];
      })
    );
    const laid = await layoutRows(elk, box, children, own, lowerRow, fit);
    box.rect = { ...box.rect, ...laid.size };
    rowsLaid.set(box.id, laid);
  }

  const roots = childrenOf(null);
  const laid = (await elk.layout({
    id: 'root',
    layoutOptions: { ...layered, 'elk.hierarchyHandling': 'INCLUDE_CHILDREN' },
    children: roots.map(toElk),
    edges: elkEdges.get('root') ?? [],
  })) as ElkNode;

  const placed = placeAll(laid);
  for (const [id, { host, rect, gap }] of beside) {
    const at = placed.get(host)!;
    placed.set(
      id,
      sides.before === 'left'
        ? { ...rect, x: at.x - gap - rect.width, y: at.y + (at.height - rect.height) / 2 }
        : { ...rect, x: at.x + (at.width - rect.width) / 2, y: at.y - gap - rect.height }
    );
  }
  const routed = new Map<string, Pick<EdgeRoute, 'points' | 'label'>>();
  for (const e of laid.edges ?? []) {
    const route = routeOf(e, placed);
    if (route) routed.set(e.id, route);
  }
  // Outer blocks come last in the list, and an inner one needs its place in them.
  for (const box of [...rowsBoxes].reverse()) {
    const { x, y } = placed.get(box.id)!;
    const rows = rowsLaid.get(box.id)!;
    for (const [id, rect] of rows.placed) placed.set(id, shift(rect, { x, y }));
    for (const [id, rect] of Object.entries(rows.layers)) placed.set(id, shift(rect, { x, y }));
    for (const [id, { points, label }] of Object.entries(rows.routes)) {
      routed.set(id, {
        points: points.map((p) => shift(p, { x, y })),
        ...(label && { label: shift(label, { x, y }) }),
      });
    }
  }

  // Place at the old position, not the ELK origin, so nothing jumps off screen.
  const before = boundsOf(roots.map((b) => b.rect));
  const after = boundsOf(roots.map((b) => placed.get(b.id)!));
  const offset = { x: before.x - after.x, y: before.y - after.y };
  const result: LayoutResult = {
    positions: {},
    nodeData: {},
    frames: {},
    handles: {},
    routes: {},
  };
  const reasonAt = (part: Part, side: ReasonSide) => {
    if (part.reason) result.nodeData[part.id] = { reasonSide: side, reasonDrop: REASON_DROP };
  };
  for (const box of boxes) {
    const p = placed.get(box.id)!;
    const at = shift(p, offset);
    switch (box.kind) {
      case 'node':
        result.positions[box.id] = at;
        reasonAt(box, SIDES[directionIn(box.id)].reason);
        break;
      case 'rows':
        for (const layer of box.layers) {
          const r = shift(placed.get(layer.id)!, offset);
          result.positions[layer.id] = { x: r.x, y: r.y };
          reasonAt(layer, SIDES.DOWN.reason);
          result.nodeData[layer.id] = {
            ...result.nodeData[layer.id],
            width: r.width,
            height: r.height,
          };
        }
        break;
      case 'sequence':
        for (const id of box.memberIds) {
          result.positions[id] = {
            x: sequence[id].x + at.x - box.rect.x,
            y: sequence[id].y + at.y - box.rect.y,
          };
        }
        break;
      case 'container':
        result.positions[box.id] = at;
        reasonAt(box, SIDES[directionIn(box.id)].reason);
        result.nodeData[box.id] = { ...result.nodeData[box.id], width: p.width, height: p.height };
        break;
      case 'frame':
        result.frames[box.id] = { ...at, width: p.width, height: p.height };
        break;
      case 'pool': {
        const pool = pools.get(box.id)!;
        for (const lane of box.lanes) {
          const r = shift(pool.lanes[lane.id], at);
          result.positions[lane.id] = { x: r.x, y: r.y };
          reasonAt(lane, sides.laneReason);
          result.nodeData[lane.id] = {
            ...result.nodeData[lane.id],
            width: r.width,
            height: r.height,
          };
        }
        for (const m of box.members) {
          const r = shift({ ...m.rect, ...pool.positions[m.id] }, at);
          result.positions[m.id] = { x: r.x, y: r.y };
          reasonAt(m, sides.reason);
        }
        for (const [id, route] of Object.entries(pool.routes)) {
          const edge = edges.find((e) => e.id === id)!;
          result.routes[id] = {
            points: route.points.map((p) => shift(p, at)),
            ...(route.label && { label: shift(route.label, at) }),
            source: result.positions[edge.source],
            target: result.positions[edge.target],
          };
        }
        break;
      }
    }
  }
  for (const n of nodes) {
    if (n.type !== 'act-bar') continue;
    result.nodeData[n.id] = { ...result.nodeData[n.id], orientation: orientationFor(direction) };
  }

  const movedNodes = nodes.map(
    (n) =>
      ({
        ...n,
        position: result.positions[n.id] ?? n.position,
        data: { ...n.data, ...result.nodeData[n.id] },
      }) as GraphNode
  );
  const rectOf = new Map(movedNodes.map((n) => [n.id, getNodeRect(n)]));
  // With an ELK route, handles are where it meets the nodes. ELK routes backward edges too.
  // Edges with no route pick sides from the laid out positions.
  for (const e of edges) {
    if (isSelfLoop(e))
      result.handles[e.id] = { sourceHandle: loopSide(e), targetHandle: loopSide(e) };
    if (e.source === e.target || EDGE_META[e.data.kind].sequence) continue;
    const s = rectOf.get(e.source)!;
    const t = rectOf.get(e.target)!;
    const handles = facingHandles(s, t, direction);
    if (handles) result.handles[e.id] = handles;
    const pooled = result.routes[e.id];
    if (pooled) {
      const ends = routeHandles(s, t, pooled.points);
      if (ends) result.handles[e.id] = ends;
      continue;
    }

    const document = documentLines.get(e.id);
    if (document) {
      const [from, to] =
        e.source === document.host ? [sides.before, sides.after] : [sides.after, sides.before];
      result.handles[e.id] = { sourceHandle: from, targetHandle: to };
      result.routes[e.id] = {
        points: [middleOf(from, s), middleOf(to, t)].map((p, i) => shift(p, i === 0 ? s : t)),
        source: result.positions[e.source],
        target: result.positions[e.target],
      };
      continue;
    }
    const route = routed.get(e.id);
    if (!route) continue;
    const points = route.points.map((p) => shift(p, offset));
    // No match when ELK drew the line from the block around an end.
    const ends = routeHandles(s, t, points);
    if (ends) {
      result.handles[e.id] = ends;
      result.routes[e.id] = {
        points,
        ...(route.label && { label: shift(route.label, offset) }),
        source: result.positions[e.source],
        target: result.positions[e.target],
      };
    }
  }

  const holderNodes = movedNodes.filter(isContainerNode);
  const diamonds = new Set(nodes.filter(isDiamond).map((n) => n.id));
  const holderRects = holderNodes.map(getNodeRect);
  const frameRects = frames.map((f) => result.frames[f.id] ?? getFrameRect(f));
  // In rows a line goes up as a matter of course, not because it goes back.
  const turns = edges
    .filter((e) => levels(e.source).size === 1 || levels(e.target).size === 1)
    .map((e) => ({
      id: e.id,
      source: rectOf.get(e.source)!,
      target: rectOf.get(e.target)!,
      corners: { source: diamonds.has(e.source), target: diamonds.has(e.target) },
    }));
  const texts = new Map(edges.map((e) => [e.id, edgeLabelText(e.data) ?? '']));
  const holders = [...frameRects, ...holderRects];
  const blockedBy = (reasonRoom: number) => [
    ...movedNodes.filter((n) => !isContainerNode(n)).map(getNodeRect),
    ...movedNodes.flatMap((n) => {
      const reason = reasonRect(n);
      return reason ? [inflate(reason, reasonRoom)] : [];
    }),
    ...edges.filter(isSelfLoop).map((e) => loopRect(e, rectOf.get(e.source)!)),
    ...frameRects.map((r, i) => ({
      ...r,
      y: r.y - FRAME_TITLE,
      width: Math.min(r.width, frameNameWidth(frames[i].label)),
      height: FRAME_TITLE,
    })),
    ...holderNodes.map((n) => ({
      ...getNodeRect(n),
      ...(isLayer(n) ? { width: LAYER_NAME_WIDTH } : { width: nameWidth(n), height: HEAD }),
    })),
  ];
  const turnLines = (shorten: boolean) =>
    arcBackEdges(turns, result.routes, result.handles, texts, {
      flow: AXIS[direction].flow,
      before: sides.before,
      after: sides.after,
      blocked: blockedBy(shorten ? REASON_ROOM - CLEAR : 0),
      holders,
      shorten,
      wrapped: !!fit.wrap,
    });
  turnLines(false);

  const spots = (points: Point[]) => points.map((p) => ({ ...p, width: 0, height: 0 }));
  const drawnBoxes = (except?: string) =>
    edges.flatMap((e) => {
      const route = result.routes[e.id];
      if (!route || e.id === except) return [];
      const label = labelRect(route, edgeLabelText(e.data) ?? '');
      const parts = route.points.slice(1).map((p, i) => boundsOf(spots([route.points[i], p])));
      return label ? [...parts, label] : parts;
    });
  // Whether reason text of a node would run into something
  const isCrowded = (n: GraphNode, reason: Rect, drawn: ReadonlyArray<Rect>) => {
    const node = getNodeRect(n);
    const room = inflate(reason, REASON_ROOM);
    const others = movedNodes.filter((o) => o.id !== n.id);
    return (
      [
        ...others.filter((o) => !isContainerNode(o)).map(getNodeRect),
        ...others.flatMap((o) => reasonRect(o) ?? []),
        ...drawn,
      ].some((r) => rectsIntersect(room, r)) ||
      [...frameRects, ...holderRects].some((h) =>
        rectContains(h, node) ? !rectContains(h, room) : rectsIntersect(room, h)
      )
    );
  };
  const drawn = drawnBoxes();

  const nodeBoxes = new Set(boxes.filter((b) => b.kind === 'node').map((b) => b.id));
  const crowded = movedNodes.filter((n) => {
    const below = nodeBoxes.has(n.id) && n.data.reasonSide === 'bottom';
    const reason = below && !roomy.has(n.id) ? reasonRect(n) : null;
    return !!reason && isCrowded(n, reason, drawn);
  });
  if (crowded.length > 0) {
    const ids = [...roomy, ...crowded.map((n) => n.id)];
    return layoutOnce(nodes, edges, frames, options, fit, first, new Set(ids));
  }

  const placeNames = () => {
    const taken = [
      ...movedNodes.filter((n) => !isContainerNode(n)).map(getNodeRect),
      ...movedNodes.flatMap((n) => reasonRect(n) ?? []),
      ...drawnBoxes(),
    ];
    for (const f of frames) {
      const rect = result.frames[f.id];
      if (rect) rect.titleX = frameNameX(rect, f.label, taken);
    }
  };
  placeNames();

  const size = boundsOf([
    ...movedNodes.map(getNodeRect),
    ...movedNodes.flatMap((n) => reasonRect(n) ?? []),
    ...frameRects,
  ]);
  const zoom = Math.min(SCREEN.width / size.width, SCREEN.height / size.height);
  const drawingNow = () => ({
    routes: result.routes,
    handles: result.handles,
    texts,
    blocked: blockedBy(REASON_ROOM - CLEAR),
    holders,
  });
  // Reason text between two parts that sit side by side across the flow sends the line around it. It
  // moves to the other side of its part where that lets the line run straight.
  const clearReasons = () => {
    const { flow } = AXIS[direction];
    for (const turn of turns) {
      const { id, source, target } = turn;
      const between = gapBetween(source, target, flow);
      if (!between || !result.routes[id] || result.routes[id].points.length <= 3) continue;
      const e = edges.find((edge) => edge.id === id)!;
      for (const [i, n] of movedNodes.entries()) {
        const reason = n.id === e.source || n.id === e.target ? reasonRect(n) : null;
        if (!reason || !rectsIntersect(reason, between)) continue;
        const reasonSide: ReasonSide = n.data.reasonSide === 'right' ? 'bottom' : 'right';
        const moved = { ...n, data: { ...n.data, reasonSide } } as GraphNode;
        const beside = reasonRect(moved)!;
        if (isCrowded(n, beside, drawnBoxes(id))) continue;
        movedNodes[i] = moved;
        if (drawStraight(turn, drawingNow())) result.nodeData[n.id].reasonSide = reasonSide;
        else movedNodes[i] = n;
      }
    }
  };
  let isShort = false;
  const shorten = () => {
    if (isShort) return;
    isShort = true;
    turnLines(true);
    const before = { ...result.routes };
    rerouteLines(turns, drawingNow());
    clearReasons();
    const changed = turns.filter(({ id }) => result.routes[id] !== before[id]);
    const longest = new Map(changed.map(({ id }) => [id, lengthOf(result.routes[id].points)]));
    settleLines(changed, longest, drawingNow());
    // A step in another line may be free to go now.
    for (const turn of turns) {
      const was = result.routes[turn.id];
      if (!was || changed.includes(turn) || smallSteps(was.points) === 0) continue;
      const now = drawingNow();
      settleLines([turn], new Map([[turn.id, lengthOf(was.points)]]), now);
      const { points } = result.routes[turn.id];
      if (comesClose(points, was.points, now.blocked)) result.routes[turn.id] = was;
    }
    placeNames();
  };
  return { result, zoom, shorten };
}
