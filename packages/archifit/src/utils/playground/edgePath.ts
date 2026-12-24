// 시퀀스 메시지가 아닌 연결선의 경로. SemanticEdge 가 그리고, 테스트가 같은 경로로 겹침을 잰다.

import { getSmoothStepPath, Position, type XYPosition } from '@xyflow/system';

import type { EdgeRoute, NodeSide } from '@/types/playground';

// 꺾이는 모서리의 둥글기. 홈의 참조 설계 그림과 같은 값.
const CORNER = 8;
// 같은 면끼리 잇는 선(cycle)이 바깥으로 돌아가는 거리. 프리셋 프레임 padding(40px) 안에 들어온다.
const DETOUR = 26;
// React Flow 는 핸들 바깥 끝을 좌표로 준다. 핸들이 평소에 숨어 있으므로 노드 테두리까지 당긴다.
const HANDLE_INSET = 4;

export const SELF_LOOP = 36;
const SELF_SPREAD = 14;

// 연결선 라벨 상자(text-xs·font-semibold, px-1.5·py-0.5, 테두리 1px). 실제 렌더보다 작게 잡지 않는다.
const LABEL_PX = 12;
const LABEL_LINE = 16;
const LABEL_PAD_X = 6;
const LABEL_PAD_Y = 2;
const LABEL_BORDER = 1;
export function edgeLabelSize(text: string): { width: number; height: number } {
  const em = [...text].reduce(
    (sum, ch) => sum + (/[\u1100-\uD7FF]/.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.7),
    0
  );
  return {
    width: Math.ceil(em * LABEL_PX) + 2 * (LABEL_PAD_X + LABEL_BORDER),
    height: LABEL_LINE + 2 * (LABEL_PAD_Y + LABEL_BORDER),
  };
}

const OUTWARD: Record<Position, [number, number]> = {
  [Position.Top]: [0, -1],
  [Position.Right]: [1, 0],
  [Position.Bottom]: [0, 1],
  [Position.Left]: [-1, 0],
};

// 라벨 상자에서 (labelX, labelY) 에 놓이는 점, 상자 크기에 대한 비율. 바깥으로 돌아가는 선(self-transition,
// 같은 면끼리 잇는 선)은 라벨을 선 바깥에 붙여 노드 사이로 들이밀지 않는다.
const CENTER: XYPosition = { x: 0.5, y: 0.5 };
const OUTSIDE_ANCHOR: Record<Position, XYPosition> = {
  [Position.Top]: { x: 0.5, y: 1 },
  [Position.Right]: { x: 0, y: 0.5 },
  [Position.Bottom]: { x: 0.5, y: 0 },
  [Position.Left]: { x: 1, y: 0.5 },
};

export function toBorder(x: number, y: number, side: Position): [number, number] {
  if (side === Position.Left) return [x + HANDLE_INSET, y];
  if (side === Position.Right) return [x - HANDLE_INSET, y];
  if (side === Position.Top) return [x, y + HANDLE_INSET];
  return [x, y - HANDLE_INSET];
}

// 같은 State 로 돌아오는 transition. 한 면에서 바깥으로 나갔다가 같은 면으로 들어온다.
function getSelfLoopPath(x: number, y: number, side: Position): [string, number, number] {
  const [nx, ny] = OUTWARD[side];
  const [tx, ty] = [-ny * SELF_SPREAD, nx * SELF_SPREAD];
  const [ox, oy] = [nx * SELF_LOOP, ny * SELF_LOOP];
  const path = `M${x - tx},${y - ty} L${x - tx + ox},${y - ty + oy} L${x + tx + ox},${y + ty + oy} L${x + tx},${y + ty}`;
  return [path, x + ox + nx * 4, y + oy + ny * 4];
}

// source·target 이 같은 면을 쓰면 두 끝 중 더 바깥쪽을 기준으로 돌아가야
// 사이에 있는 노드를 가로지르지 않는다.
function getDetourPath(p: {
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
  position: Position;
}): [string, number, number] {
  const { sourceX: sx, sourceY: sy, targetX: tx, targetY: ty } = p;
  const dir = p.position === Position.Bottom || p.position === Position.Right ? 1 : -1;
  const outer = dir > 0 ? Math.max : Math.min;

  if (p.position === Position.Top || p.position === Position.Bottom) {
    const y = outer(sy, ty) + dir * DETOUR;
    const r = Math.min(CORNER, Math.abs(tx - sx) / 2);
    const h = Math.sign(tx - sx) * r;
    const path = `M${sx},${sy} L${sx},${y - dir * r} Q${sx},${y} ${sx + h},${y} L${tx - h},${y} Q${tx},${y} ${tx},${y - dir * r} L${tx},${ty}`;
    return [path, (sx + tx) / 2, y];
  }

  const x = outer(sx, tx) + dir * DETOUR;
  const r = Math.min(CORNER, Math.abs(ty - sy) / 2);
  const v = Math.sign(ty - sy) * r;
  const path = `M${sx},${sy} L${x - dir * r},${sy} Q${x},${sy} ${x},${sy + v} L${x},${ty - v} Q${x},${ty} ${x - dir * r},${ty} L${tx},${ty}`;
  return [path, x, (sy + ty) / 2];
}

