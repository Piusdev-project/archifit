// Playground 기하 유틸 — 프레임 생성(snug-include) · 프리셋 충돌 회피 배치 ·
// 프레임 자식 멤버십 계산에 쓰는 순수 함수 모음.
// 모든 좌표는 RF 표준대로 top-left 기준(Rect.x/y = 좌상단).

import type { FrameNode, GraphNode } from '@/types/playground';

import { getCatalogItem } from './catalog';
import {
  CLASS_BOX_NODE_HEIGHT,
  DEFAULT_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH,
  classBoxHeight,
} from './layout';
import { isSequenceNode, sequenceNodeSize } from './sequence';
import { isStateMachineNode, stateMachineNodeSize } from './stateMachine';
import { activityNodeSize, isActivityNode } from './activity';
import { componentNodeSize, isComponentNode } from './component';
import { deploymentNodeSize, isDeploymentNode } from './deployment';
import { entityNodeSize, isErdNode } from './erd';
import { c4NodeSize, isC4Node } from './c4';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const CAPSULE_HEIGHT = 40;
const TERMINAL_WIDTH = 140;

// 설명 없는 구조 노드는 캡슐로 그린다. 캡슐이 아니면 null.
export function capsuleSize(
  catalogId: string,
  description: string | undefined
): { width: number; height: number } | null {
  if (description || getCatalogItem(catalogId)?.axis !== 'structural') return null;
  const terminal = catalogId === 'langgraph:start' || catalogId === 'langgraph:end';
  return { width: terminal ? TERMINAL_WIDTH : DEFAULT_NODE_WIDTH, height: CAPSULE_HEIGHT };
}

// DomainNode 의 픽셀 크기(store 에 크기가 없으므로 layout 과 동일 출처 사용).
function domainNodeSize({ catalogId, description }: GraphNode['data']) {
  const capsule = capsuleSize(catalogId, description);
  if (capsule) return capsule;
  const shape = getCatalogItem(catalogId)?.shape;
  return {
    width: DEFAULT_NODE_WIDTH,
    height: shape === 'class-box' ? CLASS_BOX_NODE_HEIGHT : DEFAULT_NODE_HEIGHT,
  };
}

// 안에 놓인 부품을 감싸는 노드(Composite state, Swimlane). 카탈로그의 contains 로 정한다.
export function isContainerNode(node: GraphNode): boolean {
  return getCatalogItem(node.data.catalogId)?.contains === true;
}

// 노드의 AABB(top-left 기준).
export function getNodeRect(node: GraphNode): Rect {
  const { width, height } =
    node.type === 'uml-class'
      ? { width: DEFAULT_NODE_WIDTH, height: classBoxHeight(node.data.members) }
      : isSequenceNode(node)
        ? sequenceNodeSize(node)
        : isStateMachineNode(node)
          ? stateMachineNodeSize(node)
          : isActivityNode(node)
            ? activityNodeSize(node)
            : isComponentNode(node)
              ? componentNodeSize(node)
              : isDeploymentNode(node)
                ? deploymentNodeSize(node)
                : isErdNode(node)
                  ? entityNodeSize(node)
                  : isC4Node(node)
                    ? c4NodeSize(node)
                    : domainNodeSize(node.data);
  return { x: node.position.x, y: node.position.y, width, height };
}

// 두 사각형이 겹치는지 — 맞닿은 경계(touch)는 겹침으로 보지 않는다(strict).
export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

// outer 가 inner 를 완전히 포함하는지.
export function rectContains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

