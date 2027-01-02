import type { EdgeRoute, FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import {
  applyLayoutResult,
  autoLayout,
  loopRect,
  READABLE_ZOOM,
  reasonRect,
  recommendDirection,
} from '../layout';
import {
  arcBackEdges,
  crossingCount,
  goesAround,
  labelRect,
  shortcut,
  LINE_ROOM,
} from '../backEdges';
import { edgeLabelSize } from '../edgePath';
import { findRoute } from '../findRoute';
import { drawStraight, rerouteLines } from '../reroute';
import { buildDrawing } from '../mcp/diagram';
import {
  boundsOf,
  FRAME_TITLE_HEIGHT,
  getFrameRect,
  getNodeRect,
  inflate,
  rectContains,
  rectsIntersect,
  type Rect,
} from '../geometry';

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

const WHY = 'Why\nIt opens a trial run, because later steps read its result.';

const task = (id: string, parent?: string, reason?: string) => ({
  id,
  part: 'flowchart:process',
  label: id,
  description: 'What it does',
  parent,
  data: { reason },
});

// A chain that runs through one frame after another. `sizes` has the number of steps in each.
const stages = async (sizes: number[], direction: Direction, explained?: number) => {
  const parents = sizes.flatMap((size, i) => Array<string>(size).fill(`f${i}`));
  const { snapshot } = await buildDrawing(
    {
      nodes: parents.map((f, i) => task(`s${i}`, f, i === explained ? WHY : undefined)),
      edges: parents.slice(1).map((_, i) => ({ from: `s${i}`, to: `s${i + 1}` })),
      frames: sizes.map((_, i) => ({ id: `f${i}`, label: `Stage ${i + 1}` })),
    },
    direction
  );
  return snapshot;
};

// Two stages and a repair step. The decision in the second stage sends work there and gets it back.
const review = async (before: number, direction: Direction) => {
  const pack = Array.from({ length: before }, (_, i) => `pack${i}`);
  const last = pack[before - 1]!;
  const ship = ['load', 'drive', 'report'];
  const { snapshot } = await buildDrawing(
    {
      nodes: [
        ...pack.map((id, i) => task(id, 'packing', i === before - 2 ? WHY : undefined)),
        task('inspect', 'shipping'),
        { id: 'passed', part: 'flowchart:decision', label: 'passed', parent: 'shipping' },
        ...ship.map((id) => task(id, 'shipping')),
        task('fix', 'repair'),
      ],
      edges: [
        ...pack.slice(1).map((to, i) => ({ from: pack[i]!, to })),
        { from: last, to: 'inspect', label: 'every parcel is packed' },
        { from: 'inspect', to: 'passed' },
        { from: 'passed', to: 'load', label: 'yes' },
        { from: 'load', to: 'drive' },
        { from: 'drive', to: 'report' },
        { from: last, to: 'fix', label: 'a parcel is missing' },
        { from: 'passed', to: 'fix', label: 'no' },
        { from: 'fix', to: 'passed', label: 'ready to check again' },
      ],
      frames: ['packing', 'shipping', 'repair'].map((id) => ({ id, label: id })),
    },
    direction
  );
  return snapshot;
};

// Steps such as `ask?@f1!`: a decision in frame f1 with a reason. Lines such as `ask>pack:no`.
const flowchart = async (steps: string, links: string, direction: Direction) => {
  const parts = steps.split(' ').map((step) => /^(\w+)(\?)?(?:@(\w+))?(!)?$/.exec(step)!);
  const frames = [...new Set(parts.flatMap(([, , , frame]) => frame ?? []))];
  const { snapshot } = await buildDrawing(
    {
      nodes: parts.map(([, id, asks, parent, explained]) =>
        asks
          ? { id, part: 'flowchart:decision', label: id, parent }
          : task(id!, parent, explained && WHY)
      ),
      edges: links.split(', ').map((link) => {
        const [, from, to, label] = /^(\w+)>(\w+)(?::(.+))?$/.exec(link)!;
        return { from, to, label };
      }),
      frames: frames.map((id) => ({ id, label: 'Stage 1' })),
    },
    direction
  );
  return snapshot;
};

const boxesOn = (points: { x: number; y: number }[]) =>
  points
    .slice(1)
    .map((p, i) => boundsOf([points[i]!, p].map((q) => ({ ...q, width: 0, height: 0 }))));
const lengthOf = (points: { x: number; y: number }[]) =>
  boxesOn(points).reduce((sum, { width, height }) => sum + width + height, 0);

type Line = { x: number; y: number }[];
const isAcross = (r: Rect) => r.height < 1;

// Smallest distance between parts of two lines that run beside each other. The first and the last
// part of a line are left out, because they stay where the line meets its node.
const gapBetween = (a: Line, b: Line) => {
  const inner = (points: Line) => boxesOn(points).slice(1, -1);
  const gaps = inner(a).flatMap((p) =>
    inner(b).flatMap((q) => {
      if (isAcross(p) !== isAcross(q)) return [];
      const [along, size, across] = isAcross(p)
        ? (['x', 'width', 'y'] as const)
        : (['y', 'height', 'x'] as const);
      const isBeside = p[along] < q[along] + q[size] && q[along] < p[along] + p[size];
      return isBeside ? [Math.abs(p[across] - q[across])] : [];
    })
  );
  return Math.min(...gaps);
};

// Steps of less than 20 px in the middle of a line
const smallSteps = (points: Line) =>
  boxesOn(points)
    .slice(1, -1)
    .filter((part) => part.width + part.height < 20);

const lineBoxes = ({ data }: GraphEdge) => boxesOn(data.route!.points);
const routeLength = ({ data }: GraphEdge) => lengthOf(data.route!.points);

// Lines that run far around instead of straight to their end
const detours = (edges: GraphEdge[]) =>
  edges.filter((e) => {
    const points = e.data.route!.points;
    return routeLength(e) > lengthOf([points[0]!, points.at(-1)!]) * 1.5 + 200;
  });

// Parts that a line passes through, other than the ones it joins
const partsHit = (nodes: GraphNode[], edges: GraphEdge[], room = 0) =>
  edges.flatMap((e) =>
    nodes.filter(
      (n) =>
        n.id !== e.source &&
        n.id !== e.target &&
        lineBoxes(e).some((part) => rectsIntersect(part, inflate(getNodeRect(n), room)))
    )
  );

// Line ends less than 10 px apart. Lines may share a corner of a decision.
const tightEnds = (edges: GraphEdge[]) => {
  const ends = edges.flatMap((e) => [e.data.route!.points[0]!, e.data.route!.points.at(-1)!]);
  return ends.flatMap((a, i) =>
    ends.slice(i + 1).filter((b) => lengthOf([a, b]) > 0.01 && lengthOf([a, b]) < 9.99)
  );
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

  it.each(['RIGHT', 'DOWN'] as const)(
    'draws the step that a loop is entered at before the step that leads back in %s',
    async (direction) => {
      const { nodes } = await flowchart(
        'long notes draft show',
        'long>notes, long>draft, draft>show, show>draft:again, show>notes',
        direction
      );
      const along = direction === 'RIGHT' ? 'x' : 'y';
      const at = (label: string) => nodes.find((n) => n.data.label === label)!.position[along];
      expect(at('draft')).toBeLessThan(at('show'));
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

  it.each(['RIGHT', 'DOWN'] as const)(
    'leaves a line as the layout drew it in a flow that does not wrap in %s',
    async (direction) => {
      const { nodes, edges } = await flowchart(
        'start check? pack ship fix',
        'start>check, check>pack:yes, pack>ship, check>ship:no, ship>fix',
        direction
      );
      const line = edges[3]!;
      const others = edges.filter((e) => e !== line).map((e) => e.data.route!.points);
      const short = shortcut(line.data.route!.points, {
        avoid: nodes.map(getNodeRect),
        others,
        borders: [],
        label: labelRect(line.data.route!, line.data.label!),
      });
      // A shorter way is there, and it was not taken.
      expect(routeLength(line)).toBeGreaterThan(lengthOf(short));
    }
  );

  it.each([
    ['RIGHT', 'n2 n3?@f1 n4?@f1', 'n2>n3, n4>n3:not yet ready, n4>n2'],
    ['DOWN', 'n2 n3?@f1 n4?@f1', 'n2>n3, n4>n3:not yet ready, n4>n2'],
    ['RIGHT', 'n1? n3@f1 n5@f1', 'n3>n5, n1>n3:not yet ready, n3>n1'],
    ['DOWN', 'n1? n2? n5', 'n1>n2:yes, n2>n1:no'],
    // The lines beside it leave no room for a way out of the usual sides.
    ['RIGHT', 'n0 n1@f0 n3@f0 n4@f0 n5@f0', 'n0>n1, n3>n4, n4>n5:no, n4>n0, n4>n3'],
    ['DOWN', 'n4 n5!', 'n4>n5, n5>n4'],
    ['DOWN', 'n0 n1@f0 n3 n4@f0', 'n0>n1, n3>n4, n4>n0, n4>n3'],
    // The only short way runs closer than 14 px to a part.
    [
      'RIGHT',
      'n0@f0 n1 n2@f0 n3@f1 n4@f1',
      'n0>n4:retry later, n0>n3, n4>n2, n4>n3, n2>n3:not yet ready, n3>n0:send the parcel',
    ],
    // The only short way runs between two lines that have to move apart.
    [
      'RIGHT',
      'n0@f0 n1@f0 n2@f1 n3@f1',
      'n2>n1:not yet ready, n3>n1:send the parcel, n2>n0, n1>n0, n1>n2, ' +
        'n3>n2:send the parcel, n2>n3:not yet ready',
    ],
    [
      'DOWN',
      'n0@f0 n1@f0 n2@f1 n3@f1 n4@f1',
      'n4>n2:not yet ready, n2>n3:send the parcel, n3>n4:not yet ready, ' +
        'n3>n1:send the parcel, n3>n2:retry later',
    ],
  ] as const)(
    'sends no line around a flow that does not wrap in %s, %s',
    async (direction, steps, links) => {
      const { nodes, edges } = await flowchart(steps, links, direction);
      expect(detours(edges).map((e) => e.data.label)).toEqual([]);
      expect(partsHit(nodes, edges).map((n) => n.data.label)).toEqual([]);
      expect(tightEnds(edges)).toEqual([]);
    }
  );

  it.each([
    ['n0! n1@f0 n2@f1 n3@f1', 'n0>n1, n1>n2, n2>n3, n2>n0'],
    [
      'n1?@f0 n2?@f0 n3@f1 n4? n5@f1 n6 n8',
      'n2>n3:retry later, n3>n4, n4>n5:every step is done, n1>n8:no',
    ],
  ])('leaves a part in line with the way past its neighbor, %s', async (steps, links) => {
    const { edges } = await flowchart(steps, links, 'DOWN');
    expect(edges.flatMap((e) => smallSteps(e.data.route!.points))).toEqual([]);
  });

  // Without the rule for it, each of these gets a step under 20 px in the middle of a line.
  it.each([
    [
      'n0 n1@f0 n2@f0 n3 n4@f0 n5@f1',
      'n4>n2, n3>n5:send the parcel, n1>n4, n5>n1:not yet ready, n4>n5, n4>n0:retry later',
    ],
    [
      'n0 n1 n2 n3@f0 n4@f1',
      'n1>n4:retry later, n0>n3, n4>n2, n2>n1:retry later, n3>n0, n4>n0, n2>n0',
    ],
    [
      'n0 n1 n2@f1 n3@f1 n4@f1',
      'n0>n4:send the parcel, n2>n0:retry later, n1>n2:send the parcel, n1>n0:retry later, ' +
        'n0>n2:not yet ready, n2>n1:send the parcel, n4>n3:send the parcel',
    ],
    ['n0@f0 n1@f0 n2@f1 n3@f1', 'n1>n2:send the parcel, n3>n2, n2>n3, n3>n0:every step is done'],
    // Another line was in the way of the step before that one took a new way.
    ['n0@f0 n1@f0 n2@f1 n3@f1!', 'n1>n2, n2>n3, n0>n1, n1>n0, n0>n3'],
  ])('leaves no small step when it shortens a line, %s', async (steps, links) => {
    const { edges } = await flowchart(steps, links, 'RIGHT');
    expect(edges.flatMap((e) => smallSteps(e.data.route!.points))).toEqual([]);
  });

  // Without the rules for it, a line in each of these comes within 14 px of a part.
  it.each([
    [
      'RIGHT',
      'n0@f0 n1 n2@f0 n3@f1 n4@f1',
      'n3>n4:retry later, n2>n3, n1>n0:not yet ready, n4>n2, n1>n4:retry later, n4>n0, ' +
        'n2>n0, n0>n4:retry later',
    ],
    ['RIGHT', 'n2@f0 n3@f0 n4 n12?@f1 n14@f1', 'n2>n3, n4>n14, n12>n3:no, n2>n4'],
    ['DOWN', 'n0@f0 n1@f0! n2 n5?', 'n0>n1, n0>n2, n5>n2:send back'],
    ['DOWN', 'n0@f0 n1?@f0 n2@f1 n3@f1', 'n2>n3, n1>n2, n0>n1, n2>n1:no, n1>n0'],
    ['DOWN', 'n0? n1 n2? n3?', 'n1>n2, n2>n3:no, n2>n0:send the parcel, n0>n2, n0>n1:retry later'],
    ['DOWN', 'n0 n1 n2! n3? n4?', 'n2>n3, n1>n2, n4>n1:send the parcel, n1>n4:no, n2>n4, n0>n3'],
    [
      'RIGHT',
      'n0 n1@f0 n2 n3@f0',
      'n1>n3:no, n0>n2:every step is done, n0>n1, n2>n0, n0>n3:retry later, n2>n3',
    ],
    [
      'RIGHT',
      'n0?@f0 n1@f0! n2@f0 n3 n4@f0 n5@f0',
      'n3>n4, n5>n0:every step is done, n2>n3, n3>n0:no, n0>n1:every step is done, n1>n2, ' +
        'n1>n3, n3>n1',
    ],
    ['DOWN', 'n0@f0 n1@f0 n2@f0 n3@f1! n4@f1', 'n3>n4, n0>n1, n3>n1, n2>n0, n2>n4:no, n4>n0'],
  ] as const)(
    'brings no line close to a part when it shortens it in %s, %s',
    async (direction, steps, links) => {
      const { nodes, edges } = await flowchart(steps, links, direction);
      expect(partsHit(nodes, edges, 13.9).map((n) => n.data.label)).toEqual([]);
    }
  );

  it.each([
    [
      'n0@f0 n1@f0 n2?@f0 n3@f1 n4@f1 n5@f1',
      'n4>n5:send the parcel, n2>n5, n2>n4:every step is done, n5>n0:send the parcel, n1>n2, ' +
        'n3>n4',
    ],
    [
      'n0 n1?@f0 n2?@f0 n3@f0 n4@f0!',
      'n4>n2, n0>n4:every step is done, n0>n1, n2>n0:no, n2>n3:no, n1>n2:no, n3>n4, n1>n0',
    ],
  ])('leaves room for the arrowhead when it shortens a line, %s', async (steps, links) => {
    const { edges } = await flowchart(steps, links, 'DOWN');
    const ends = edges.flatMap((e) => [lineBoxes(e)[0]!, lineBoxes(e).at(-1)!]);
    expect(Math.min(...ends.map((r) => r.width + r.height))).toBeGreaterThanOrEqual(14);
  });

  it.each([
    // The shorter way has no clear spot for the label.
    ['n0@f0 n1?@f0 n2@f1! n3@f1', 'n0>n1:no, n1>n2:retry later, n2>n3, n2>n0'],
    // The nearest spot on the shorter way is outside of the drawing.
    ['n0? n1? n2? n3', 'n2>n1, n0>n1, n2>n0:send the parcel, n1>n2:no'],
  ])('keeps a label at its line and in the drawing, %s', async (steps, links) => {
    const { nodes, edges } = await flowchart(steps, links, 'DOWN');
    const drawn = boundsOf([...nodes.map(getNodeRect), ...edges.flatMap(lineBoxes)]);
    for (const e of edges.filter((edge) => edge.data.label)) {
      const label = labelRect(e.data.route!, e.data.label!)!;
      const isBeside = lineBoxes(e).some((part) => rectsIntersect(inflate(part, 8), label));
      expect([e.data.label, isBeside, rectContains(drawn, label)]).toEqual([
        e.data.label,
        true,
        true,
      ]);
    }
  });

  it('gives a line that takes a new way room beside the others', async () => {
    const { edges } = await flowchart(
      'n0@f0 n1@f0 n2@f0 n3@f1 n4?@f1 n6?',
      'n0>n1, n1>n2:every step is done, n1>n3, n1>n4:no, n4>n6:send back, n6>n2:not yet ready',
      'RIGHT'
    );
    const lines = edges.map((e) => e.data.route!.points);
    const gaps = lines.flatMap((a, i) => lines.slice(i + 1).map((b) => gapBetween(a, b)));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(LINE_ROOM);
  });

  it('moves two lines apart that run too close, even if one comes closer to a part', async () => {
    const { edges } = await flowchart(
      'n0?@f0 n1 n2?@f0 n3?@f0 n4?@f0',
      'n3>n4, n4>n2, n1>n2:every step is done, n0>n1, n2>n3:every step is done, n2>n1, ' +
        'n1>n3:every step is done',
      'RIGHT'
    );
    const lines = edges.map((e) => e.data.route!.points);
    const gaps = lines.flatMap((a, i) => lines.slice(i + 1).map((b) => gapBetween(a, b)));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(14);
  });

  it.each([
    ['RIGHT', 'n1 n2 n3@f1 n4 n5@f1', 'n2>n3, n3>n4, n4>n5, n1>n4'],
    [
      'DOWN',
      'n0@f0 n1@f0 n2@f0 n3@f0 n4?@f1 n5?@f1 n6@f1 n7@f1',
      'n0>n1, n1>n2, n2>n3, n3>n4, n4>n5:yes, n5>n6:approved, n6>n7, n4>n3:medium, ' +
        'n5>n2:large, n5>n1:no',
    ],
    ['RIGHT', 'n0 n1 n2 n3@f3 n4', 'n0>n1, n1>n2, n2>n3, n3>n4, n0>n4'],
    ['RIGHT', 'n2? n3@f1 n5?@f1 n6 n7', 'n2>n3:no, n5>n6:no, n2>n6:not yet ready, n5>n7:no'],
  ] as const)(
    'takes a line beside a frame name instead of through it in %s',
    async (direction, steps, links) => {
      const { edges, frames } = await flowchart(steps, links, direction);
      const names = frames!.map(getFrameRect).map((r) => ({
        x: r.x,
        y: r.y - FRAME_TITLE_HEIGHT,
        width: 60,
        height: FRAME_TITLE_HEIGHT,
      }));
      const hits = edges.filter((e) =>
        lineBoxes(e).some((part) => names.some((name) => rectsIntersect(part, name)))
      );
      expect(hits.map((e) => [e.source, e.target])).toEqual([]);
    }
  );

  describe('a document', () => {
    // Three steps in a row, and a document at the second or at the first
    const withDocument = async (direction: Direction, link: { from: string; to: string }) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            ...['a', 'b', 'c'].map((id) => task(id)),
            { id: 'doc', part: 'flowchart:data', label: 'doc' },
          ],
          edges: [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'c' },
            { ...link, label: 'basis' },
          ],
        },
        direction
      );
      const rect = (id: string) => getNodeRect(snapshot.nodes.find((n) => n.data.label === id)!);
      const line = snapshot.edges.find((e) => e.data.label === 'basis')!.data.route!.points;
      return { rect, line };
    };
    const middle = (r: Rect, axis: 'x' | 'y') => r[axis] + (axis === 'x' ? r.width : r.height) / 2;

    it.each([
      ['RIGHT', 'reads', { from: 'doc', to: 'b' }],
      ['RIGHT', 'writes', { from: 'b', to: 'doc' }],
      ['DOWN', 'reads', { from: 'doc', to: 'b' }],
      ['DOWN', 'writes', { from: 'b', to: 'doc' }],
    ] as const)(
      'sits beside the step in %s when one step on the path %s it',
      async (direction, _, link) => {
        const { rect, line } = await withDocument(direction, link);
        const flow = direction === 'RIGHT' ? 'x' : 'y';
        expect(middle(rect('doc'), flow)).toBeCloseTo(middle(rect('b'), flow));
        expect(line).toHaveLength(2);
      }
    );

    it.each(['RIGHT', 'DOWN'] as const)(
      'stays on the path in %s when the flow starts at it',
      async (direction) => {
        const { rect } = await withDocument(direction, { from: 'doc', to: 'a' });
        const [flow, size] =
          direction === 'RIGHT' ? (['x', 'width'] as const) : (['y', 'height'] as const);
        expect(rect('doc')[flow] + rect('doc')[size]).toBeLessThanOrEqual(rect('a')[flow]);
      }
    );
  });

  describe('a wrapped flow', () => {
    it.each([
      ['RIGHT', [2, 3, 3], 0, ['bottom', 'top']],
      ['DOWN', [6, 1, 3], 5, ['right', 'left']],
    ] as const)(
      'joins two steps that sit side by side across the flow directly in %s',
      async (direction, sizes, at, sides) => {
        const { nodes, edges } = await stages([...sizes], direction);
        const [flow, size] =
          direction === 'RIGHT' ? (['x', 'width'] as const) : (['y', 'height'] as const);
        const [from, to] = nodes.slice(at, at + 2).map(getNodeRect);
        // Without this the pair would not be side by side.
        expect(Math.abs(to![flow] - from![flow])).toBeLessThan(from![size]);
        const edge = edges[at]!;
        expect([edge.sourceHandle, edge.targetHandle]).toEqual(sides);
        expect(rectContains(boundsOf([from!, to!]), boundsOf(lineBoxes(edge)))).toBe(true);
      }
    );

    it.each([
      ['RIGHT', [2, 3, 3]],
      ['DOWN', [2, 1, 5]],
    ] as const)(
      'never takes a line behind its start when the next step is ahead in %s',
      async (direction, sizes) => {
        const { nodes, edges } = await stages([...sizes], direction);
        const [flow, size] =
          direction === 'RIGHT' ? (['x', 'width'] as const) : (['y', 'height'] as const);
        const [from, to] = nodes.slice(1, 3).map(getNodeRect);
        expect(to![flow]).toBeGreaterThanOrEqual(from![flow] + from![size]);
        expect(boundsOf(lineBoxes(edges[1]!))[flow]).toBeGreaterThanOrEqual(from![flow]);
      }
    );

    it.each([
      ['RIGHT', 2, () => review(4, 'RIGHT')],
      ['DOWN', 5, () => stages([6, 1, 3], 'DOWN', 5)],
    ] as const)('takes a line around reason text and no further in %s', async (_, at, draw) => {
      const { nodes, edges } = await draw();
      const reason = reasonRect(nodes[at]!)!;
      const parts = lineBoxes(edges[at]!);
      expect(parts.filter((part) => rectsIntersect(part, reason))).toEqual([]);
      const around = boundsOf([...nodes.slice(at, at + 2).map(getNodeRect), reason]);
      expect(rectContains(inflate(around, 40), boundsOf(parts))).toBe(true);
    });

    it.each([
      ['RIGHT', 4],
      ['DOWN', 6],
    ] as const)(
      'draws every line of a branch without a detour in %s',
      async (direction, before) => {
        const { nodes, edges } = await review(before, direction);
        expect(detours(edges).map((e) => e.data.label)).toEqual([]);
        expect(partsHit(nodes, edges).map((n) => n.data.label)).toEqual([]);
      }
    );

    it.each([
      [
        'n0@f0! n1?@f0 n2@f0 n3 n4@f0 n5@f0 n6@f0 n7@f0',
        'n0>n1, n1>n2:every step is done, n2>n4, n4>n5, n5>n6, n6>n7, n1>n3:no',
      ],
      [
        'n0@f0 n1@f0 n2@f0! n3?@f1 n4@f1 n6 n7@f2 n8@f2',
        'n0>n1, n1>n2, n2>n3, n3>n4:every step is done, n6>n7, n7>n8, n3>n8:no',
      ],
    ])('moves a reason aside that is in the way to the step below, %s', async (steps, links) => {
      const { nodes, edges } = await flowchart(steps, links, 'RIGHT');
      const noted = nodes.find((n) => n.data.reason)!;
      const rects = new Map(nodes.map((n) => [n.id, getNodeRect(n)]));
      const isBelow = (e: GraphEdge) => {
        const [a, b] = [rects.get(e.source)!, rects.get(e.target)!];
        return b.y > a.y + a.height && b.x < a.x + a.width && a.x < b.x + b.width;
      };
      const down = edges.filter((e) => e.source === noted.id && isBelow(e));
      expect(down.map((e) => e.data.route!.points.length)).toEqual([2]);
      const reason = reasonRect(noted)!;
      expect(edges.flatMap(lineBoxes).filter((part) => rectsIntersect(part, reason))).toEqual([]);
      expect([...rects.values()].filter((r) => rectsIntersect(r, reason))).toEqual([]);
    });

    it('leaves a reason where it is when a line runs on its other side', async () => {
      const { nodes, edges } = await flowchart(
        'n0 n5 n7 n8 n9! n10? n11 n12 n14 n15',
        'n0>n7, n7>n8, n8>n9, n9>n10:no, n10>n11:retry later, n11>n12, n9>n14, n12>n15, n10>n5',
        'RIGHT'
      );
      const reason = reasonRect(nodes.find((n) => n.data.reason)!)!;
      expect(edges.flatMap(lineBoxes).filter((part) => rectsIntersect(part, reason))).toEqual([]);
    });

    it.each([
      ['RIGHT', 4],
      ['DOWN', 6],
    ] as const)('gives lines that run side by side room in %s', async (direction, before) => {
      const { edges } = await review(before, direction);
      const close = edges.flatMap((a, i) =>
        edges
          .slice(i + 1)
          .filter((b) => gapBetween(a.data.route!.points, b.data.route!.points) < LINE_ROOM)
          .map((b) => [a.data.label, b.data.label])
      );
      expect(close).toEqual([]);
    });

    it.each([
      [
        'RIGHT',
        'n0 n1 n2 n3! n4 n5! n6 n7 n8 n9 n10 n11 n12 n13! n14',
        'n0>n1, n1>n2, n2>n3, n3>n4, n4>n5, n5>n6, n6>n7, n7>n8:data is ready, n8>n9, n9>n10, ' +
          'n10>n11, n11>n12, n12>n13, n13>n14, n5>n0:try again',
      ],
      [
        'DOWN',
        'n0! n1 n2? n3 n4@f0 n5@f0 n6@f0 n7@f0 n8@f0! n9@f0',
        'n0>n1, n1>n2, n2>n3:yes, n2>n5:no, n3>n4, n4>n5, n5>n6, n6>n7, n7>n8, n8>n9',
      ],
    ] as const)(
      'draws no small step with nothing beside it in %s',
      async (direction, steps, links) => {
        const { edges } = await flowchart(steps, links, direction);
        expect(edges.flatMap((e) => smallSteps(e.data.route!.points))).toEqual([]);
      }
    );

    it('keeps the flow in one row when wrapping would send a line far around', async () => {
      const { edges } = await flowchart(
        'a0@a a1@a! a2?@a b0@b! b1@b b2@b c0@c c1@c! c2@c d0@d! d1@d',
        'a0>a1, a1>a2:go on, a2>b0:long, a2>b2:short, b0>b1, b0>c0, b2>c0, c0>c1, ' +
          'c1>c0:again, c1>b1:card, c1>c2:as is, c2>d0, d0>d1',
        'RIGHT'
      );
      expect(edges.filter((e) => goesAround(e.data.route!.points)).map((e) => e.id)).toEqual([]);
    });

    it('keeps the flow in one row when wrapping would add bends for little gain', async () => {
      const { nodes } = await review(6, 'DOWN');
      const at = (id: string) => getNodeRect(nodes.find((n) => n.data.label === id)!).y;
      const path = ['pack0', 'pack5', 'inspect', 'passed', 'load', 'report'].map(at);
      expect(path).toEqual([...path].sort((a, b) => a - b));
    });

    it('keeps the flow in one row when wrapping would leave the text too small', async () => {
      const { nodes } = await flowchart(
        'a0@a a1@a! a2@a! a3?@a b0@b! b1@b b2@b! c0@c c1@c! c2@c! c3@c',
        'a0>a1, a1>a2, a2>a3:go on, a3>b0:long, a3>b2:short, b0>b1, b0>c0, b2>c0, c0>c1, ' +
          'c1>c0:again, c1>b1:card, c1>c2:as is, c2>c3',
        'RIGHT'
      );
      const at = (id: string) => getNodeRect(nodes.find((n) => n.data.label === id)!).x;
      const path = ['a0', 'a1', 'a2', 'a3', 'b0', 'c0', 'c1', 'c2', 'c3'].map(at);
      expect(path).toEqual([...path].sort((a, b) => a - b));
    });

    it('still wraps when a shorter line removes a crossing from the unwrapped flow', async () => {
      const { nodes, frames } = await flowchart(
        'n6@f0 n7@f0 n8@f1 n9 n10@f1 n11?@f1 n12@f1 n13@f1 n14@f1',
        'n6>n7, n7>n8, n8>n9:retry later, n9>n10:every step is done, n10>n11:retry later, ' +
          'n11>n12, n12>n13, n13>n14, n11>n6',
        'RIGHT'
      );
      const { width, height } = boundsOf([
        ...nodes.map(getNodeRect),
        ...(frames ?? []).map(getFrameRect),
      ]);
      expect(Math.min(1200 / width, 700 / height)).toBeGreaterThan(READABLE_ZOOM);
    });

    it('does not settle for smaller text because shorter lines cross less', async () => {
      const { nodes } = await flowchart(
        'n0 n1 n2! n3 n4 n5 n6 n7 n8 n9 n10? n11 n12 n13 n14',
        'n0>n1, n1>n2, n2>n3, n3>n4, n4>n5, n5>n6, n6>n7, n7>n8, n8>n9, n9>n10, n10>n11, ' +
          'n11>n12, n12>n13, n13>n14, n10>n12, n10>n13',
        'DOWN'
      );
      const { width, height } = boundsOf(nodes.map(getNodeRect));
      expect(Math.min(1200 / width, 700 / height)).toBeGreaterThan(1);
    });

    it.each([
      [
        'n2? n3? n4? n5 n6 n7 n8 n9 n10',
        'n2>n3, n3>n4, n4>n5, n5>n6, n6>n7, n7>n8, n8>n9, n9>n10, n3>n10:not yet ready',
      ],
      [
        'n6 n7 n8? n9 n10 n11 n12 n13 n14 n15',
        'n6>n7, n7>n8, n8>n9, n9>n10, n10>n11, n11>n12, n12>n13, n13>n14, n14>n15, n8>n14:send back',
      ],
      [
        'n3? n4 n5 n8 n9 n10 n11? n12 n13 n14 n15!',
        'n3>n4, n4>n5, n5>n8, n8>n9, n9>n10, n9>n11, n11>n12:no, n12>n13:retry later, n13>n14, ' +
          'n14>n15:no, n3>n9:not yet ready',
      ],
      [
        'n4 n5 n6? n7 n8 n9 n10 n11 n12 n13 n14',
        'n4>n5, n5>n6, n6>n7:small, n7>n8, n8>n9, n9>n10, n10>n11, n11>n12, n12>n13, ' +
          'n6>n10:send back, n6>n14:medium',
      ],
      [
        'n3 n4 n5? n6 n7 n8 n9 n10 n11 n12',
        'n3>n4, n4>n5, n5>n6:small, n6>n7, n7>n8, n8>n9, n9>n10, n10>n11, n11>n12, ' +
          'n5>n12:medium, n5>n10:send back',
      ],
      [
        'n0@f0 n1@f0 n2@f0 n3?@f0 n4?@f0 n5 n6@f1 n7 n11@f1 n12 n13@f2 n15@f2 n16@f2',
        'n0>n1, n1>n2, n2>n3, n3>n4:yes, n4>n5, n5>n6, n11>n12, n12>n13, n15>n16, n4>n16, ' +
          'n4>n1, n3>n7:send back, n3>n15:no',
        'RIGHT',
      ],
    ] as [string, string, Direction?][])(
      'puts an answer where no line runs behind it, case %#',
      async (steps, links, direction = 'DOWN') => {
        const { nodes, edges } = await flowchart(steps, links, direction);
        for (const edge of edges.filter((e) => e.data.label)) {
          const rect = labelRect(edge.data.route!, edge.data.label!)!;
          const behind = [...edges.flatMap(lineBoxes), ...nodes.map(getNodeRect)];
          expect(behind.filter((b) => rectsIntersect(b, rect))).toEqual([]);
          expect(lineBoxes(edge).some((b) => rectsIntersect(inflate(b, 8), rect))).toBe(true);
        }
      }
    );

    it.each([
      ['RIGHT', 4],
      ['DOWN', 12],
    ] as const)(
      'keeps every label beside its own line and off the others in %s',
      async (direction, before) => {
        const { edges } = await review(before, direction);
        const labels = edges
          .filter((e) => e.data.label)
          .map((edge) => ({ edge, rect: labelRect(edge.data.route!, edge.data.label!)! }));
        expect(labels.map(({ edge }) => edge.data.label)).toEqual(
          expect.arrayContaining(['yes', 'no'])
        );
        for (const { edge, rect } of labels) {
          const near = lineBoxes(edge).some((part) => rectsIntersect(inflate(part, 8), rect));
          expect([edge.data.label, near]).toEqual([edge.data.label, true]);
          const covered = labels.filter((o) => o.edge !== edge && rectsIntersect(o.rect, rect));
          expect(covered.map((o) => o.edge.data.label)).toEqual([]);
          const through = edges.filter((e) => lineBoxes(e).some((p) => rectsIntersect(p, rect)));
          expect(through.map((e) => [edge.data.label, e.data.label])).toEqual([]);
          if (['yes', 'no'].includes(edge.data.label!)) continue;
          const [along, size] = ['top', 'bottom'].includes(edge.data.route!.label!.side!)
            ? (['x', 'width'] as const)
            : (['y', 'height'] as const);
          const holds = lineBoxes(edge).filter(
            (part) =>
              part[along] <= rect[along] && part[along] + part[size] >= rect[along] + rect[size]
          );
          expect([edge.data.label, holds.length > 0]).toEqual([edge.data.label, true]);
        }
      }
    );
  });
});

