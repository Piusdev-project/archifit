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
import { edgeLabelSize } from './edgePath';
import { EDGE_META, edgeLabelText } from './edges';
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

// ELK layered 알고리즘 호출 옵션.
export interface LayoutOptions {
  direction: 'DOWN' | 'RIGHT';
  // 감싸는 부품이 줄지 않을 크기. 없으면 지금 크기이고, 있으면 여기 없는 부품은 내용에 맞춰 줄어든다.
  minSizes?: ReadonlyMap<string, { width: number; height: number }>;
}

// 기본 노드 크기 — class-box(UML) 만 살짝 더 길게.
// geometry.ts 등 다른 모듈에서도 동일 크기를 써야 하므로 export 한다.
export const DEFAULT_NODE_WIDTH = 200;
export const DEFAULT_NODE_HEIGHT = 80;
export const CLASS_BOX_NODE_HEIGHT = 100;
// 이유 글(NodeReason)이 노드 왼쪽 끝에서 떨어진 거리와 폭.
export const REASON_LEFT = 20;
export const REASON_WIDTH = 240;
// 지시선 기본 길이와, 오른쪽에 붙을 때 지시선이 가리키는 제목 첫 줄 가운데 높이.
export const REASON_DROP = 28;
export const REASON_TITLE_MID = 10;
// NodeReason 의 글자 크기와 줄 높이. 제목 15px·leading-snug, 본문 14px·leading-normal.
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

// 줄 수를 넉넉히 센다. 한글은 1em, 나머지 글자는 0.6em, 띄어쓰기는 0.3em 으로 잡고 낱말 단위로 넘긴다.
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

// 노드 왼쪽 위를 원점으로 한 이유 글 자리(지시선 포함). NodeReason 이 그리는 자리와 같다.
export function reasonFootprint(
  size: { width: number; height: number },
  text: string,
  side: ReasonSide = 'bottom',
  drop: number = REASON_DROP
): Rect {
  const height = reasonTextHeight(text);
  // 지시선 끝의 점(지름 8px)까지 넣는다.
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

// 흐름 축과 그 옆(교차) 축.
const AXIS = {
  DOWN: { flow: 'y', cross: 'x', flowSize: 'height', crossSize: 'width' },
  RIGHT: { flow: 'x', cross: 'y', flowSize: 'width', crossSize: 'height' },
} as const;

// 방향마다 고르는 면. out/in 은 흐름을 따라 마주 보는 면, after/before 는 교차 축의 뒤·앞 면이다.
// 이유 글은 흐름을 비켜 after 쪽에 붙고, 정렬 경로 없이 거꾸로 가는 연결선은 before 쪽으로 돌린다.
// Swimlane 은 교차 축으로 나란히 붙으므로 이유 글을 흐름 끝에 단다.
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

// ELK 바깥 라벨 자리. 라벨 크기만큼 노드 둘레 여백이 잡혀 이유 글이 다른 부품과 겹치지 않는다.
const LABEL_PLACEMENT: Record<ReasonSide, string> = {
  bottom: 'OUTSIDE V_BOTTOM H_LEFT',
  right: 'OUTSIDE V_TOP H_RIGHT H_PRIORITY',
};

// 정렬이 바꾸는 노드 데이터: 감싸는 부품의 크기, 이유 글 자리, Fork/Join 막대 방향.
export interface NodePatch {
  width?: number;
  height?: number;
  reasonSide?: ReasonSide;
  reasonDrop?: number;
  orientation?: BarOrientation;
}

// 자동 정렬 한 번의 결과. 프레임 사각형은 감싸는 부품에만 있다.
export interface LayoutResult {
  positions: Record<string, { x: number; y: number }>;
  nodeData: Record<string, NodePatch>;
  frames: Record<string, Rect>;
  // 정렬된 자리에서 다시 고른 연결선 양 끝 면.
  handles: Record<string, { sourceHandle: NodeSide; targetHandle: NodeSide }>;
  // 연결선의 정렬 경로. 층을 건너뛰거나 거꾸로 가도 사이 층의 노드와 이유 글, 다른 라벨을 비켜 간다.
  routes: Record<string, EdgeRoute>;
}

// 정렬 결과를 그래프에 써넣는다. 넘긴 객체를 직접 바꾼다.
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

// ELK 에 넘기는 한 칸. 시퀀스 부품은 전용 배치를 마친 뒤 부모와 다이어그램이 같은 것끼리 한 덩어리로 옮긴다.
// 같은 부모 아래 Swimlane 들은 pool 한 덩어리로 묶어 전용 배치(layoutPool)를 거친다.
type LayoutBox =
  | ({ kind: 'node' } & Part)
  | { kind: 'sequence'; id: string; rect: Rect; memberIds: string[] }
  | ({ kind: 'frame' | 'container' } & Part)
  | { kind: 'pool'; id: string; rect: Rect; lanes: Part[]; members: (Part & { lane: string })[] };

// 감싸는 부품의 안쪽 여백(ELK padding). contains 노드는 머리 칸만큼 위를 더 비운다.
const PAD = 24;
const HEAD = 56;
const PADDING: Record<'frame' | 'container', string> = {
  frame: '[top=40,left=40,bottom=40,right=40]',
  container: `[top=${HEAD},left=${PAD},bottom=${PAD},right=${PAD}]`,
};
const NODE_SPACING = 60;
// 내용에 맞춰 줄일 때도 이름이 들어갈 크기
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

// 정렬 방향에 맞춘 크기. Fork/Join 막대는 흐름을 가로지르도록 눕히거나 세운다.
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
      // text 가 비면 ELK 가 라벨을 없는 셈 치고 자리를 잡지 않는다.
      id: `${part.id}:reason`,
      text: part.reason,
      // 아래에 붙는 라벨은 ELK 가 노드 왼쪽 끝에 맞추므로 지시선까지의 거리를 폭에 더한다.
      width: side === 'bottom' ? f.x + f.width : f.width,
      height: f.height,
      layoutOptions: { 'elk.nodeLabels.placement': LABEL_PLACEMENT[side] },
    },
  ];
}

