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

// Makes a card (200×80) node at a top-left position.
function node(id: string, x: number, y: number): GraphNode {
  return {
    id,
    data: { catalogId: 'langgraph:llm-call', domain: 'langgraph', label: id, tags: [] },
    position: { x, y },
  };
}

describe('rectsIntersect', () => {
  it('true when they overlap', () => {
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 50, y: 50, width: 100, height: 100 }
      )
    ).toBe(true);
  });
  it('false when they only touch (strict)', () => {
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 100, y: 0, width: 100, height: 100 }
      )
    ).toBe(false);
  });
  it('false when apart', () => {
    expect(
      rectsIntersect(
        { x: 0, y: 0, width: 50, height: 50 },
        { x: 200, y: 200, width: 50, height: 50 }
      )
    ).toBe(false);
  });
});

describe('rectContains / rectUnion', () => {
  it('true only for full containment', () => {
    const outer: Rect = { x: 0, y: 0, width: 100, height: 100 };
    expect(rectContains(outer, { x: 10, y: 10, width: 50, height: 50 })).toBe(true);
    expect(rectContains(outer, { x: 80, y: 80, width: 50, height: 50 })).toBe(false);
  });
  it('union wraps both', () => {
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
  it('empty array has zero size', () => {
    expect(boundsOf([])).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });
  it('wraps several rects', () => {
    expect(
      boundsOf([
        { x: 10, y: 10, width: 20, height: 20 },
        { x: 100, y: 40, width: 30, height: 10 },
      ])
    ).toEqual({ x: 10, y: 10, width: 120, height: 40 });
  });
});

describe('getNodeRect', () => {
  it('a default node is 200×80', () => {
    expect(getNodeRect(node('a', 50, 60))).toEqual({ x: 50, y: 60, width: 200, height: 80 });
  });
  // A capsule keeps one size for any text length, so edges and auto layout match what is drawn.
  it.each([
    ['langgraph:start', 'A start point with a very long name', 140],
    ['langgraph:end', 'End', 140],
    ['langgraph:router', 'Router', 200],
  ])('structural node %s(%s) without description is capsule sized', (catalogId, label, width) => {
    const n = node('a', 5, 7);
    n.data = { ...n.data, catalogId, label };
    expect(getNodeRect(n)).toEqual({ x: 5, y: 7, width, height: 40 });
    n.data = { ...n.data, description: 'Description' };
    expect(getNodeRect(n)).toEqual({ x: 5, y: 7, width: 200, height: 80 });
  });
});

describe('expandRectToContainIntersecting (snug-include)', () => {
  it('expands to fully contain an intersecting node', () => {
    // The drag rect covers only part of the node → it must grow to contain the whole node.
    const drawn: Rect = { x: 0, y: 0, width: 120, height: 100 };
    const nodeRect = getNodeRect(node('n', 100, 80)); // {100,80,200,80}
    const out = expandRectToContainIntersecting(drawn, [nodeRect]);
    expect(rectContains(out, nodeRect)).toBe(true);
  });
  it('ignores a node it does not intersect', () => {
    const drawn: Rect = { x: 0, y: 0, width: 50, height: 50 };
    const far = getNodeRect(node('n', 500, 500));
    expect(expandRectToContainIntersecting(drawn, [far])).toEqual(drawn);
  });
  it('includes nodes the expansion reaches (repeats)', () => {
    const drawn: Rect = { x: 0, y: 0, width: 60, height: 60 };
    const a = getNodeRect(node('a', 50, 50)); // overlaps drawn → expand
    const b = getNodeRect(node('b', 230, 60)); // intersects only after a expands
    const out = expandRectToContainIntersecting(drawn, [a, b]);
    expect(rectContains(out, a)).toBe(true);
    expect(rectContains(out, b)).toBe(true);
  });
});

describe('nodeIdsInsideRect', () => {
  it('returns only ids of fully contained nodes', () => {
    const frame: Rect = { x: 0, y: 0, width: 400, height: 300 };
    const inside = node('in', 50, 50); // {50,50,200,80} ⊂ frame
    const straddle = node('edge', 350, 50); // sticks out past the right edge
    expect(nodeIdsInsideRect(frame, [inside, straddle])).toEqual(['in']);
  });
});

// Makes a default-color frame from top-left and size.
function frame(id: string, x: number, y: number, w: number, h: number): FrameNode {
  return { id, position: { x, y }, width: w, height: h, label: id, color: 'neutral' };
}

describe('findContainingFrameId', () => {
  it('returns the id of the frame that fully contains it', () => {
    const nodeRect: Rect = { x: 50, y: 50, width: 200, height: 80 };
    expect(findContainingFrameId(nodeRect, [frame('f', 0, 0, 400, 300)])).toBe('f');
  });
  it('null when it crosses the border', () => {
    const nodeRect: Rect = { x: 350, y: 50, width: 200, height: 80 }; // past the right edge
    expect(findContainingFrameId(nodeRect, [frame('f', 0, 0, 400, 300)])).toBeNull();
  });
  it('picks the smallest (inner) of several containing frames', () => {
    const nodeRect: Rect = { x: 60, y: 60, width: 100, height: 50 };
    const big = frame('big', 0, 0, 500, 500);
    const small = frame('small', 50, 50, 200, 150);
    expect(findContainingFrameId(nodeRect, [big, small])).toBe('small');
  });
  it('null when no frame contains it', () => {
    expect(findContainingFrameId({ x: 0, y: 0, width: 10, height: 10 }, [])).toBeNull();
  });
});

describe('getFrameRect', () => {
  it('turns frame position and size into a Rect as is', () => {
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
  it('true when any one fully contains it', () => {
    const a: Rect = { x: 0, y: 0, width: 30, height: 30 }; // does not contain
    const b: Rect = { x: 0, y: 0, width: 400, height: 300 }; // contains
    expect(rectContainedByAny(inner, [a, b])).toBe(true);
  });
  it('false when none contains it (overlap is not enough)', () => {
    const straddle: Rect = { x: 100, y: 0, width: 400, height: 300 }; // past the left edge
    expect(rectContainedByAny(inner, [straddle])).toBe(false);
    expect(rectContainedByAny(inner, [])).toBe(false);
  });
});

describe('findFreeRegion', () => {
  it('startNear (or the default origin) when occupied is empty', () => {
    expect(findFreeRegion({ width: 100, height: 100 }, [])).toEqual({ x: 50, y: 50 });
    expect(
      findFreeRegion({ width: 100, height: 100 }, [], { startNear: { x: 10, y: 20 } })
    ).toEqual({ x: 10, y: 20 });
  });
  it('returns a region that overlaps no existing rect', () => {
    const occupied: Rect[] = [{ x: 0, y: 0, width: 200, height: 80 }];
    const origin = findFreeRegion({ width: 200, height: 80 }, occupied);
    const placed: Rect = { x: origin.x, y: origin.y, width: 200, height: 80 };
    expect(occupied.some((r) => rectsIntersect(placed, r))).toBe(false);
  });
});