describe('shortcut', () => {
  // Leaves to the right, comes back past its start, and enters a part below.
  const line = [
    [0, 0],
    [500, 0],
    [500, 100],
    [-50, 100],
    [-50, 200],
    [100, 200],
  ];
  const short = 300;
  const cut = (transposed: boolean, around: Partial<Parameters<typeof shortcut>[1]>) => {
    const turn = <T extends { x: number; y: number }>(p: T): T =>
      transposed ? { ...p, x: p.y, y: p.x } : p;
    const turnRect = (r: Rect): Rect => ({
      ...turn(r),
      ...(transposed && { width: r.height, height: r.width }),
    });
    const { avoid = [], others = [], borders = [], label = null } = around;
    return shortcut(
      line.map(([x, y]) => turn({ x: x!, y: y! })),
      {
        avoid: avoid.map(turnRect),
        others: others.map((o) => o.map(turn)),
        borders: borders.map((o) => o.map(turn)),
        label: label && turnRect(label),
      }
    ).map(turn);
  };

  describe.each([
    ['across', false],
    ['down', true],
  ])('for a line that runs %s', (_, transposed) => {
    it('goes straight to the last part when nothing is in the way', () => {
      expect(lengthOf(cut(transposed, {}))).toBe(short);
    });

    it('passes beside a part that blocks the nearest join', () => {
      const part = { x: 0, y: 60, width: 40, height: 80 };
      const points = cut(transposed, { avoid: [part] });
      expect(lengthOf(points)).toBe(short);
      expect(boxesOn(points).filter((b) => rectsIntersect(b, part))).toEqual([]);
    });

    it('stays clear of a part that blocks every direct join', () => {
      const part = { x: -20, y: 60, width: 200, height: 20 };
      const points = cut(transposed, { avoid: [part] });
      expect(lengthOf(points)).toBeLessThan(lengthOf(line.map(([x, y]) => ({ x: x!, y: y! }))));
      expect(boxesOn(points).filter((b) => rectsIntersect(b, part))).toEqual([]);
    });

    it('does not cross a line that it did not cross before', () => {
      const other = [
        { x: -30, y: 50 },
        { x: 200, y: 50 },
      ];
      expect(crossingCount([cut(transposed, { others: [other] }), other])).toBe(0);
    });

    it('does not cross a line twice that it crossed once before', () => {
      const other = [
        { x: -30, y: 50 },
        { x: 200, y: 50 },
        { x: 200, y: 150 },
        { x: -30, y: 150 },
      ];
      const meets = boxesOn(cut(transposed, { others: [other] })).flatMap((part) =>
        boxesOn(other).filter((o) => rectsIntersect(part, o))
      );
      expect(meets.length).toBeLessThanOrEqual(1);
    });

    it('keeps the part of the line that its label sits beside', () => {
      const label = { x: 503, y: 40, width: 60, height: 18 };
      const near = boxesOn(cut(transposed, { label })).filter((b) =>
        rectsIntersect(inflate(b, 8), label)
      );
      expect(near).not.toEqual([]);
    });
  });
});

