import type { FrameNode, GraphNode } from '@/types/playground';

import {
  boundsOf,
  expandRectToContainIntersecting,
  findContainingFrameId,
  findFreeRegion,
  getFrameRect,
  getNodeRect,
  nodeIdsInsideRect,
  rectContainedByAny,
  rectContains,
  rectUnion,
  rectsIntersect,
  type Rect,
} from '../geometry';

// 카드(200×80) 노드를 좌상단 좌표로 생성.
function node(id: string, x: number, y: number): GraphNode {
  return {
    id,
    data: { catalogId: 'langgraph:llm-call', domain: 'langgraph', label: id, tags: [] },
    position: { x, y },
  };
}

describe('rectsIntersect', () => {
  it('겹치면 true', () => {
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 50, y: 50, width: 100, height: 100 }
      )
    ).toBe(true);
  });
  it('맞닿기만 하면 false (strict)', () => {
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 100, y: 0, width: 100, height: 100 }
      )
    ).toBe(false);
  });
  it('떨어져 있으면 false', () => {
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 50, height: 50 },
        { x: 200, y: 200, width: 50, height: 50 }
      )
    ).toBe(false);
  });
});

describe('rectContains / rectUnion', () => {
  it('완전 포함만 true', () => {
    const outer: Rect = { x: 0, y: 0, width: 100, height: 100 };
    expect(rectContains(outer, { x: 10, y: 10, width: 50, height: 50 })).toBe(true);
    expect(rectContains(outer, { x: 80, y: 80, width: 50, height: 50 })).toBe(false);
  });
  it('union 은 둘을 모두 감싼다', () => {
    expect(
      rectUnion({ x: 0, y: 0, width: 50, height: 50 }, { x: 100, y: 100, width: 50, height: 50 })
    ).toEqual({
      x: 0,
      y: 0,
      width: 150,
      height: 150,
    });
  });
});

