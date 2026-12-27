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
import { arcBackEdges, crossingCount } from './backEdges';
import { isDataSource } from './dataFlow';
import { edgeLabelSize, SELF_LOOP } from './edgePath';
import { EDGE_META, edgeLabelText } from './edges';
import { isDiamond } from './flowchart';
import {
  boundsOf,
  getFrameRect,
  getNodeRect,
  isContainerNode,
  rectContains,
  rectsIntersect,
  type Rect,
} from './geometry';
import { isSequenceNode, layoutSequence, sequenceDiagrams } from './sequence';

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

const isSelfLoop = (e: GraphEdge) => e.source === e.target && !EDGE_META[e.data.kind].sequence;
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
  frames: Record<string, Rect>;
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
  }
}

interface Part {
  id: string;
  rect: Rect;
  reason?: string;
}

// A box given to ELK. Sequence parts are laid out first, then moved as one block per parent and
// diagram. Swimlanes under one parent form one pool block with its own layout (layoutPool).
type LayoutBox =
  | ({ kind: 'node' } & Part)
  | { kind: 'sequence'; id: string; rect: Rect; memberIds: string[] }
  | ({ kind: 'frame' | 'container' } & Part)
  | { kind: 'pool'; id: string; rect: Rect; lanes: Part[]; members: (Part & { lane: string })[] };

// Inner padding of a holder (ELK padding). contains nodes leave extra room on top for the header.
const PAD = 24;
const HEAD = 56;
const CONTAINER_PADDING = `[top=${HEAD},left=${PAD},bottom=${PAD},right=${PAD}]`;
// Height of the frame name above its border
const FRAME_TITLE = 28;
const NODE_SPACING = 60;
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
  layout(graph: ElkNode & { edges?: ElkEdge[] }): Promise<unknown>;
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

function reasonLabels(part: Part, side: ReasonSide): ElkLabel[] | undefined {
  if (!part.reason) return undefined;
  const f = reasonFootprint(part.rect, part.reason, side);
  return [
    {
      // With empty text, ELK treats the label as absent and reserves no space.
      id: `${part.id}:reason`,
      text: part.reason,
      // ELK aligns a bottom label to the node's left edge, so add the leader offset to the width.
      width: side === 'bottom' ? f.x + f.width : f.width,
      height: f.height,
      layoutOptions: { 'elk.nodeLabels.placement': LABEL_PLACEMENT[side] },
    },
  ];
}

// Canvas area of a common laptop screen
const SCREEN = { width: 1200, height: 700 };
// Below this zoom, node text is too small to read once the drawing fits the screen.
const READABLE_ZOOM = 0.5;
// Enlargement that is worth wrapping lines or changing direction for
const CLEAR_GAIN = 1.2;

// How to make a drawing smaller when it is too small to read
interface Fit {
  wrap?: boolean;
  // Closer layers and thinner frame padding
  dense?: boolean;
}

// Every label takes a layer gap on both sides, and nested frames add up their padding.
const LAYER_SPACING = { normal: 100, dense: 40 };
// The name of an inner frame sits above its border, and a line down the first part passes to the
// right of it, so the top and left keep more room.
const FRAME_PADDING = {
  normal: '[top=40,left=40,bottom=40,right=40]',
  dense: `[top=${FRAME_TITLE + 4},left=40,bottom=24,right=24]`,
};

