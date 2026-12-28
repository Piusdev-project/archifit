// Path of edges other than sequence messages. SemanticEdge draws it; tests measure overlap with it.

import { getSmoothStepPath, Position, type XYPosition } from '@xyflow/system';

import type { EdgeRoute, NodeSide } from '@/types/playground';

import { cornersOf, followNodes } from './bends';

// Rounding of bent corners. Same value as the reference design diagram on the home page.
const CORNER = 8;
// How far a same-side line (cycle) loops outward. Fits inside the preset frame padding (40px).
const DETOUR = 26;
// React Flow gives the handle's outer end. Handles are usually hidden, so pull to the node border.
const HANDLE_INSET = 4;

export const SELF_LOOP = 36;
const SELF_SPREAD = 14;

// Edge label box (text-xs·font-semibold, px-1.5·py-0.5, 1px border). Never smaller than the real
// render.
const LABEL_PX = 12;
const LABEL_LINE = 16;
const LABEL_PAD_X = 6;
const LABEL_PAD_Y = 2;
const LABEL_BORDER = 1;
// Text width in font sizes. Never smaller than the real render.
export function textEm(text: string): number {
  return [...text].reduce(
    (sum, ch) => sum + (/[\u1100-\uD7FF]/.test(ch) ? 1 : ch === ' ' ? 0.3 : 0.7),
    0
  );
}

export function edgeLabelSize(text: string): { width: number; height: number } {
  return {
    width: Math.ceil(textEm(text) * LABEL_PX) + 2 * (LABEL_PAD_X + LABEL_BORDER),
    height: LABEL_LINE + 2 * (LABEL_PAD_Y + LABEL_BORDER),
  };
}

const OUTWARD: Record<Position, [number, number]> = {
  [Position.Top]: [0, -1],
  [Position.Right]: [1, 0],
  [Position.Bottom]: [0, 1],
  [Position.Left]: [-1, 0],
};

// Point of the label box placed at (labelX, labelY), as a ratio of box size. Lines looping outward
// (self-transition, same-side) keep the label outside the line, not pushed between nodes.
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

// Transition back to the same State. Leaves one side outward and returns to the same side.
function getSelfLoopPath(x: number, y: number, side: Position): [string, number, number] {
  const [nx, ny] = OUTWARD[side];
  const [tx, ty] = [-ny * SELF_SPREAD, nx * SELF_SPREAD];
  const [ox, oy] = [nx * SELF_LOOP, ny * SELF_LOOP];
  const path = `M${x - tx},${y - ty} L${x - tx + ox},${y - ty + oy} L${x + tx + ox},${y + ty + oy} L${x + tx},${y + ty}`;
  return [path, x + ox + nx * 4, y + oy + ny * 4];
}

// When source·target use the same side, loop around from the outer of the two ends
// so the line does not cross nodes between them.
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

// Orthogonal path from auto layout or bent by the user. So the line still starts and ends on the border when node size
// differs slightly from layout, only the flow-axis coordinate of each end is fit to the current
// handle.
function getRoutedPath(
  { points: route, label, bent }: RoutedPoints,
  source: XYPosition,
  sourcePosition: Position,
  target: XYPosition,
  targetPosition: Position
): Omit<EdgePath, 'points'> {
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

  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  if (bent) {
    // The middle of the path can be a corner the user just made, so take the longest segment.
    const i = lengths.indexOf(Math.max(...lengths));
    return {
      path,
      labelX: (points[i].x + points[i + 1].x) / 2,
      labelY: (points[i].y + points[i + 1].y) / 2,
      anchor: CENTER,
      source: points[0],
      target: last,
    };
  }

  // The label sits at the middle of the path length.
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
  bent?: boolean;
  label?: XYPosition & { side?: NodeSide };
}

// Path and label spot where the nodes are now, or null if the path no longer fits. A path from auto layout
// fits only while both nodes have moved by the same amount.
export function routePoints(
  route: EdgeRoute | undefined,
  source: XYPosition | undefined,
  target: XYPosition | undefined
): RoutedPoints | null {
  if (!route || !source || !target) return null;
  if (route.bent) {
    const points = followNodes(route, source, target);
    return points && { points, bent: true };
  }
  const dx = source.x - route.source.x;
  const dy = source.y - route.source.y;
  if (target.x - route.target.x !== dx || target.y - route.target.y !== dy) return null;
  const move = (p: XYPosition) => ({ x: p.x + dx, y: p.y + dy });
  return {
    points: route.points.map(move),
    ...(route.label && { label: { ...route.label, ...move(route.label) } }),
  };
}

// Path, its ends and corners, label spot, its ratio inside the label box, and the line's real ends.
// Ends are on node borders.
export interface EdgePath {
  path: string;
  points: XYPosition[];
  labelX: number;
  labelY: number;
  anchor: XYPosition;
  source: XYPosition;
  target: XYPosition;
}

interface EdgeEnds {
  self: boolean;
  sourceX: number;
  sourceY: number;
  sourcePosition: Position;
  targetX: number;
  targetY: number;
  targetPosition: Position;
  route: RoutedPoints | null;
}

export function edgePath(p: EdgeEnds): EdgePath {
  const drawn = drawPath(p);
  return { ...drawn, points: cornersOf(drawn.path) };
}

function drawPath(p: EdgeEnds): Omit<EdgePath, 'points'> {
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
