import type { FrameNode } from '@/types/playground';

import { applyLayoutResult, autoLayout, loopRect } from '../layout';
import { buildDrawing } from '../mcp/diagram';
import { getNodeRect, rectsIntersect } from '../geometry';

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
  for (const e of edges.filter((e) => e.source === e.target)) e.sourceHandle = 'bottom';
  const graph = { nodes, edges, frames: [frame] };
  const old = { width: frame.width, height: frame.height };
  applyLayoutResult(graph, await autoLayout(nodes, edges, graph.frames, { direction }));
  return { ...graph, frame, old };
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

  it('keeps wrapped lines out of a self-loop', async () => {
    const { nodes, edges } = await chain(16, 'RIGHT', 5);
    const loop = loopRect(edges.find((e) => e.source === e.target)!, getNodeRect(nodes[5]!));
    const hits = edges
      .filter((e) => e.source !== e.target)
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
  });
});
