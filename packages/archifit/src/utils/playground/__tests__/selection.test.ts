import type { FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import type { Rect } from '../geometry';
import {
  copiedParts,
  partitionMarqueeSelection,
  pickParts,
  selectionBounds,
  type MarqueeEdge,
  type RectItem,
} from '../selection';

const rect = (x: number, y: number, width = 200, height = 80): Rect => ({ x, y, width, height });
const item = (id: string, x: number, y: number, w?: number, h?: number): RectItem => ({
  id,
  rect: rect(x, y, w, h),
});
const line = (id: string, source: string, target: string): MarqueeEdge => ({ id, source, target });

describe('selecting by dragging', () => {
  const F = item('F', 0, 0, 400, 300);
  const A = item('A', 50, 50);
  const B = item('B', 50, 160);

  it('selects the parts inside when it covers part of a frame', () => {
    const r = partitionMarqueeSelection(rect(40, 40, 260, 220), null, [A, B], [F], []);
    expect(r.nodeIds.sort()).toEqual(['A', 'B']);
    expect(r.frameIds).toEqual([]);
  });

  it('selects the frame instead of its parts when it covers the whole frame', () => {
    const r = partitionMarqueeSelection(
      rect(-10, -10, 420, 320),
      { x: -5, y: -5 },
      [A, B],
      [F],
      []
    );
    expect(r).toEqual({ nodeIds: [], frameIds: ['F'], edgeIds: [] });
  });

  it('selects several covered frames and the parts outside them', () => {
    const F1 = item('F1', 0, 0, 300, 200);
    const F2 = item('F2', 400, 0, 300, 200);
    const nodes = [item('A', 20, 20), item('B', 420, 20), item('C', 800, 20)];
    const r = partitionMarqueeSelection(rect(-10, -10, 1100, 250), null, nodes, [F1, F2], []);
    expect(r.frameIds.sort()).toEqual(['F1', 'F2']);
    expect(r.nodeIds).toEqual(['C']);
  });

  it('drops lines inside a covered frame and keeps lines to a selected part', () => {
    const C = item('C', 800, 50);
    const lines = [line('inside', 'A', 'B'), line('across', 'A', 'C')];
    const r = partitionMarqueeSelection(rect(-10, -10, 1100, 320), null, [A, B, C], [F], lines);
    expect(r.edgeIds).toEqual(['across']);
  });

  it('selects the parts when it starts inside the frame, even if it covers all of it', () => {
    const G = item('G', 500, 0, 300, 200);
    const D = item('D', 520, 20);
    const r = partitionMarqueeSelection(
      rect(-10, -10, 900, 320),
      { x: 300, y: 150 },
      [A, B, D],
      [F, G],
      []
    );
    expect(r.nodeIds.sort()).toEqual(['A', 'B']);
    expect(r.frameIds).toEqual(['G']);
  });

  it('counts the innermost frame as the one it starts in', () => {
    const big = item('big', 0, 0, 600, 600);
    const small = item('small', 100, 100, 200, 200);
    const N = item('N', 150, 150, 100, 60);
    const at = { x: 150, y: 150 };
    const r = partitionMarqueeSelection(rect(90, 90, 220, 220), at, [N], [big, small], []);
    expect(r).toEqual({ nodeIds: ['N'], frameIds: [], edgeIds: [] });
  });
});

describe('what a copy holds', () => {
  const node = (id: string, x: number, y: number, more: object = {}) =>
    ({
      id,
      type: 'flowchart',
      position: { x, y },
      data: { catalogId: 'flowchart:process', label: id },
      ...more,
    }) as unknown as GraphNode;
  const edge = (source: string, target: string) =>
    ({ id: `${source}-${target}`, source, target }) as unknown as GraphEdge;
  const frame = {
    id: 'F',
    position: { x: 0, y: 0 },
    width: 400,
    height: 400,
  } as unknown as FrameNode;
  const nodes = [node('a', 20, 20), node('b', 20, 200), node('c', 600, 20)];
  const edges = [edge('a', 'b'), edge('b', 'c')];
  const parts = pickParts(nodes, edges, [frame]);

  it('has only the picked parts and the lines between them', () => {
    const { nodeIds, edgeIds } = copiedParts(['b', 'c'], parts);
    expect([...nodeIds].sort()).toEqual(['b', 'c']);
    expect([...edgeIds]).toEqual(['b-c']);
  });

  it('has everything inside a picked frame', () => {
    const { nodeIds, edgeIds } = copiedParts(['F'], parts);
    expect([...nodeIds].sort()).toEqual(['F', 'a', 'b']);
    expect([...edgeIds]).toEqual(['a-b']);
  });

  it('treats a part that holds others like a frame', () => {
    const holder = node('H', 580, 0, {
      type: 'c4-boundary',
      data: { catalogId: 'c4:system-boundary', label: 'H', width: 400, height: 300 },
    });
    const { holders, brings } = pickParts([...nodes, holder], edges, [frame]);
    expect(holders.map((h) => h.id)).toEqual(['F', 'H']);
    expect(brings.H).toEqual(['c']);
  });
});

describe('the box around the picked parts', () => {
  const F = { ...item('F', 0, 0, 400, 300), titled: true };
  const H = item('H', 500, 0, 300, 200);
  const A = item('A', 50, 50);
  const B = item('B', 900, 160);
  const parts = { nodes: [A, B], holders: [F, H] };

  it('is there only for two or more parts', () => {
    expect(selectionBounds([], parts)).toBeNull();
    expect(selectionBounds(['A'], parts)).toBeNull();
    expect(selectionBounds(['F'], parts)).toBeNull();
  });

  it('spans every picked part and counts them', () => {
    expect(selectionBounds(['A', 'B'], parts)).toEqual({ rect: rect(50, 50, 1050, 190), count: 2 });
  });

  it('includes the name above a frame', () => {
    expect(selectionBounds(['F', 'A'], parts)).toEqual({ rect: rect(0, -28, 400, 328), count: 2 });
  });

  it('knows from the diagram which parts have their name above them', () => {
    const frame = { id: 'F', position: { x: 0, y: 0 }, width: 400, height: 300 };
    const boundary = {
      id: 'H',
      type: 'c4-boundary',
      position: { x: 500, y: 0 },
      data: { catalogId: 'c4:system-boundary', label: 'H', width: 300, height: 200 },
    };
    const picked = pickParts(
      [boundary as unknown as GraphNode],
      [],
      [frame as unknown as FrameNode]
    );
    expect(selectionBounds(['F', 'H'], picked)?.rect).toEqual(rect(0, -28, 800, 328));
  });
});
