import type { FrameNode, GraphNode } from '@/types/playground';

import { applyLayoutResult, autoLayout, loopRect, reasonRect, recommendDirection } from '../layout';
import { edgeLabelSize } from '../edgePath';
import { buildDrawing } from '../mcp/diagram';
import { getFrameRect, getNodeRect, rectContains, rectsIntersect } from '../geometry';

type Direction = 'DOWN' | 'RIGHT';

// A chain of states inside a frame that is larger than its content
const chain = async (length: number, direction: Direction, loopAt?: number) => {
  const ids = Array.from({ length }, (_, i) => `s${i}`);
  const { snapshot } = await buildDrawing(
    {
      nodes: ids.map((id) => ({ id, part: 'state-machine:state', label: id })),
      edges: [
        ...ids.slice(1).map((to, i) => ({ from: ids[i], to, label: 'next' })),
        ...(loopAt === undefined ? [] : [{ from: ids[loopAt], to: ids[loopAt], label: 'again' }]),
      ],
      frames: [{ id: 'f', label: 'Flow' }],
    },
    direction
  );
  const { nodes, edges } = snapshot;
  const rects = nodes.map(getNodeRect);
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  const frame = {
    id: 'f',
    label: 'Flow',
    position: { x: rects[0]!.x - 60, y: rects[0]!.y - 60 },
    width: right - rects[0]!.x + 700,
    height: bottom - rects[0]!.y + 700,
  } as FrameNode;
  const graph = { nodes, edges, frames: [frame] };
  const old = { width: frame.width, height: frame.height };
  applyLayoutResult(graph, await autoLayout(nodes, edges, graph.frames, { direction }));
  return { ...graph, frame, old };
};

// A chain that ends inside three nested frames
const nested = async (length: number, direction: Direction) => {
  const ids = Array.from({ length }, (_, i) => `s${i}`);
  const { snapshot } = await buildDrawing(
    {
      nodes: ids.map((id, i) => ({
        id,
        part: 'state-machine:state',
        label: id,
        parent: ['outer', 'middle', 'inner'][Math.min(i, 2)],
      })),
      edges: ids.slice(1).map((to, i) => ({ from: ids[i]!, to })),
      frames: [
        { id: 'outer', label: 'Outer' },
        { id: 'middle', label: 'Middle', parent: 'outer' },
        { id: 'inner', label: 'Inner', parent: 'middle' },
      ],
    },
    direction
  );
  return snapshot;
};