// 자동 정렬이 잡은 직각 경로. 노드의 실제 크기가 정렬 때 잡은 크기와 조금 달라도 선이 테두리에서
// 시작하고 끝나도록, 양 끝의 흐름 축 좌표만 지금 손잡이 자리에 맞춘다.
function getRoutedPath(
  { points: route, label }: RoutedPoints,
  source: XYPosition,
  sourcePosition: Position,
  target: XYPosition,
  targetPosition: Position
): EdgePath {
  const points = route.map((p) => ({ ...p }));
  const align = (point: XYPosition, end: XYPosition, side: Position) => {
    if (side === Position.Top || side === Position.Bottom) point.y = end.y;
    else point.x = end.x;
  };
  align(points[0], source, sourcePosition);
  align(points[points.length - 1], target, targetPosition);

  let path = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [p, c, n] = [points[i - 1], points[i], points[i + 1]];
    const r = Math.min(
      CORNER,
      Math.hypot(c.x - p.x, c.y - p.y) / 2,
      Math.hypot(n.x - c.x, n.y - c.y) / 2
    );
    const toward = (from: XYPosition) => {
      const len = Math.hypot(from.x - c.x, from.y - c.y) || 1;
      return `${c.x + ((from.x - c.x) / len) * r},${c.y + ((from.y - c.y) / len) * r}`;
    };
    path += ` L${toward(p)} Q${c.x},${c.y} ${toward(n)}`;
  }
  const last = points[points.length - 1];
  path += ` L${last.x},${last.y}`;

  if (label) {
    return {
      path,
      labelX: label.x,
      labelY: label.y,
      anchor: label.side ? OUTSIDE_ANCHOR[label.side as Position] : CENTER,
      source: points[0],
      target: last,
    };
  }

  // 라벨은 경로 길이의 가운데에 둔다.
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let half = lengths.reduce((sum, l) => sum + l, 0) / 2;
  let i = 0;
  while (i < lengths.length - 1 && half > lengths[i]) half -= lengths[i++];
  const t = lengths[i] ? Math.min(1, half / lengths[i]) : 0;
  const [a, b] = [points[i], points[i + 1]];
  return {
    path,
    labelX: a.x + (b.x - a.x) * t,
    labelY: a.y + (b.y - a.y) * t,
    anchor: CENTER,
    source: points[0],
    target: last,
  };
}

export interface RoutedPoints {
  points: XYPosition[];
  label?: XYPosition & { side?: NodeSide };
}

// 정렬 뒤 양 끝 노드가 같은 만큼 움직였으면 그만큼 옮긴 경로와 라벨 자리, 따로 움직였으면 null.
export function routePoints(
  route: EdgeRoute | undefined,
  source: XYPosition | undefined,
  target: XYPosition | undefined
): RoutedPoints | null {
  if (!route || !source || !target) return null;
  const dx = source.x - route.source.x;
  const dy = source.y - route.source.y;
  if (target.x - route.target.x !== dx || target.y - route.target.y !== dy) return null;
  const move = (p: XYPosition) => ({ x: p.x + dx, y: p.y + dy });
  return {
    points: route.points.map(move),
    ...(route.label && { label: { ...route.label, ...move(route.label) } }),
  };
}

// 경로, 라벨 자리와 그 점이 놓이는 라벨 상자 안 비율, 선이 실제로 닿는 양 끝. 좌표는 노드 테두리 위의 연결점이다.
export interface EdgePath {
  path: string;
  labelX: number;
  labelY: number;
  anchor: XYPosition;
  source: XYPosition;
  target: XYPosition;
}

export function edgePath(p: {
  self: boolean;
  sourceX: number;
  sourceY: number;
  sourcePosition: Position;
  targetX: number;
  targetY: number;
  targetPosition: Position;
  route: RoutedPoints | null;
}): EdgePath {
  const { sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition } = p;
  const ends = { source: { x: sourceX, y: sourceY }, target: { x: targetX, y: targetY } };
  const at = ([path, labelX, labelY]: [string, number, number], anchor = CENTER) => ({
    path,
    labelX,
    labelY,
    anchor,
    ...ends,
  });
  if (p.self) {
    return at(getSelfLoopPath(sourceX, sourceY, sourcePosition), OUTSIDE_ANCHOR[sourcePosition]);
  }
  if (p.route) {
    return getRoutedPath(
      p.route,
      { x: sourceX, y: sourceY },
      sourcePosition,
      { x: targetX, y: targetY },
      targetPosition
    );
  }
  if (sourcePosition === targetPosition) {
    return at(
      getDetourPath({ sourceX, sourceY, targetX, targetY, position: sourcePosition }),
      OUTSIDE_ANCHOR[sourcePosition]
    );
  }
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: CORNER,
  });
  return at([path, labelX, labelY]);
}