function layeredOptions(direction: Direction): Record<string, string> {
  return {
    'elk.algorithm': 'layered',
    'elk.direction': direction,
    'elk.layered.spacing.nodeNodeBetweenLayers': '100',
    'elk.spacing.nodeNode': String(NODE_SPACING),
    'elk.spacing.labelNode': '0',
    'elk.layered.crossingMinimization.semiInteractive': 'true',
    // 거꾸로 가는 선도 나가는 면에서 나와 노드 옆으로 돌아 들어오는 면으로 들어가, 앞으로 가는 선과 겹치지 않는다.
    'elk.layered.feedbackEdges': 'true',
  };
}

// 정렬 전 위치로 감싸는 관계를 정한다. 프레임 멤버십과 같은 "완전 포함" 기준이고,
// 여럿이 감싸면 가장 작은 쪽이 부모다.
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
      // 시퀀스 부품의 이유 글은 덩어리 안에서 그대로 따라가므로 덩어리 크기에 넣는다.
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

  // 부모가 같은 Swimlane 들은 pool 로 묶는다. 안에 감싸는 부품이나 시퀀스가 있으면 일반 계층 배치에 맡긴다.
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

// Swimlane 전용 배치. 안의 부품을 lane 없이 한 번 층으로 배치해 흐름 축 자리를 얻고,
// 교차 축으로는 lane 마다 띠를 나눠 나란히 붙인다. 같은 lane 에서 같은 층에 놓인 부품은 옆 줄로 비킨다.
// 층을 여럿 건너는 연결선도 도착 쪽 lane 에서 줄 하나를 받아 그 줄을 따라가고, 라벨은 그 줄 위에 놓인다.
async function layoutPool(
  elk: Elk,
  pool: Extract<LayoutBox, { kind: 'pool' }>,
  edges: ElkEdge[],
  direction: Direction
) {
  const a = AXIS[direction];
  const sides = SIDES[direction];
  const ids = new Set(pool.members.map((m) => m.id));
  const laid = (await elk.layout({
    id: pool.id,
    // 연결되지 않은 묶음도 같은 층에 맞춰야 층 사이 빈 칸이 모든 lane 을 가로지른다.
    layoutOptions: { ...layeredOptions(direction), 'elk.separateConnectedComponents': 'false' },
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

  // 층은 부품과 라벨이 흐름 축으로 차지하는 띠다. 띠 사이 빈 칸은 모든 lane 에서 비어 있어
  // 선이 교차 축으로 건너도 아무것도 지나지 않는다.
  const bands: [number, number][] = [];
  const occupied = [...members.map((m) => m.foot), ...flowEdges.flatMap((e) => e.label ?? [])];
  for (const r of occupied.sort((p, q) => p[a.flow] - q[a.flow])) {
    const last = bands[bands.length - 1];
    if (last && r[a.flow] < last[1]) last[1] = Math.max(last[1], end(r));
    else bands.push([r[a.flow], end(r)]);
  }
  const bandOf = (r: Rect) => bands.findIndex(([s, e]) => r[a.flow] >= s && r[a.flow] < e);
  // 띠 i 바로 뒤 빈 칸의 가운데. 마지막 띠 뒤와 첫 띠 앞은 lane 여백 안이다.
  const gapAfter = (i: number) =>
    i + 1 < bands.length ? (bands[i][1] + bands[i + 1][0]) / 2 : bands[i][1] + PAD / 2;
  const gapBefore = (i: number) => (i > 0 ? gapAfter(i - 1) : bands[0][0] - PAD / 2);

  // 선은 출발 뒤 빈 칸(from)과 도착 앞 빈 칸(to)에서만 교차 축으로 꺾는다. 그 사이에 층이 있거나
  // 거꾸로 가는 선은 도착 쪽 lane 에 줄(corridor)을 받아, 그 줄에서 겹치는 부품이 없게 한다.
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
      // 빈 칸에서 맞닿는 줄끼리 같은 줄을 쓰지 않도록 1px 씩 넓힌다.
      const span: [number, number] = [Math.min(...ends) - 1, Math.max(...ends) + 1];
      corridor = { id: `${e.id}:path`, lane: e.target.lane, node, foot: node, span };
    }
    return [{ ...e, from, to, corridor }];
  });
  // 같은 lane 의 같은 층에 놓인 부품은 흐름 축 자리가 달라도 옆 줄로 비켜, 선이 층 안에서 다른 부품을 지나지 않는다.
  const items = [
    ...members.map((m) => ({ ...m, span: bands[bandOf(m.foot)] })),
    ...paths.flatMap((p) => p.corridor ?? []),
  ];

  const [flowHead, crossHead] = direction === 'DOWN' ? [HEAD, PAD] : [PAD, HEAD];
  const span = boundsOf(occupied);
  const flowLength = flowHead + span[a.flowSize] + PAD;
  // 이유 글의 교차 축 크기는 노드 크기와 무관하다.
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
    // 세 점이 한 줄에 놓이면 가운데 꺾임을 지운다.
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

// ELK 는 라벨 상자를 가장 가까운 선분 옆에 붙인다. 붙은 쪽과 선을 마주한 변의 가운데를 남겨
// 글이 바뀌어도 상자가 선에서 같은 거리에 붙게 한다. 선이 상자를 지나면 상자 가운데를 남긴다.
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

// 정렬 경로가 없는 연결선의 양 끝 면. 흐름을 따라 앞뒤면 마주 보는 면,
// 같은 층이면 교차 축으로 마주 보는 면, 거꾸로 가면 둘 다 before 면으로 돌린다.
// 한쪽이 다른 쪽을 감싸면 면이 정해지지 않으므로 그대로 둔다.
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

// 점이 사각형의 어느 변 위에 있는지. 변 위가 아니면 null.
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

// 감싸는 부품을 ELK 계층 노드(children)로 넘겨 한 번에 배치한다. 경계를 넘는 연결선도
// 한 그래프 안에서 교차 최소화에 반영된다. 이유 글은 노드 바깥 라벨로 넘겨 자리를 비워 둔다.
export async function autoLayout(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  frames: ReadonlyArray<FrameNode>,
  options: LayoutOptions
): Promise<LayoutResult> {
  // 범례는 그래프 밖의 설명이라 사용자가 둔 자리에 남긴다.
  nodes = nodes.filter((n) => n.type !== 'legend');
  const { direction } = options;
  const sides = SIDES[direction];
  // Lifeline 이 없는 Activation·Fragment 는 어느 다이어그램에도 들지 않으므로 제자리를 기본값으로 둔다.
  const diagrams = sequenceDiagrams(nodes, edges);
  const sequence = Object.assign(
    Object.fromEntries(nodes.filter(isSequenceNode).map((n) => [n.id, n.position])),
    ...diagrams.map(layoutSequence)
  );
  const diagramOf = new Map(diagrams.flatMap((d, i) => d.map((n) => [n.id, i])));
  const { boxes, parentOf, boxOf } = buildBoxes(nodes, frames, sequence, diagramOf, direction);
  const layered = layeredOptions(direction);

  // 엣지마다 EDGE_META.weight 를 ELK priority 로 전달. 시퀀스와 pool 안쪽 연결선은 node id 그대로도 쓴다.
  // 라벨은 크기만큼 층 사이에 자리를 잡도록 가운데 라벨로 넘긴다.
  const toElkEdge = (edge: GraphEdge, source: string, target: string): ElkEdge => {
    const text = edgeLabelText(edge.data);
    return {
      id: edge.id,
      sources: [source],
      targets: [target],
      labels: text ? [{ id: `${edge.id}:label`, text, ...edgeLabelSize(text) }] : undefined,
      layoutOptions: {
        'elk.layered.priority.direction': String(EDGE_META[edge.data.kind].weight),
        'elk.edgeLabels.placement': 'CENTER',
      },
    };
  };
  const elkEdges = edges.flatMap((edge) => {
    const source = boxOf.get(edge.source);
    const target = boxOf.get(edge.target);
    if (!source || !target || source === target) return [];
    return [toElkEdge(edge, source, target)];
  });

  // 동적 import: elkjs 를 클라이언트 번들과 테스트 cold-start 에서 분리한다.
  const ELK = (await import('elkjs/lib/elk.bundled.js')).default;
  const elk = new ELK() as Elk;

  const memberEdges = edges.map((e) => toElkEdge(e, e.source, e.target));
  const pools = new Map<string, Awaited<ReturnType<typeof layoutPool>>>();
  for (const box of boxes) {
    if (box.kind !== 'pool') continue;
    const laid = await layoutPool(elk, box, memberEdges, direction);
    box.rect = { ...box.rect, ...laid.size };
    pools.set(box.id, laid);
  }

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
          labels: reasonLabels(box, sides.reason),
          // 감싸는 부품은 안쪽에 맞춰 커지기만 하고 사용자가 잡은 크기보다 줄지 않는다.
          layoutOptions: {
            ...layered,
            'elk.padding': PADDING[box.kind],
            'elk.nodeSize.constraints': 'MINIMUM_SIZE',
            'elk.nodeSize.minimum': `(${min.width}, ${min.height})`,
          },
        };
      }
      case 'node':
        return {
          id: box.id,
          width: box.rect.width,
          height: box.rect.height,
          labels: reasonLabels(box, sides.reason),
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

  // ELK 원점이 아니라 정렬 전 자리에 둬서 화면 밖으로 튀지 않게 한다.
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

  const rectOf = new Map(
    nodes.map((n) => {
      const moved = {
        ...n,
        position: result.positions[n.id] ?? n.position,
        data: { ...n.data, ...result.nodeData[n.id] },
      } as GraphNode;
      return [n.id, getNodeRect(moved)];
    })
  );
  // ELK 경로가 있으면 손잡이는 경로가 노드에 닿는 면이다. 거꾸로 가는 선도 ELK 가 층 사이 빈 길로 잇는다.
  // 경로가 없는 선은 정렬된 자리에서 면을 고른다.
  const routed = new Map(laid.edges.map((e) => [e.id, e]));
  for (const e of edges) {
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
  return result;
}