describe('autoLayout', () => {
  it.each(['RIGHT', 'DOWN'] as const)(
    'keeps one line and the frame size when the drawing is readable in %s',
    async (direction) => {
      const { nodes, frame, old } = await chain(2, direction);
      const across = direction === 'RIGHT' ? 'y' : 'x';
      expect(new Set(nodes.map((n) => Math.round(n.position[across]))).size).toBe(1);
      expect(frame).toMatchObject(old);
    }
  );

  it.each(['RIGHT', 'DOWN'] as const)(
    'wraps a chain that is too long to read in %s',
    async (direction) => {
      const { nodes, edges, frame, old } = await chain(16, direction);
      const [across, along] =
        direction === 'RIGHT' ? (['y', 'width'] as const) : (['x', 'height'] as const);
      expect(new Set(nodes.map((n) => Math.round(n.position[across]))).size).toBeGreaterThan(1);
      expect(frame[along]).toBeLessThan(old[along]);
      expect(edges.every((e) => e.data.route)).toBe(true);
    }
  );

  it('wraps where one line passes instead of sending the lines of a branch around', async () => {
    const step = (id: string, kind: string) => ({ id, part: `flowchart:${kind}`, label: id });
    const { snapshot } = await buildDrawing(
      {
        nodes: [
          step('in', 'data'),
          ...['valid', 'id', 'name', 'address', 'generic', 'passed', 'owned'].map((id) =>
            step(id, 'decision')
          ),
          ...['update', 'insert', 'record'].map((id) => step(id, 'process')),
          ...['skip', 'none', 'stop', 'keep', 'replace'].map((id) => step(id, 'terminator')),
        ],
        edges: [
          ['in', 'valid'],
          ['valid', 'skip', 'No'],
          ['valid', 'id', 'Yes'],
          ['id', 'update', 'Yes'],
          ['id', 'name', 'No'],
          ['name', 'update', 'Yes'],
          ['name', 'address', 'No'],
          ['address', 'update', 'Yes'],
          ['address', 'generic', 'No'],
          ['generic', 'none', 'Yes'],
          ['generic', 'insert', 'No'],
          ['update', 'record'],
          ['insert', 'record'],
          ['record', 'passed'],
          ['passed', 'stop', 'No'],
          ['passed', 'owned', 'Yes'],
          ['owned', 'keep', 'Yes'],
          ['owned', 'replace', 'No'],
        ].map(([from, to, label]) => ({ from: from!, to: to!, label })),
      },
      'DOWN'
    );
    const y = (id: string) => snapshot.nodes.find((n) => n.id === id)!.position.y;
    const label = (id: string) => snapshot.nodes.find((n) => n.id === id)!.data.label;
    const up = snapshot.edges
      .filter((e) => y(e.target) < y(e.source))
      .map((e) => `${label(e.source)} > ${label(e.target)}`);
    expect(up).toEqual(['record > passed']);
  });

  it.each(['RIGHT', 'DOWN'] as const)(
    'packs nested frames closer only when they are too small to read in %s',
    async (direction) => {
      const [flow, size] =
        direction === 'RIGHT' ? (['x', 'width'] as const) : (['y', 'height'] as const);
      const gap = async (length: number) => {
        const [a, b] = (await nested(length, direction)).nodes.slice(-2).map(getNodeRect);
        return b![flow] - a![flow] - a![size];
      };
      const [short, long] = [await gap(4), await gap(10)];
      expect(short).toBe(100);
      expect(long).toBeLessThan(short);
      // Room for an arrowhead
      expect(long).toBeGreaterThanOrEqual(40);
    }
  );

  it.each(['RIGHT', 'DOWN'] as const)(
    'leaves no more space around a label than an unlabeled line takes in %s',
    async (direction) => {
      const [flow, size] =
        direction === 'RIGHT' ? (['x', 'width'] as const) : (['y', 'height'] as const);
      const gap = ([a, b]: GraphNode[]) => {
        const [from, to] = [getNodeRect(a!), getNodeRect(b!)];
        return to[flow] - from[flow] - from[size];
      };
      const plain = gap((await nested(4, direction)).nodes.slice(-2));
      const labeled = gap((await chain(2, direction)).nodes);
      expect(labeled - edgeLabelSize('next')[size]).toBeLessThanOrEqual(plain);
    }
  );

  it('keeps a line without a label longer than the space beside a label', async () => {
    const part = 'data-flow:process';
    const { snapshot } = await buildDrawing(
      {
        nodes: ['a', 'b', 'c'].map((id) => ({ id, part, label: id })),
        edges: [
          { from: 'a', to: 'b', label: 'next' },
          { from: 'b', to: 'c' },
        ],
      },
      'RIGHT'
    );
    const [a, b, c] = snapshot.nodes.map((n) => n.position.x);
    const width = getNodeRect(snapshot.nodes[0]!).width;
    const besideLabel = (b! - a! - width - edgeLabelSize('next').width) / 2;
    expect(c! - b! - width).toBeGreaterThanOrEqual(besideLabel);
    // Room for the arrowhead and a visible line
    expect(c! - b! - width).toBeGreaterThan(40);
  });

  it('makes room for reason text only where it would run into something', async () => {
    const draw = async (reason?: string) => {
      const part = 'data-flow:process';
      const { snapshot } = await buildDrawing(
        {
          nodes: ['a', 'b'].map((id) => ({ id, part, label: id, parent: 'f', data: { reason } })),
          edges: [{ from: 'a', to: 'b', label: 'next' }],
          frames: [{ id: 'f', label: 'Flow' }],
        },
        'RIGHT'
      );
      return snapshot;
    };
    const plain = await draw();
    const explained = await draw('Why\nThe text under a part is wider than the part itself.');
    const [a, b] = explained.nodes;
    const gap = ({ nodes }: typeof plain) => nodes[1]!.position.x - nodes[0]!.position.x;
    expect(gap(explained)).toBe(gap(plain));
    expect(rectsIntersect(reasonRect(a!)!, reasonRect(b!)!)).toBe(false);
    // The last part has only the frame border beside it.
    expect(rectContains(getFrameRect(explained.frames![0]!), reasonRect(b!)!)).toBe(true);
  });

  it.each(['RIGHT', 'DOWN'] as const)(
    'keeps the names of packed nested frames inside the frame around them in %s',
    async (direction) => {
      const [outer, middle, inner] = (await nested(10, direction)).frames!.map(getFrameRect);
      // A frame name is drawn in the 28px above the border.
      expect(middle!.y - 28).toBeGreaterThan(outer!.y);
      expect(inner!.y - 28).toBeGreaterThan(middle!.y);
    }
  );

  it.each([
    ['one line', 'RIGHT', 3],
    ['one line', 'DOWN', 3],
    ['wrapped lines', 'RIGHT', 16],
    ['wrapped lines', 'DOWN', 16],
  ] as const)('keeps %s off a self-loop in %s', async (_, direction, length) => {
    const { nodes, edges } = await chain(length, direction, 1);
    const loopEdge = edges.find((e) => e.source === e.target)!;
    const loop = loopRect(loopEdge, getNodeRect(nodes[1]!));
    expect(loopEdge.targetHandle).toBe(loopEdge.sourceHandle);
    const hits = edges
      .filter((e) => e !== loopEdge)
      .filter((e) =>
        e.data.route!.points.slice(1).some((p, i) => {
          const q = e.data.route!.points[i]!;
          return rectsIntersect(loop, {
            x: Math.min(p.x, q.x),
            y: Math.min(p.y, q.y),
            width: Math.abs(p.x - q.x),
            height: Math.abs(p.y - q.y),
          });
        })
      );
    expect(hits).toEqual([]);
    expect(nodes.filter((n) => rectsIntersect(loop, getNodeRect(n)))).toEqual([]);
  });
});

describe('recommendDirection', () => {
  const fan = async (width: number) => {
    const ids = Array.from({ length: width }, (_, i) => `t${i}`);
    const { snapshot } = await buildDrawing(
      {
        nodes: ['root', ...ids].map((id) => ({ id, part: 'state-machine:state', label: id })),
        edges: ids.map((to) => ({ from: 'root', to })),
      },
      'DOWN'
    );
    return snapshot;
  };

  it('suggests the other direction only when it is clearly easier to read', async () => {
    // Side by side, 8 parts are far wider than a stack of 8.
    const { nodes, edges } = await fan(8);
    expect(await recommendDirection(nodes, edges, [], 'DOWN')).toBe('RIGHT');
    expect(await recommendDirection(nodes, edges, [], 'RIGHT')).toBeNull();
  });

  it('suggests nothing for a drawing that fits either way', async () => {
    const { nodes, edges } = await fan(2);
    expect(await recommendDirection(nodes, edges, [], 'DOWN')).toBeNull();
    expect(await recommendDirection(nodes, edges, [], 'RIGHT')).toBeNull();
  });
});