function layeredOptions(direction: Direction, { wrap, dense }: Fit): Record<string, string> {
  return {
    'elk.algorithm': 'layered',
    'elk.direction': direction,
    'elk.layered.spacing.nodeNodeBetweenLayers': String(LAYER_SPACING[dense ? 'dense' : 'normal']),
    'elk.spacing.nodeNode': String(NODE_SPACING),
    'elk.spacing.labelNode': '0',
    // Room for an arrowhead between a part and a line that passes above or below it.
    'elk.spacing.edgeNode': '24',
    'elk.layered.crossingMinimization.semiInteractive': 'true',
    // Backward edges also leave the out side, loop back to the in side, and avoid forward ones.
    'elk.layered.feedbackEdges': 'true',
    ...(wrap && {
      'elk.layered.wrapping.strategy': 'MULTI_EDGE',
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
  return (await layoutReadable(nodes, edges, frames, options)).result;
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
  if (wrapped.zoom >= READABLE_ZOOM) return wrapped;

  // Still too small: pack parts closer.
  const fit = { dense: true };
  const packed = await layoutClear(nodes, edges, frames, tight, fit);
  const dense = await layoutWrapped(nodes, edges, frames, tight, packed, fit);
  return dense.zoom > wrapped.zoom && noWorse(dense, wrapped) ? dense : wrapped;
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
  // ELK's wrapping can throw on nested graphs. The unwrapped drawing is still correct then.
  const wrapped = await layoutClear(nodes, edges, frames, options, { ...fit, wrap: true }).catch(
    () => null
  );
  const better =
    wrapped && wrapped.zoom >= straight.zoom * CLEAR_GAIN && noWorse(wrapped, straight);
  return better ? wrapped : straight;
}

interface Laid {
  result: LayoutResult;
  // Zoom at which the whole drawing fits the screen
  zoom: number;
}

const lines = ({ result }: Laid) => Object.values(result.routes).map((r) => r.points);

// Loses no line and adds no crossing
const noWorse = (a: Laid, b: Laid) =>
  lines(a).length >= lines(b).length && crossingCount(lines(a)) <= crossingCount(lines(b));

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

async function layoutOnce(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  options: LayoutOptions,
  fit: Fit,
  first: 'after' | 'before' = 'after'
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
  const { boxes, parentOf, boxOf } = buildBoxes(nodes, frames, sequence, diagramOf, direction);
  const layered = layeredOptions(direction, fit);
  const inner = layeredOptions(direction, { ...fit, wrap: false });

  // Passes each edge's EDGE_META.weight as ELK priority. Sequence and pool edges also use node ids.
  // Labels are passed as center labels so they get room between layers.
  // ELK turns the lighter line of a cycle around, so a line out of a data source weighs double.
  const dataSources = new Set(nodes.filter(isDataSource).map((n) => n.id));
  const toElkEdge = (edge: GraphEdge, source: string, target: string): ElkEdge => {
    const text = edgeLabelText(edge.data);
    return {
      id: edge.id,
      sources: [source],
      targets: [target],
      labels: text ? [{ id: `${edge.id}:label`, text, ...edgeLabelSize(text) }] : undefined,
      layoutOptions: {
        'elk.layered.priority.direction': String(
          EDGE_META[edge.data.kind].weight * (dataSources.has(edge.source) ? 2 : 1)
        ),
        'elk.edgeLabels.placement': 'CENTER',
      },
    };
  };
  const exits = diamondExits(nodes, edges, direction, first);
  const portsOf = new Map(nodes.filter(isDiamond).map((n) => [n.id, new Set<NodeSide>()]));
  const portAt = (id: string, side: NodeSide | undefined) => {
    const ports = portsOf.get(id);
    if (!ports || !side) return id;
    ports.add(side);
    return `${id}:${side}`;
  };
  const elkEdges = edges.flatMap((edge) => {
    const source = boxOf.get(edge.source);
    const target = boxOf.get(edge.target);
    if (!source || !target || source === target) return [];
    return [toElkEdge(edge, portAt(source, exits.get(edge.id)), portAt(target, sides.in))];
  });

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

  const childrenOf = (parent: string | null) => boxes.filter((b) => parentOf.get(b.id) === parent);
  const toElk = (box: LayoutBox): ElkNode => {
    switch (box.kind) {
      case 'frame':
      case 'container': {
        const children = childrenOf(box.id).map(toElk);
        const min =
          options.minSizes && children.length > 0
            ? (options.minSizes.get(box.id) ?? HOLDER_MIN)
            : box.rect;
        return {
          id: box.id,
          children,
          labels: [...(reasonLabels(box, sides.reason) ?? []), ...loopLabels(box.id)],
          // Holders only grow to fit, never below the size the user set.
          layoutOptions: {
            // Only the outermost flow wraps. Folding the inside of a part too makes it hard to follow.
            ...(parentOf.get(box.id) === null ? layered : inner),
            'elk.padding':
              box.kind === 'frame'
                ? FRAME_PADDING[fit.dense ? 'dense' : 'normal']
                : CONTAINER_PADDING,
            'elk.nodeSize.constraints': 'MINIMUM_SIZE',
            // With INCLUDE_CHILDREN, ELK reads this pair the other way round in a DOWN layout.
            'elk.nodeSize.minimum':
              direction === 'DOWN'
                ? `(${min.height}, ${min.width})`
                : `(${min.width}, ${min.height})`,
          },
        };
      }
      case 'node':
        return {
          id: box.id,
          width: box.rect.width,
          height: box.rect.height,
          labels: [...(reasonLabels(box, sides.reason) ?? []), ...loopLabels(box.id)],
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
        return { id: box.id, width: box.rect.width, height: box.rect.height };
    }
  };

  const roots = childrenOf(null);
  const laid = (await elk.layout({
    id: 'root',
    layoutOptions: { ...layered, 'elk.hierarchyHandling': 'INCLUDE_CHILDREN' },
    children: roots.map(toElk),
    edges: elkEdges,
  })) as ElkNode & { edges: ElkEdge[] };

  const placed = new Map<string, Rect>();
  const walk = (parent: ElkNode, ox: number, oy: number) => {
    for (const c of parent.children ?? []) {
      const x = ox + (c.x ?? 0);
      const y = oy + (c.y ?? 0);
      placed.set(c.id, { x, y, width: c.width ?? 0, height: c.height ?? 0 });
      walk(c, x, y);
    }
  };
  walk(laid, 0, 0);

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
        reasonAt(box, sides.reason);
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
        reasonAt(box, sides.reason);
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
  const routed = new Map(laid.edges.map((e) => [e.id, e]));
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

    const elkEdge = routed.get(e.id);
    const section = elkEdge?.sections?.[0];
    if (!section || boxOf.get(e.source) !== e.source || boxOf.get(e.target) !== e.target) continue;
    const origin = shift(
      (elkEdge.container && placed.get(elkEdge.container)) || { x: 0, y: 0 },
      offset
    );
    const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map((p) =>
      shift(p, origin)
    );
    const ends = routeHandles(s, t, points);
    if (ends) {
      result.handles[e.id] = ends;
      const label = elkEdge.labels?.[0];
      result.routes[e.id] = {
        points,
        ...(label && {
          label: labelSpot(
            shift(
              { x: label.x ?? 0, y: label.y ?? 0, width: label.width, height: label.height },
              origin
            ),
            points
          ),
        }),
        source: result.positions[e.source],
        target: result.positions[e.target],
      };
    }
  }

  const holderNodes = movedNodes.filter(isContainerNode);
  const diamonds = new Set(nodes.filter(isDiamond).map((n) => n.id));
  const holderRects = holderNodes.map(getNodeRect);
  const frameRects = frames.map((f) => result.frames[f.id] ?? getFrameRect(f));
  arcBackEdges(
    edges.map((e) => ({
      id: e.id,
      source: rectOf.get(e.source)!,
      target: rectOf.get(e.target)!,
      corners: { source: diamonds.has(e.source), target: diamonds.has(e.target) },
    })),
    result.routes,
    result.handles,
    new Map(edges.flatMap((e) => [[e.id, edgeLabelText(e.data) ?? ''] as const])),
    {
      flow: AXIS[direction].flow,
      before: sides.before,
      after: sides.after,
      blocked: [
        ...movedNodes.filter((n) => !isContainerNode(n)).map(getNodeRect),
        ...movedNodes.flatMap((n) => reasonRect(n) ?? []),
        ...edges.filter(isSelfLoop).map((e) => loopRect(e, rectOf.get(e.source)!)),
        ...frameRects.map((r) => ({ ...r, y: r.y - FRAME_TITLE, height: FRAME_TITLE })),
        ...holderRects.map((r) => ({ ...r, height: HEAD })),
      ],
      holders: [...frameRects, ...holderRects],
    }
  );

  const size = boundsOf([
    ...movedNodes.map(getNodeRect),
    ...movedNodes.flatMap((n) => reasonRect(n) ?? []),
    ...frameRects,
  ]);
  return { result, zoom: Math.min(SCREEN.width / size.width, SCREEN.height / size.height) };
}