// 두 사각형을 모두 감싸는 최소 사각형.
export function rectUnion(a: Rect, b: Rect): Rect {
  const minX = Math.min(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxX = Math.max(a.x + a.width, b.x + b.width);
  const maxY = Math.max(a.y + a.height, b.y + b.height);
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

// 여러 사각형의 합집합 bounding box. 빈 배열이면 0 크기.
export function boundsOf(rects: ReadonlyArray<Rect>): Rect {
  if (rects.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

// 사각형을 사방으로 by 만큼 확장.
function inflate(rect: Rect, by: number): Rect {
  return {
    x: rect.x - by,
    y: rect.y - by,
    width: rect.width + by * 2,
    height: rect.height + by * 2,
  };
}

// snug-include — 드래그한 사각형에 노드가 걸치면 그 노드를 완전히 포함하도록 확장.
// 확장으로 새 노드가 걸릴 수 있어 변화가 없을 때까지 반복(guard 로 무한루프 방어).
export function expandRectToContainIntersecting(rect: Rect, nodeRects: ReadonlyArray<Rect>): Rect {
  let current = rect;
  let changed = true;
  let guard = 0;
  while (changed && guard < 200) {
    changed = false;
    guard += 1;
    for (const nr of nodeRects) {
      if (rectsIntersect(current, nr) && !rectContains(current, nr)) {
        current = rectUnion(current, nr);
        changed = true;
      }
    }
  }
  return current;
}

// 사각형에 완전히 포함되는 노드 id — 프레임 자식 멤버십(드래그 동반 이동)용.
export function nodeIdsInsideRect(rect: Rect, nodes: ReadonlyArray<GraphNode>): string[] {
  return nodes.filter((n) => rectContains(rect, getNodeRect(n))).map((n) => n.id);
}

// 프레임의 AABB(top-left 기준).
export function getFrameRect(frame: FrameNode): Rect {
  return { x: frame.position.x, y: frame.position.y, width: frame.width, height: frame.height };
}

// 고른 것을 끌 때 함께 옮길 노드·프레임. 고른 프레임은 안에 완전히 든 노드와 프레임을 데려가고,
// 프레임과 그 안쪽을 함께 골라도 각 id 는 한 번만 담아 두 번 옮기지 않는다.
export function moveGroupOf(
  nodes: ReadonlyArray<GraphNode>,
  frames: ReadonlyArray<FrameNode>,
  selection: { nodeIds: ReadonlyArray<string>; frameIds: ReadonlyArray<string> }
): { nodeIds: string[]; frameIds: string[] } {
  const nodeIds = new Set(selection.nodeIds);
  const frameIds = new Set(selection.frameIds);
  for (const frame of frames) {
    if (!selection.frameIds.includes(frame.id)) continue;
    const rect = getFrameRect(frame);
    for (const id of nodeIdsInsideRect(rect, nodes)) nodeIds.add(id);
    for (const inner of frames) {
      if (rectContains(rect, getFrameRect(inner))) frameIds.add(inner.id);
    }
  }
  return { nodeIds: [...nodeIds], frameIds: [...frameIds] };
}

// outers 중 하나라도 inner 를 완전히 포함하면 true.
// 프레임 멤버십("완전 포함")을 여러 프레임에 대해 한 번에 판정하는 단일 기준 — 프레임
// 삭제 시 동반 삭제 대상(노드·중첩 프레임)을 컴포넌트 종류와 무관하게 모으는 데 쓴다.
export function rectContainedByAny(inner: Rect, outers: ReadonlyArray<Rect>): boolean {
  return outers.some((o) => rectContains(o, inner));
}

export interface FindFreeRegionOptions {
  // 후보 사이 확보할 여백.
  gap?: number;
  // occupied 가 비었을 때의 기준 원점.
  startNear?: { x: number; y: number };
}

// size 크기 사각형을 occupied(기존 노드/프레임)와 겹치지 않게 놓을 좌상단을 찾는다.
// 콘텐츠 좌측 정렬로 위→아래 스캔하다가 빈 행을 채택, 끝까지 막히면 콘텐츠 아래에 배치
// (콘텐츠 최하단보다 아래라 항상 free). 프리셋 반복 삽입 시 겹침 버그를 막는다.
export function findFreeRegion(
  size: { width: number; height: number },
  occupied: ReadonlyArray<Rect>,
  options?: FindFreeRegionOptions
): { x: number; y: number } {
  const gap = options?.gap ?? 48;
  if (occupied.length === 0) {
    const s = options?.startNear ?? { x: 50, y: 50 };
    return { x: s.x, y: s.y };
  }
  const b = boundsOf(occupied);
  const x = b.x;
  const stepY = size.height + gap;
  for (let y = b.y; y <= b.y + b.height + stepY; y += stepY) {
    const candidate = inflate({ x, y, width: size.width, height: size.height }, gap / 2);
    if (!occupied.some((r) => rectsIntersect(candidate, r))) {
      return { x, y };
    }
  }
  // fallback — 콘텐츠 전체 아래(항상 충돌 없음).
  return { x: b.x, y: b.y + b.height + gap };
}

// 노드 rect 를 완전히 포함하는 프레임 중 가장 작은(가장 안쪽) 프레임 id.
// 드래그 중 드롭 타깃 하이라이트용 — 멤버십(프레임 드래그 시작 시점의 nodeIdsInsideRect)과
// 동일한 "완전 포함" 기준이라 하이라이트 ⟺ 실제 포함이 일치한다. 포함 프레임이 없으면 null.
export function findContainingFrameId(
  nodeRect: Rect,
  frames: ReadonlyArray<FrameNode>
): string | null {
  let id: string | null = null;
  let bestArea = Infinity;
  for (const f of frames) {
    const fr: Rect = { x: f.position.x, y: f.position.y, width: f.width, height: f.height };
    const area = f.width * f.height;
    if (area < bestArea && rectContains(fr, nodeRect)) {
      id = f.id;
      bestArea = area;
    }
  }
  return id;
}