describe('boundsOf', () => {
  it('빈 배열은 0 크기', () => {
    expect(boundsOf([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
  it('여러 사각형을 감싼다', () => {
    expect(
      boundsOf([
        { x: 10, y: 10, width: 20, height: 20 },
        { x: 100, y: 40, width: 30, height: 10 },
      ])
    ).toEqual({ x: 10, y: 10, width: 120, height: 40 });
  });
});

describe('getNodeRect', () => {
  it('기본 노드는 200×80', () => {
    expect(getNodeRect(node('a', 50, 60))).toEqual({ x: 50, y: 60, width: 200, height: 80 });
  });
  // 캡슐은 글자 길이와 상관없이 같은 크기여야 선과 자동 정렬이 그린 모양과 맞는다.
  it.each([
    ['langgraph:start', '아주 긴 이름을 가진 시작점', 140],
    ['langgraph:end', 'End', 140],
    ['langgraph:router', 'Router', 200],
  ])('설명 없는 구조 노드 %s(%s)는 캡슐 크기다', (catalogId, label, width) => {
    const n = node('a', 5, 7);
    n.data = { ...n.data, catalogId, label };
    expect(getNodeRect(n)).toEqual({ x: 5, y: 7, width, height: 40 });
    n.data = { ...n.data, description: '설명' };
    expect(getNodeRect(n)).toEqual({ x: 5, y: 7, width: 200, height: 80 });
  });
});

describe('expandRectToContainIntersecting (snug-include)', () => {
  it('걸친 노드를 완전히 포함하도록 확장', () => {
    // 드래그 사각형이 노드의 우하단 일부만 덮음 → 노드 전체를 포함하게 커져야 한다.
    const drawn: Rect = { x: 0, y: 0, width: 120, height: 100 };
    const nodeRect = getNodeRect(node('n', 100, 80)); // {100,80,200,80}
    const out = expandRectToContainIntersecting(drawn, [nodeRect]);
    expect(rectContains(out, nodeRect)).toBe(true);
  });
  it('걸치지 않은 노드는 무시', () => {
    const drawn: Rect = { x: 0, y: 0, width: 50, height: 50 };
    const far = getNodeRect(node('n', 500, 500));
    expect(expandRectToContainIntersecting(drawn, [far])).toEqual(drawn);
  });
  it('확장이 새 노드를 걸치면 연쇄 포함(반복)', () => {
    const drawn: Rect = { x: 0, y: 0, width: 60, height: 60 };
    const a = getNodeRect(node('a', 50, 50)); // drawn 과 겹침 → 확장
    const b = getNodeRect(node('b', 230, 60)); // a 확장 후에야 걸침
    const out = expandRectToContainIntersecting(drawn, [a, b]);
    expect(rectContains(out, a)).toBe(true);
    expect(rectContains(out, b)).toBe(true);
  });
});

describe('nodeIdsInsideRect', () => {
  it('완전히 포함된 노드 id 만 반환', () => {
    const frame: Rect = { x: 0, y: 0, width: 400, height: 300 };
    const inside = node('in', 50, 50); // {50,50,200,80} ⊂ frame
    const straddle = node('edge', 350, 50); // 우측 경계 밖으로 삐져나감
    expect(nodeIdsInsideRect(frame, [inside, straddle])).toEqual(['in']);
  });
});

// 기본 색의 프레임을 좌상단·크기로 생성.
function frame(id: string, x: number, y: number, w: number, h: number): FrameNode {
  return { id, position: { x, y }, width: w, height: h, label: id, color: 'neutral' };
}

describe('findContainingFrameId', () => {
  it('완전히 포함하는 프레임 id 반환', () => {
    const nodeRect: Rect = { x: 50, y: 50, width: 200, height: 80 };
    expect(findContainingFrameId(nodeRect, [frame('f', 0, 0, 400, 300)])).toBe('f');
  });
  it('경계 밖으로 걸치면 null', () => {
    const nodeRect: Rect = { x: 350, y: 50, width: 200, height: 80 }; // 우측 경계 밖
    expect(findContainingFrameId(nodeRect, [frame('f', 0, 0, 400, 300)])).toBeNull();
  });
  it('여러 프레임이 포함하면 가장 작은(안쪽) 프레임', () => {
    const nodeRect: Rect = { x: 60, y: 60, width: 100, height: 50 };
    const big = frame('big', 0, 0, 500, 500);
    const small = frame('small', 50, 50, 200, 150);
    expect(findContainingFrameId(nodeRect, [big, small])).toBe('small');
  });
  it('포함하는 프레임이 없으면 null', () => {
    expect(findContainingFrameId({ x: 0, y: 0, width: 10, height: 10 }, [])).toBeNull();
  });
});

describe('getFrameRect', () => {
  it('프레임 position·크기를 그대로 Rect 로', () => {
    expect(getFrameRect(frame('f', 10, 20, 300, 200))).toEqual({
      x: 10,
      y: 20,
      width: 300,
      height: 200,
    });
  });
});

describe('rectContainedByAny', () => {
  const inner: Rect = { x: 50, y: 50, width: 100, height: 50 };
  it('하나라도 완전히 포함하면 true', () => {
    const a: Rect = { x: 0, y: 0, width: 30, height: 30 }; // 미포함
    const b: Rect = { x: 0, y: 0, width: 400, height: 300 }; // 포함
    expect(rectContainedByAny(inner, [a, b])).toBe(true);
  });
  it('어느 것도 포함 못 하면 false (걸치기만 해도 false)', () => {
    const straddle: Rect = { x: 100, y: 0, width: 400, height: 300 }; // 좌측 경계 밖
    expect(rectContainedByAny(inner, [straddle])).toBe(false);
    expect(rectContainedByAny(inner, [])).toBe(false);
  });
});

describe('findFreeRegion', () => {
  it('occupied 가 비면 startNear(없으면 기본 원점)', () => {
    expect(findFreeRegion({ width: 100, height: 100 }, [])).toEqual({ x: 50, y: 50 });
    expect(
      findFreeRegion({ width: 100, height: 100 }, [], { startNear: { x: 10, y: 20 } })
    ).toEqual({ x: 10, y: 20 });
  });
  it('기존 사각형과 겹치지 않는 영역을 돌려준다', () => {
    const occupied: Rect[] = [{ x: 0, y: 0, width: 200, height: 80 }];
    const origin = findFreeRegion({ width: 200, height: 80 }, occupied);
    const placed: Rect = { x: origin.x, y: origin.y, width: 200, height: 80 };
    expect(occupied.some((r) => rectsIntersect(placed, r))).toBe(false);
  });
});
