import type { FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import { rectContains, type Rect } from '../geometry';
import { reasonRect } from '../layout';
import { parseSnapshot } from '../persistence';
import {
  copiedParts,
  partitionMarqueeSelection,
  pickParts,
  pickedSnapshot,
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
      position: { x, y },
      data: { catalogId: 'backend:service', domain: 'backend', label: id, tags: [] },
      ...more,
    }) as unknown as GraphNode;
  const edge = (source: string, target: string) =>
    ({
      id: `${source}-${target}`,
      source,
      target,
      data: { kind: 'be-calls' },
    }) as unknown as GraphEdge;
  const frame = {
    id: 'F',
    label: 'F',
    color: 'blue',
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

  describe('as a diagram the edit canvas can read', () => {
    const paste = (picked: string[]) => {
      const text = JSON.stringify(
        pickedSnapshot(new Set(picked), { nodes, edges, frames: [frame] }, parts)
      );
      const { nodes: n, edges: e, frames: f = [] } = parseSnapshot(JSON.parse(text));
      return [n, e, f].map((items) => items.map(({ id }) => id));
    };

    it('has the picked parts and the lines between them, where they were', () => {
      expect(paste(['a', 'b', 'c'])).toEqual([['a', 'b', 'c'], ['a-b', 'b-c'], []]);
      const { nodes: copied } = pickedSnapshot(new Set(['c']), { nodes, edges, frames: [] }, parts);
      expect(copied).toEqual([nodes[2]]);
    });

    it('leaves out a line with only one end picked', () => {
      expect(paste(['a', 'c'])).toEqual([['a', 'c'], [], []]);
    });

    it('has the parts and lines inside a picked frame', () => {
      expect(paste(['F'])).toEqual([['a', 'b'], ['a-b'], ['F']]);
    });

    it('has the whole diagram when nothing is picked', () => {
      expect(paste([])).toEqual([['a', 'b', 'c'], ['a-b', 'b-c'], ['F']]);
    });
  });
});

describe('the box around the picked parts', () => {
  const A = item('A', 50, 50);
  const B = item('B', 900, 160);
  const parts = { nodes: [A, B], holders: [item('F', 0, 0, 400, 300)] };

  it('is there only for two or more parts', () => {
    expect(selectionBounds([], parts)).toBeNull();
    expect(selectionBounds(['A'], parts)).toBeNull();
    expect(selectionBounds(['F'], parts)).toBeNull();
  });

  it('spans every picked part and counts them', () => {
    expect(selectionBounds(['A', 'B'], parts)).toMatchObject({
      rect: rect(50, 50, 1050, 190),
      count: 2,
    });
  });

  it('leaves out ids that are not in the diagram', () => {
    expect(selectionBounds(['A', 'gone'], parts)).toBeNull();
    expect(selectionBounds(['A', 'B', 'gone'], parts)?.count).toBe(2);
  });

  describe('includes what a part draws outside its rect', () => {
    const part = (type: string, x: number, y: number, data: object) =>
      ({ id: type, type, position: { x, y }, data }) as unknown as GraphNode;
    // The box around the part and a second one at its top left corner
    const around = (node: GraphNode, edges: GraphEdge[] = []) => {
      const corner = { ...node, id: 'corner', type: 'fc-step', data: { step: 'flow-decision' } };
      const picked = pickParts([node, corner as unknown as GraphNode], edges, []);
      return selectionBounds([node.id, 'corner'], picked)!.rect;
    };

    it('the name above a frame', () => {
      const frame = { id: 'F', position: { x: 0, y: 0 }, width: 400, height: 300 };
      const picked = pickParts([part('fc-step', 50, 50, { step: 'flow-process' })], [], [
        frame,
      ] as unknown as FrameNode[]);
      expect(selectionBounds(['F', 'fc-step'], picked)?.rect).toEqual(rect(0, -28, 400, 328));
    });

    it('the name of an interface, below it or above when its line comes from below', () => {
      const ball = (y: number) => part('cmp-interface', 0, y, { label: 'OrderApi' });
      const other = part('fc-step', 0, 0, { step: 'flow-process' });
      const box = (y: number, targetHandle: string) => {
        const line = {
          id: 'e',
          source: 'fc-step',
          target: 'cmp-interface',
          targetHandle,
          data: { kind: 'cmp-interface' },
        } as unknown as GraphEdge;
        return selectionBounds(
          ['cmp-interface', 'fc-step'],
          pickParts([ball(y), other], [line], [])
        )!.rect;
      };
      const below = box(200, 'top');
      expect(below.y + below.height).toBe(200 + 24 + 20);
      expect(below.x).toBeLessThan(-10);
      expect(box(-200, 'bottom').y).toBe(-200 - 20);
    });

    it('its reason', () => {
      const node = part('fc-step', 0, 0, { step: 'flow-process', reason: 'Why\nBecause' });
      expect(rectContains(around(node), reasonRect(node)!)).toBe(true);
    });

    it('has room for the outline of a flowchart input, which sits further out on every side', () => {
      const node = part('fc-step', 0, 0, { step: 'flow-data' });
      const process = { ...node, id: 'other', data: { step: 'flow-process' } };
      const picked = pickParts([node, process as unknown as GraphNode], [], []);
      expect(selectionBounds(['fc-step', 'other'], picked)).toMatchObject({
        rect: rect(-8, 0, 216, 56),
        outlined: rect(-8, -8, 216, 72),
      });
    });

    it('the slanted sides of a flowchart input and the depth of a deployment node', () => {
      const slanted = around(part('fc-step', 0, 0, { step: 'flow-data' }));
      expect([slanted.x, slanted.width]).toEqual([-8, 216]);
      const box = around(part('dep-node', 0, 0, { width: 300, height: 200 }));
      expect(box).toEqual(rect(0, -14, 314, 214));
    });
  });
});