describe('arcBackEdges', () => {
  const line = (points: number[][]): Line => points.map(([x, y]) => ({ x: x!, y: y! }));

  // Lines that leave a part to the right and enter another from the left. With `down` the drawing is
  // turned, so they run from top to bottom.
  const draw = (
    lines: Line[],
    {
      blocked = [] as Rect[],
      text = '',
      label = {},
      shorten = true,
      wrapped = true,
      down = false,
    } = {}
  ) => {
    const flip = <T extends { x: number; y: number }>(p: T): T =>
      down ? { ...p, x: p.y, y: p.x } : p;
    const flipRect = (r: Rect): Rect =>
      down ? { ...flip(r), width: r.height, height: r.width } : r;
    const routes: Record<string, EdgeRoute> = {};
    const handles: Parameters<typeof arcBackEdges>[2] = {};
    const turns = lines.map((points, id) => {
      const [start, end] = [points[0]!, points.at(-1)!];
      const source = flipRect({ x: start.x - 100, y: start.y - 20, width: 100, height: 40 });
      const target = flipRect({ x: end.x, y: end.y - 20, width: 100, height: 40 });
      routes[id] = { points: points.map(flip), source, target, ...label };
      handles[id] = { sourceHandle: 'right', targetHandle: 'left' };
      return { id: `${id}`, source, target, corners: { source: false, target: false } };
    });
    arcBackEdges(turns, routes, handles, new Map(lines.map((_, id) => [`${id}`, text])), {
      flow: down ? 'y' : 'x',
      before: down ? 'left' : 'top',
      after: down ? 'right' : 'bottom',
      blocked: blocked.map(flipRect),
      holders: [],
      shorten,
      wrapped,
    });
    return lines.map((_, id) => ({ ...routes[id]!, points: routes[id]!.points.map(flip) }));
  };

  // A line that goes far around although nothing is between its parts
  const detour = line([
    [200, 28],
    [240, 28],
    [240, 400],
    [260, 400],
    [260, 28],
    [300, 28],
  ]);
  const stairs = (step: number) =>
    line([
      [0, 0],
      [100, 0],
      [100, 150],
      [300, 150],
      [300, 150 + step],
      [500, 150 + step],
      [500, 400],
      [600, 400],
    ]);

  describe.each([
    ['across', false],
    ['down', true],
  ])('for lines that run %s', (_, down) => {
    it.each([15, 90])('leaves out a step of %i px that makes a line no shorter', (step) => {
      const [{ points }] = draw([stairs(step)], { down }) as [EdgeRoute];
      expect(lengthOf(points)).toBe(lengthOf(stairs(step)));
      // One part across the flow and one along it on either side
      expect(boxesOn(points)).toHaveLength(3);
    });

    it('keeps a small step that takes a line around a part', () => {
      const parts = [
        { x: 130, y: 160, width: 140, height: 300 },
        { x: 330, y: -100, width: 140, height: 255 },
      ];
      const [{ points }] = draw([stairs(15)], { down, blocked: parts }) as [EdgeRoute];
      expect(boxesOn(points).filter((b) => parts.some((r) => rectsIntersect(b, r)))).toEqual([]);
    });

    const nested = [
      line([
        [0, -6],
        [54, -6],
        [54, 200],
        [400, 200],
      ]),
      line([
        [0, 8],
        [40, 8],
        [40, 300],
        [400, 300],
      ]),
    ] as const;
    const gapOf = (blocked: Rect[]) => {
      const [a, b] = draw([...nested], { down, blocked }) as [EdgeRoute, EdgeRoute];
      return gapBetween(a.points, b.points);
    };

    it('moves lines apart that run close to each other', () => {
      expect(gapBetween(...nested)).toBeLessThan(LINE_ROOM);
      expect(gapOf([])).toBeGreaterThanOrEqual(LINE_ROOM);
    });

    it('leaves close lines as they are when parts on both sides leave no room', () => {
      const parts = [
        { x: 65, y: 20, width: 100, height: 160 },
        { x: -70, y: 20, width: 100, height: 260 },
      ];
      expect(gapOf(parts)).toBe(gapBetween(...nested));
    });
  });

  it('takes a label along when the part beside it moves to leave out a step', () => {
    const text = 'no';
    const label = { label: { x: 200, y: 147, side: 'top' as const } };
    const [route] = draw([stairs(15).slice(0, 6)], { text, label }) as [EdgeRoute];
    const rect = labelRect(route, text)!;
    const parts = boxesOn(route.points);
    expect(parts).toHaveLength(3);
    expect(parts.filter((b) => rectsIntersect(b, rect))).toEqual([]);
    expect(parts.some((b) => rectsIntersect(inflate(b, 8), rect))).toBe(true);
  });

  it('does not draw a straight line through a frame around neither of its parts', () => {
    const source = { x: 0, y: 0, width: 200, height: 56 };
    const target = { x: 0, y: 400, width: 200, height: 56 };
    const frame = { x: -20, y: 150, width: 240, height: 150 };
    const drawIn = (holders: Rect[]) => {
      const points = [
        [200, 28],
        [300, 28],
        [300, 350],
        [-60, 350],
        [-60, 428],
        [0, 428],
      ].map(([x, y]) => ({ x: x!, y: y! }));
      const routes: Record<string, EdgeRoute> = { line: { points, source, target } };
      arcBackEdges(
        [{ id: 'line', source, target, corners: { source: false, target: false } }],
        routes,
        { line: { sourceHandle: 'right', targetHandle: 'left' } },
        new Map(),
        {
          flow: 'x',
          before: 'top',
          after: 'bottom',
          blocked: [source, target],
          holders,
          shorten: true,
          wrapped: true,
        }
      );
      return boxesOn(routes.line!.points);
    };
    // Without the frame the straight line is the right one.
    expect(drawIn([])).toHaveLength(1);
    expect(drawIn([frame]).filter((part) => rectsIntersect(part, frame))).toEqual([]);
  });

  it('never leaves two lines running along each other that did not before', () => {
    let seed = 1;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    const along = (lines: { x: number; y: number }[][]) =>
      lines.flatMap((line, i) =>
        lines.slice(i + 1).flatMap((other) =>
          boxesOn(line).flatMap((a) =>
            boxesOn(other).filter((b) => {
              const [size, thin] =
                a.height < 1 ? (['width', 'height'] as const) : (['height', 'width'] as const);
              const shared = boundsOf([a, b]);
              return b[thin] < 1 && shared[thin] < 8 && shared[size] < a[size] + b[size] - 20;
            })
          )
        )
      ).length;

    let checked = 0;
    for (let i = 0; i < 3000; i++) {
      const lines = Array.from({ length: 4 }, () => {
        const last = 4 + 2 * random(4);
        const p = { x: 30 * random(20), y: 30 * random(16) };
        const points = [{ ...p }];
        for (let j = 0; j <= last; j++) {
          const step = 30 * (1 + random(8)) * (random(2) ? 1 : -1);
          if (j % 2) p.y += step;
          else p.x += j === 0 || j === last ? Math.abs(step) : step;
          points.push({ ...p });
        }
        return points;
      });
      if (along(lines) > 0) continue;
      checked++;
      const routes: Record<string, EdgeRoute> = {};
      const handles: Parameters<typeof arcBackEdges>[2] = {};
      const turns = lines.map((points, id) => {
        const [start, end] = [points[0]!, points.at(-1)!];
        const source = { x: start.x - 100, y: start.y - 20, width: 100, height: 40 };
        const target = { x: end.x, y: end.y - 20, width: 100, height: 40 };
        routes[id] = { points, source, target };
        handles[id] = { sourceHandle: 'right', targetHandle: 'left' };
        return { id: `${id}`, source, target, corners: { source: false, target: false } };
      });
      arcBackEdges(turns, routes, handles, new Map(), {
        flow: 'x',
        before: 'top',
        after: 'bottom',
        blocked: [],
        holders: [],
        shorten: true,
        wrapped: true,
      });
      expect(along(Object.values(routes).map(({ points }) => points))).toBe(0);
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('shortens a line only when asked to', () => {
    const lengths = [false, true].map((shorten) =>
      lengthOf(draw([detour], { shorten, wrapped: false })[0]!.points)
    );
    expect(lengths).toEqual([lengthOf(detour), detour.at(-1)!.x - detour[0]!.x]);
  });
});

describe('drawStraight', () => {
  const upper = { x: 0, y: 0, width: 200, height: 56 };
  const lower = { x: 40, y: 200, width: 200, height: 56 };
  const corners = { source: false, target: false };

  // Draws the line between two parts, one below the other, or side by side with `turned`.
  const draw = (turned: boolean, blocked: Rect[] = []) => {
    const turn = (r: Rect): Rect =>
      turned ? { x: r.y, y: r.x, width: r.height, height: r.width } : r;
    const [source, target] = [turn(upper), turn(lower)];
    const around = [
      [200, 28],
      [300, 28],
      [300, 150],
      [140, 150],
      [140, 200],
    ].map(([x, y]) => (turned ? { x: y!, y: x! } : { x: x!, y: y! }));
    const routes: Record<string, EdgeRoute> = { line: { points: around, source, target } };
    const isDrawn = drawStraight(
      { id: 'line', source, target, corners },
      {
        routes,
        handles: { line: { sourceHandle: 'right', targetHandle: 'top' } },
        texts: new Map(),
        blocked: [source, target, ...blocked.map(turn)],
        holders: [],
      }
    );
    return { isDrawn, parts: boxesOn(routes.line!.points) };
  };

  it.each([
    ['below', false],
    ['beside', true],
  ])('joins a part to one %s it, although their middles are not in line', (_, turned) => {
    const { isDrawn, parts } = draw(turned);
    expect(isDrawn).toBe(true);
    expect(parts).toHaveLength(1);
  });

  it.each([false, true])(
    'leaves the line as it is when something is between, turned %s',
    (turned) => {
      const { isDrawn, parts } = draw(turned, [{ x: 0, y: 100, width: 300, height: 20 }]);
      expect(isDrawn).toBe(false);
      expect(parts).toHaveLength(4);
    }
  );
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

describe('rerouteLines', () => {
  it('counts a long line as going around once it runs 400 past the direct way', () => {
    const over = (extra: number) => [
      { x: 0, y: 0 },
      { x: 0, y: -extra / 2 },
      { x: 1000, y: -extra / 2 },
      { x: 1000, y: 0 },
    ];
    expect(goesAround(over(450))).toBe(true);
    expect(goesAround(over(350))).toBe(false);
  });

  const node = { x: 0, y: 0, width: 200, height: 56 };
  const far = { x: 600, y: 100, width: 200, height: 56 };
  const corners = { source: false, target: false };
  // Walls above and below, with a gap for the lines that leave the node on its right
  const walls = [-60, 66].flatMap((y) => [
    { x: -400, y, width: 640, height: 50 },
    { x: 280, y, width: 280, height: 50 },
  ]);

  // A line back to the node goes around, because two others leave where it could enter.
  const draw = (blocked: Rect[] = [], other?: Pick<EdgeRoute, 'points' | 'label'>) => {
    const line = (...points: number[][]): EdgeRoute => ({
      points: points.map(([x, y]) => ({ x: x!, y: y! })),
      source: node,
      target: node,
    });
    const routes: Record<string, EdgeRoute> = {
      back: line([800, 128], [830, 128], [830, 300], [-430, 300], [-430, 28], [0, 28]),
      up: line([200, 19], [250, 19], [250, -200]),
      down: line([200, 37], [270, 37], [270, 260]),
    };
    if (other) routes.other = { ...routes.up!, ...other };
    // Its label is 5 px below the line.
    routes.down!.label = { x: 230, y: 42, side: 'bottom' };
    const before = lengthOf(routes.back!.points);
    rerouteLines([{ id: 'back', source: far, target: node, corners }], {
      routes,
      handles: {},
      texts: new Map([
        ['down', 'ok'],
        ['other', 'ok'],
      ]),
      blocked: [node, far, ...walls, ...blocked],
      holders: [],
    });
    return { routes, isShorter: lengthOf(routes.back!.points) < before };
  };

  it('moves the lines beside a new way apart, with their labels', () => {
    const { routes, isShorter } = draw();
    expect(isShorter).toBe(true);
    const spots = Object.values(routes)
      .flatMap(({ points }) => [points[0]!, points.at(-1)!])
      .filter((p) => p.x === node.x + node.width)
      .map((p) => p.y)
      .sort((a, b) => a - b);
    expect(spots).toHaveLength(3);
    expect(Math.min(...spots.slice(1).map((y, i) => y - spots[i]!))).toBeGreaterThanOrEqual(14);
    const { label, points } = routes.down!;
    expect(label!.y - points[0]!.y).toBeCloseTo(5);
  });

  it('keeps the way around when a line beside it would move into a part', () => {
    expect(draw([{ x: 215, y: -5, width: 30, height: 17 }]).isShorter).toBe(false);
  });

  // The line above the new way moves up by 10 px, from 19 to 9.
  const aside = [
    { x: 900, y: 0 },
    { x: 900, y: 50 },
  ];
  it.each([
    ['cross another', { points: [230, 230].map((x, i) => ({ x, y: i ? 14 : -40 })) }],
    ['run close to another', { points: [205, 225].map((x) => ({ x, y: -3 })) }],
    ['run under a label', { points: aside, label: { x: 230, y: 14, side: 'top' as const } }],
  ])('keeps the way around when a line beside it would %s', (_, other) => {
    expect(draw([], { points: aside }).isShorter).toBe(true);
    expect(draw([], other).isShorter).toBe(false);
  });

  it('leaves a node close to its corner to run straight past a part', () => {
    const target = { x: 600, y: -20, width: 200, height: 56 };
    const routes: Record<string, EdgeRoute> = {
      line: {
        points: [
          { x: 100, y: 56 },
          { x: 100, y: 400 },
          { x: 700, y: 400 },
          { x: 700, y: 36 },
        ],
        source: node,
        target,
      },
    };
    rerouteLines([{ id: 'line', source: node, target, corners }], {
      routes,
      handles: {},
      texts: new Map(),
      blocked: [node, target, { x: 240, y: 24, width: 300, height: 300 }],
      holders: [],
    });
    expect(routes.line!.points).toEqual([
      { x: 200, y: 10 },
      { x: 600, y: 10 },
    ]);
  });

  it('leaves a node where it can turn into a small one without a step', () => {
    const target = { x: 82, y: 300, width: 36, height: 36 };
    const line = (...points: number[][]): EdgeRoute => ({
      points: points.map(([x, y]) => ({ x: x!, y: y! })),
      source: node,
      target,
    });
    const routes: Record<string, EdgeRoute> = {
      line: line([100, 56], [100, 100], [600, 100], [600, 280], [100, 280], [100, 300]),
      other: { ...line([500, 250], [100, 250], [100, 300]), source: far },
    };
    rerouteLines([{ id: 'line', source: node, target, corners }], {
      routes,
      handles: {},
      texts: new Map(),
      blocked: [node, target],
      holders: [],
    });
    const { points } = routes.line!;
    expect(points).toHaveLength(3);
    expect(points[0]).toEqual({ x: 62, y: 56 });
  });
});

describe('findRoute', () => {
  it('finds its way back when two walls are a rounding error apart', () => {
    const third = 1 / 3;
    const walls = [
      { x: 288, y: 47 + 2 * third, width: 34, height: 114 + 2 * third },
      { x: 65, y: 162.33333333333337, width: 45, height: 32 },
    ];
    const route = findRoute(
      [{ side: 'right', at: { x: 0, y: 44 + 2 * third }, out: { x: 20, y: 44 + 2 * third } }],
      [{ side: 'left', at: { x: 533, y: 174 + third }, out: { x: 513, y: 174 + third } }],
      { x: walls, y: walls },
      { x: -500, y: -500, width: 1500, height: 1500 },
      5000
    );
    expect(lengthOf(route!.points)).toBeCloseTo(533 + 129 + 2 * third);
  });

  type XY = { x: number; y: number };
  // A plain Dijkstra over the same stops. A bend costs 40.
  const leastCost = (start: XY, end: XY, wall: Rect) => {
    const stops = (a: number, b: number, low: number, size: number) =>
      [...new Set([a, b, low, low + size])].sort((m, n) => m - n);
    const xs = stops(start.x, end.x, wall.x, wall.width);
    const ys = stops(start.y, end.y, wall.y, wall.height);
    const open = [{ i: xs.indexOf(start.x), j: ys.indexOf(start.y), axis: 'x', cost: 0 }];
    const done = new Set<string>();
    while (open.length > 0) {
      const { i, j, axis, cost } = open.sort((m, n) => m.cost - n.cost).shift()!;
      if (axis === 'x' && xs[i] === end.x && ys[j] === end.y) return cost;
      if (done.has(`${i} ${j} ${axis}`)) continue;
      done.add(`${i} ${j} ${axis}`);
      open.push({ i, j, axis: axis === 'x' ? 'y' : 'x', cost: cost + 40 });
      for (const step of [-1, 1]) {
        const [k, l] = axis === 'x' ? [i + step, j] : [i, j + step];
        const [x, y] = [xs[k], ys[l]];
        if (x === undefined || y === undefined) continue;
        const [left, right] = [Math.min(x, xs[i]!), Math.max(x, xs[i]!)];
        const [top, bottom] = [Math.min(y, ys[j]!), Math.max(y, ys[j]!)];
        const isFree =
          right <= wall.x ||
          left >= wall.x + wall.width ||
          bottom <= wall.y ||
          top >= wall.y + wall.height;
        if (isFree) open.push({ i: k, j: l, axis, cost: cost + right - left + bottom - top });
      }
    }
    return Infinity;
  };

  it.each([
    ['a way that is there', 115, { x: 506, y: 30 }, [1028, 315, 257, 63]],
    ['the cheapest way', 75, { x: 511, y: 255 }, [287, 593, 66, 249]],
  ])('finds %s although lengths add up with rounding errors', (_, y, at, thirds) => {
    const [x, top, width, height] = thirds.map((v) => v / 3);
    const wall = { x: x!, y: top!, width: width!, height: height! };
    const [start, end] = [
      { x: 20, y },
      { x: at.x - 20, y: at.y },
    ];
    const route = findRoute(
      [{ side: 'right', at: { x: 0, y }, out: start }],
      [{ side: 'left', at, out: end }],
      { x: [wall], y: [wall] },
      { x: -100, y: -100, width: 800, height: 600 },
      5000
    );
    const { points } = route ?? { points: [] };
    const cost = lengthOf(points) + 40 * (points.length - 2);
    expect(cost).toBeCloseTo(leastCost(start, end, wall) + 40);
  });
});
