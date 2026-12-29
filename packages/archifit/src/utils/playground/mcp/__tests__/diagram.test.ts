import type { GraphNode } from '@/types/playground';

import { EDGE_META, edgeLabelText } from '../../edges';
import { boundsOf, getFrameRect, getNodeRect, rectContains, rectsIntersect } from '../../geometry';
import { crossingCount, labelRect } from '../../backEdges';
import { reasonRect } from '../../layout';
import { parseSnapshot } from '../../persistence';
import { buildDrawing, drawingWarnings, editDiagram, listParts } from '../diagram';

describe('buildDrawing', () => {
  it('places a Fragment the same with row and span on the node or in data', async () => {
    const place = { row: 2, span: 3 };
    const draw = async (spec: object) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            ...['a', 'b', 'c'].map((id) => ({ id, part: 'sequence:lifeline' })),
            { id: 'alt', part: 'sequence:fragment', parent: 'a', ...spec },
          ],
          edges: ['b', 'c', 'b'].map((to) => ({ from: 'a', to })),
        },
        'RIGHT'
      );
      const { position, data } = snapshot.nodes.find((n) => n.type === 'seq-fragment')!;
      return { position, data };
    };
    const top = await draw({ row: 0, span: 1 });
    const direct = await draw(place);
    expect(direct.position.y).toBeGreaterThan(top.position.y);
    expect(direct.data.width).toBeGreaterThan(top.data.width!);
    expect(await draw({ data: place })).toEqual(direct);
  });

  describe('the name of a frame', () => {
    const draw = async (label: string, others: string[] = []) => {
      const { snapshot } = await buildDrawing(
        {
          frames: [{ id: 'review', label }],
          nodes: [
            { id: 'in', part: 'flowchart:process' },
            { id: 'ask', part: 'flowchart:decision', parent: 'review' },
            ...others.map((id) => ({ id, part: 'flowchart:process', parent: 'review' })),
          ],
          edges: [{ from: 'in', to: 'ask' }],
        },
        'DOWN'
      );
      const frame = snapshot.frames![0]!;
      const line = snapshot.edges[0]!.data.route!.points[0]!.x - frame.position.x;
      return { snapshot, frame, line };
    };

    it('stays at the left when no line passes there', async () => {
      expect((await draw('Review')).frame.titleX).toBeUndefined();
    });

    it('moves past a line, and keeps its place when saved', async () => {
      const { snapshot, frame, line } = await draw('Reviewed by staff', ['check', 'answer']);
      // Without this the line would not pass through the name.
      expect(line).toBeLessThan(12 * frame.label.length);
      expect(frame.titleX).toBeGreaterThan(line);
      expect(parseSnapshot(snapshot).frames![0]!.titleX).toBe(frame.titleX);
    });

    it('stays at the left when it fits nowhere else', async () => {
      expect((await draw('Reviewed by staff')).frame.titleX).toBeUndefined();
    });
  });

  describe('a backward edge', () => {
    const draw = async (direction: 'DOWN' | 'RIGHT', reason?: string) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: ['a', 'b', 'c', 'd'].map((id) => ({
            id,
            part: 'langgraph:llm-call',
            label: id,
            description: 'Step',
            data: { reason },
          })),
          edges: [
            { from: 'a', to: 'b' },
            { from: 'b', to: 'c' },
            { from: 'c', to: 'd' },
            { from: 'd', to: 'b', kind: 'lg-cycle', label: 'retry' },
          ],
        },
        direction
      );
      const loop = snapshot.edges.find((e) => e.data.kind === 'lg-cycle')!;
      return { nodes: snapshot.nodes, loop };
    };

    it.each([
      ['RIGHT', ['top', 'bottom']],
      ['DOWN', ['left', 'right']],
    ] as const)('draws an arc beside the flow in %s', async (direction, sides) => {
      const { loop } = await draw(direction);
      expect(sides).toContain(loop.sourceHandle);
      expect(loop.targetHandle).toBe(loop.sourceHandle);
      expect(loop.data.route!.points).toHaveLength(4);
    });

    it.each(['RIGHT', 'DOWN'] as const)('stays out of reason text in %s', async (direction) => {
      const { nodes, loop } = await draw(direction, 'Why\nIt checks the answer before it is sent.');
      const lines = loop.data
        .route!.points.slice(1)
        .map((p, i) =>
          boundsOf([p, loop.data.route!.points[i]!].map((q) => ({ ...q, width: 0, height: 0 })))
        );
      for (const node of nodes) {
        const reason = reasonRect(node)!;
        expect(lines.filter((line) => rectsIntersect(line, reason))).toEqual([]);
      }
    });

    it.each([
      ['data-flow:trust-boundary', 'App'],
      ['data-flow:trust-boundary', 'Backend of the mobile app'],
      ['c4:system-boundary', 'App'],
      ['deployment:node', 'App'],
    ])('leaves a %s named "%s" right past its name', async (part, label) => {
      const reason = 'Why\nThe stored token has to match, so the old key alone is not enough.';
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            { id: 'bad', part: 'data-flow:source' },
            { id: 'user', part: 'data-flow:source' },
            { id: 'app', part, label },
            { id: 'check', part: 'data-flow:process', parent: 'app' },
            { id: 'renew', part: 'data-flow:process', parent: 'app', data: { reason } },
            { id: 'data', part: 'data-flow:store', parent: 'app' },
            { id: 'deny', part: 'data-flow:consumer' },
          ],
          edges: [
            { from: 'bad', to: 'check', label: 'forged token' },
            { from: 'check', to: 'deny', label: 'bad signature' },
            { from: 'user', to: 'check', label: 'new token' },
            { from: 'check', to: 'data', label: 'valid only' },
            { from: 'user', to: 'renew', label: 'old refresh token' },
            { from: 'renew', to: 'user', label: 'fresh token' },
          ],
        },
        'RIGHT'
      );
      const back = snapshot.edges.find((e) => e.data.label === 'fresh token')!;
      const holder = getNodeRect(snapshot.nodes.find((n) => n.data.catalogId === part)!);
      const store = getNodeRect(snapshot.nodes.find((n) => n.data.catalogId.endsWith(':store'))!);
      const { points } = back.data.route!;
      expect(Math.max(...points.map((p) => p.x))).toBeLessThan(store.x);
      // 7px is about the narrowest average letter at the size of the name.
      const name = { x: holder.x + 12, y: holder.y, width: 7 * label.length, height: 28 };
      const lines = points
        .slice(1)
        .map((p, i) => boundsOf([p, points[i]!].map((q) => ({ ...q, width: 0, height: 0 }))));
      expect(lines.filter((line) => rectsIntersect(line, name))).toEqual([]);
    });

    // A drawing this large is packed closer, which leaves little room between a part and its frame.
    it('does not run along the border of the frame it leaves', async () => {
      const step = (id: string, parent?: string) => ({ id, part: 'data-flow:process', parent });
      const table = (id: string, parent: string) => ({ id, part: 'data-flow:store', parent });
      const reason =
        'Why\nThe jobs that load rows and content read only this copy and never call the source, ' +
        'so a change there does not stop them. Finding new places by area has ended.';
      const { snapshot } = await buildDrawing(
        {
          frames: ['collect', 'app', 'db'].map((id) => ({ id, label: id })),
          nodes: [
            { id: 'list', part: 'data-flow:source' },
            step('register', 'collect'),
            { ...table('places', 'collect'), description: 'First copy', data: { reason } },
            step('load'),
            step('match'),
            step('report', 'app'),
            table('rows', 'db'),
            table('links', 'db'),
            table('content', 'db'),
          ],
          edges: [
            { from: 'list', to: 'register', label: 'candidates' },
            { from: 'register', to: 'places', label: 'place and content' },
            { from: 'places', to: 'load', label: 'content' },
            { from: 'links', to: 'load' },
            { from: 'load', to: 'content' },
            { from: 'match', to: 'rows', label: 'place ID' },
            { from: 'report', to: 'rows' },
          ],
        },
        'RIGHT'
      );
      const frame = getFrameRect(snapshot.frames!.find((f) => f.label === 'db')!);
      const right = snapshot.edges.flatMap((e) => e.data.route!.points.map((p) => p.x));
      const turn = Math.max(...right);
      expect(turn).toBeGreaterThan(frame.x);
      expect(Math.abs(turn - (frame.x + frame.width))).toBeGreaterThanOrEqual(8);
    });
  });

  it.each(['RIGHT', 'DOWN'] as const)(
    'attaches lines and their labels to the corners of a flowchart decision in %s',
    async (direction) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            { id: 'in', part: 'flowchart:data' },
            { id: 'ask', part: 'flowchart:decision', data: { reason: 'Why\nIt can fail.' } },
            { id: 'again', part: 'flowchart:decision' },
            { id: 'ok', part: 'flowchart:process' },
            { id: 'stop', part: 'flowchart:terminator' },
          ],
          edges: [
            { from: 'in', to: 'ask' },
            { from: 'ask', to: 'ok', label: 'Yes' },
            { from: 'ask', to: 'again', label: 'No' },
            { from: 'again', to: 'in', label: 'Yes' },
            { from: 'again', to: 'stop', label: 'No' },
            { from: 'ok', to: 'stop' },
          ],
        },
        direction
      );
      const out = direction === 'DOWN' ? 'bottom' : 'right';
      const decisions = snapshot.nodes.filter((n) => n.data.catalogId === 'flowchart:decision');
      expect(decisions).toHaveLength(2);
      for (const node of decisions) {
        const { x, y, width, height } = getNodeRect(node);
        const corners = {
          top: { x: x + width / 2, y },
          right: { x: x + width, y: y + height / 2 },
          bottom: { x: x + width / 2, y: y + height },
          left: { x, y: y + height / 2 },
        };
        const leaving = snapshot.edges.filter((e) => e.source === node.id);
        const ends = [
          ...leaving.map((e) => [e.data.route!.points[0]!, e.sourceHandle] as const),
          ...snapshot.edges
            .filter((e) => e.target === node.id)
            .map((e) => [e.data.route!.points.at(-1)!, e.targetHandle] as const),
        ];
        for (const [point, side] of ends) {
          const corner = corners[side as keyof typeof corners];
          expect(point.x).toBeCloseTo(corner.x);
          expect(point.y).toBeCloseTo(corner.y);
        }
        for (const e of leaving) {
          const start = e.data.route!.points[0]!;
          const label = labelRect(e.data.route!, edgeLabelText(e.data)!)!;
          const dx = Math.max(label.x - start.x, start.x - label.x - label.width, 0);
          const dy = Math.max(label.y - start.y, start.y - label.y - label.height, 0);
          // Reason text can be up to 64px wider than its node, and the label stays clear of it.
          expect(Math.hypot(dx, dy)).toBeLessThan(node.data.reason ? 70 : 10);
          for (const n of snapshot.nodes) expect(rectsIntersect(label, getNodeRect(n))).toBe(false);
        }
        const sides = leaving.map((e) => e.sourceHandle);
        expect(new Set(sides).size).toBe(leaving.length);
        expect(sides).toContain(out);
      }
      const reason = reasonRect(decisions[0]!)!;
      const crossing = snapshot.edges.filter((e) =>
        e.data
          .route!.points.slice(1)
          .some((p, i) =>
            rectsIntersect(
              boundsOf([p, e.data.route!.points[i]!].map((q) => ({ ...q, width: 0, height: 0 }))),
              reason
            )
          )
      );
      expect(crossing.map((e) => e.data.label)).toEqual([]);
      expect(crossingCount(snapshot.edges.map((e) => e.data.route!.points))).toBe(0);
    }
  );

  it.each(['RIGHT', 'DOWN'] as const)(
    'fits a trust boundary around its parts and keeps the others out in %s',
    async (direction) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            { id: 'user', part: 'data-flow:source' },
            { id: 'inside', part: 'data-flow:trust-boundary' },
            { id: 'clean', part: 'data-flow:process', parent: 'inside' },
            { id: 'db', part: 'data-flow:store', parent: 'inside' },
            { id: 'report', part: 'data-flow:consumer' },
          ],
          edges: [
            { from: 'user', to: 'clean', label: 'signup form' },
            { from: 'clean', to: 'db', label: 'masked profile' },
            { from: 'db', to: 'report', label: 'monthly counts' },
          ],
        },
        direction
      );
      const rectOf = (part: string) =>
        getNodeRect(snapshot.nodes.find((n) => n.data.catalogId === `data-flow:${part}`)!);
      const boundary = rectOf('trust-boundary');
      for (const part of ['process', 'store']) {
        expect(rectContains(boundary, rectOf(part))).toBe(true);
      }
      for (const part of ['source', 'consumer']) {
        expect(rectsIntersect(boundary, rectOf(part))).toBe(false);
      }
      expect(snapshot.edges.every((e) => e.data.kind === 'df-flow' && e.data.route)).toBe(true);
    }
  );

  it.each(['RIGHT', 'DOWN'] as const)(
    'starts at the source even when data comes back to it in %s',
    async (direction) => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            { id: 'browser', part: 'data-flow:source' },
            { id: 'public', part: 'data-flow:trust-boundary' },
            { id: 'private', part: 'data-flow:trust-boundary' },
            { id: 'auth', part: 'data-flow:process', parent: 'public' },
            { id: 'users', part: 'data-flow:store', parent: 'private' },
            { id: 'log', part: 'data-flow:store', parent: 'private' },
          ],
          edges: [
            { from: 'browser', to: 'auth', label: 'password' },
            { from: 'auth', to: 'users', label: 'email' },
            { from: 'users', to: 'auth', label: 'password hash' },
            { from: 'auth', to: 'browser', label: 'session token' },
            { from: 'auth', to: 'log', label: 'sign-in event' },
          ],
        },
        direction
      );
      const axis = direction === 'RIGHT' ? 'x' : 'y';
      const start = (part: string) =>
        getNodeRect(snapshot.nodes.find((n) => n.data.catalogId === `data-flow:${part}`)!)[axis];
      expect(start('source')).toBeLessThan(start('process'));
    }
  );

  describe.each(['RIGHT', 'DOWN'] as const)('a layer stack in %s', (direction) => {
    const layer = (id: string) => ({ id, part: 'layer-stack:layer', label: id });
    const part = (id: string, parent: string) => ({
      id,
      part: 'backend:component',
      label: id,
      parent,
    });
    const rectsByLabel = (nodes: GraphNode[]) =>
      Object.fromEntries(nodes.map((n) => [n.data.label, getNodeRect(n)]));

    it('stands the layers on each other in the order given', async () => {
      const names = ['Application', 'Transport', 'Network', 'Link'];
      const { snapshot } = await buildDrawing({ nodes: names.map(layer) }, direction);
      const rects = names.map((name) => rectsByLabel(snapshot.nodes)[name]!);
      expect(new Set(rects.map((r) => `${r.x}:${r.width}`)).size).toBe(1);
      rects.slice(1).forEach((r, i) => {
        // The two borders share one line.
        expect(r.y).toBe(rects[i]!.y + rects[i]!.height - 1);
      });
    });

    it('fits each layer around its parts and routes the lines between them', async () => {
      const { snapshot } = await buildDrawing(
        {
          frames: [{ id: 'cluster', label: 'cluster', parent: 'App' }],
          nodes: [
            ...['Client', 'App', 'Cache', 'Data'].map(layer),
            part('web', 'Client'),
            part('ios', 'Client'),
            part('api', 'App'),
            part('worker', 'cluster'),
            part('db', 'Data'),
          ],
          edges: [
            { from: 'web', to: 'api', label: 'HTTPS' },
            { from: 'ios', to: 'api' },
            { from: 'api', to: 'worker' },
            { from: 'worker', to: 'db' },
            // Goes up, and passes a layer that has no parts.
            { from: 'db', to: 'web' },
          ],
        },
        direction
      );
      const rects = rectsByLabel(snapshot.nodes);
      const parents = { web: 'Client', ios: 'Client', api: 'App', worker: 'App', db: 'Data' };
      for (const [id, parent] of Object.entries(parents)) {
        for (const name of ['Client', 'App', 'Cache', 'Data']) {
          expect(rectsIntersect(rects[name]!, rects[id]!)).toBe(name === parent);
        }
        expect(rectContains(rects[parent]!, rects[id]!)).toBe(true);
      }
      const cluster = getFrameRect(snapshot.frames![0]!);
      expect(rectContains(rects.App!, cluster)).toBe(true);
      expect(rectContains(cluster, rects.worker!)).toBe(true);

      const labelOf = new Map(snapshot.nodes.map((n) => [n.id, n.data.label]));
      for (const e of snapshot.edges) {
        const points = e.data.route!.points;
        const [from, to] = [labelOf.get(e.source)!, labelOf.get(e.target)!];
        const ends = [points[0]!, points[points.length - 1]!];
        [from, to].forEach((name, i) => {
          const r = rects[name]!;
          expect(ends[i]!.x).toBeGreaterThanOrEqual(r.x);
          expect(ends[i]!.x).toBeLessThanOrEqual(r.x + r.width);
          expect([r.y, r.y + r.height]).toContain(ends[i]!.y);
        });
        // No line runs over a part it does not connect.
        const others = Object.keys(parents).filter((id) => id !== from && id !== to);
        for (const [a, b] of points.slice(1).map((p, i) => [points[i]!, p])) {
          const line = boundsOf([a!, b!].map((q) => ({ ...q, width: 0, height: 0 })));
          expect(others.filter((id) => rectsIntersect(line, rects[id]!))).toEqual([]);
        }
      }
    });

    it('keeps the parts of a layer side by side when only some lines have a label', async () => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            ...['Top', 'Bottom'].map(layer),
            ...['a', 'b', 'c'].map((id) => part(id, 'Top')),
            ...['x', 'y'].map((id) => part(id, 'Bottom')),
          ],
          edges: [
            { from: 'a', to: 'x', label: 'HTTPS' },
            { from: 'b', to: 'x', label: 'GraphQL over HTTP' },
            { from: 'c', to: 'x', label: 'WebSocket' },
            { from: 'c', to: 'y' },
          ],
        },
        direction
      );
      const rects = rectsByLabel(snapshot.nodes);
      expect(new Set(['a', 'b', 'c'].map((id) => rects[id]!.y)).size).toBe(1);
      expect(new Set(['x', 'y'].map((id) => rects[id]!.y)).size).toBe(1);

      const labels = snapshot.edges.flatMap(
        (e) => labelRect(e.data.route!, edgeLabelText(e.data) ?? '') ?? []
      );
      expect(labels).toHaveLength(3);
      const parts = ['a', 'b', 'c', 'x', 'y'].map((id) => rects[id]!);
      labels.forEach((label, i) => {
        expect(labels.slice(i + 1).some((other) => rectsIntersect(label, other))).toBe(false);
        expect(parts.some((other) => rectsIntersect(label, other))).toBe(false);
        expect(rectContains(boundsOf([rects.Top!, rects.Bottom!]), label)).toBe(true);
      });
    });

    it('keeps the order of an edited stack and adds a new layer at the bottom', async () => {
      const { snapshot } = await buildDrawing({ nodes: ['a', 'b', 'c'].map(layer) }, direction);
      // The user swaps the first two on the canvas.
      const [a, b] = snapshot.nodes;
      [a!.position, b!.position] = [b!.position, a!.position];
      const edited = await editDiagram(snapshot, { nodes: [layer('d')] }, direction);
      const order = [...edited.snapshot.nodes].sort((p, q) => p.position.y - q.position.y);
      expect(order.map((n) => n.data.label)).toEqual(['b', 'a', 'c', 'd']);
    });
  });

  it('rejects a line to a layer, which has no place to attach one', async () => {
    const nodes = ['a', 'b'].map((id) => ({ id, part: 'layer-stack:layer' }));
    await expect(buildDrawing({ nodes, edges: [{ from: 'a', to: 'b' }] }, 'DOWN')).rejects.toThrow(
      'A layer cannot be connected'
    );
  });

  describe.each(['RIGHT', 'DOWN'] as const)('a tree in %s', (direction) => {
    const [flow, size, cross, crossSize] =
      direction === 'DOWN'
        ? (['y', 'height', 'x', 'width'] as const)
        : (['x', 'width', 'y', 'height'] as const);
    const children = { cto: ['web', 'data', 'infra'], web: ['ui', 'api'], infra: ['sre', 'sec'] };
    const draw = () =>
      buildDrawing(
        {
          nodes: ['cto', 'web', 'data', 'infra', 'ui', 'api', 'sre', 'sec'].map((id) => ({
            id,
            part: 'tree:item',
            label: id,
          })),
          edges: Object.entries(children).flatMap(([from, to]) => to.map((t) => ({ from, to: t }))),
        },
        direction
      );

    it('centers each parent over its children and keeps their order', async () => {
      const { snapshot } = await draw();
      const rects = Object.fromEntries(snapshot.nodes.map((n) => [n.data.label, getNodeRect(n)]));
      const middle = (id: string) => rects[id]![cross] + rects[id]![crossSize] / 2;
      for (const [parent, ids] of Object.entries(children)) {
        const spots = ids.map(middle);
        expect(spots).toEqual([...spots].sort((p, q) => p - q));
        // Over the middle child, or between the two middle ones
        const half = (spots.length - 1) / 2;
        const center = (spots[Math.floor(half)]! + spots[Math.ceil(half)]!) / 2;
        expect(middle(parent)).toBeCloseTo(center, 0);
        expect(new Set(ids.map((id) => rects[id]![flow])).size).toBe(1);
        expect(rects[ids[0]!]![flow]).toBeGreaterThan(rects[parent]![flow] + rects[parent]![size]);
      }
    });

    it('draws the lines of one parent from one point, without arrowheads', async () => {
      const { snapshot } = await draw();
      const starts = new Map<string, Set<string>>();
      for (const e of snapshot.edges) {
        expect(EDGE_META[e.data.kind].marker).toBe('none');
        const [start] = e.data.route!.points;
        starts.set(e.source, (starts.get(e.source) ?? new Set()).add(`${start!.x}:${start!.y}`));
      }
      expect([...starts.values()].every((s) => s.size === 1)).toBe(true);
    });
  });

  describe.each(['RIGHT', 'DOWN'] as const)('event modeling in %s', (direction) => {
    const PARTS = { c: 'command', e: 'domain-event', r: 'read-model' };
    const node = (id: string) => ({
      id,
      part: `backend:${PARTS[id[0] as keyof typeof PARTS]}`,
      label: id,
    });
    const emits = (from: string, to: string) => ({ from, to, kind: 'be-emits' });
    const projects = (from: string, to: string) => ({ from, to, kind: 'be-projects' });
    const labelsBy = (nodes: GraphNode[], axis: 'x' | 'y') =>
      [...nodes].sort((p, q) => p.position[axis] - q.position[axis]).map((n) => n.data.label);

    it('puts commands, events, and read models in three rows with the stages in order', async () => {
      const { snapshot } = await buildDrawing(
        {
          nodes: ['c1', 'e1', 'r1', 'c2', 'e2', 'c3', 'e3', 'r3'].map(node),
          edges: [
            emits('c1', 'e1'),
            projects('e1', 'r1'),
            emits('c2', 'e2'),
            projects('e2', 'r1'),
            emits('c3', 'e3'),
            projects('e3', 'r3'),
            { ...projects('e1', 'r3'), label: 'nightly' },
          ],
        },
        direction
      );
      const row = (letter: string) => snapshot.nodes.filter((n) => n.data.label.startsWith(letter));
      const tops = ['c', 'e', 'r'].map((letter) => {
        const ys = new Set(row(letter).map((n) => n.position.y));
        expect(ys.size).toBe(1);
        return [...ys][0]!;
      });
      expect(tops).toEqual([...tops].sort((a, b) => a - b));
      expect(labelsBy(row('c'), 'x')).toEqual(['c1', 'c2', 'c3']);
      expect(labelsBy(row('e'), 'x')).toEqual(['e1', 'e2', 'e3']);
      expect(labelsBy(row('r'), 'x')).toEqual(['r1', 'r3']);
      expect(snapshot.edges.every((e) => e.data.route)).toBe(true);
    });

    it('lays the parts out along the flow when others take part', async () => {
      const { snapshot } = await buildDrawing(
        {
          nodes: [
            { id: 'api', part: 'backend:controller', label: 'api' },
            ...['c1', 'e1'].map(node),
          ],
          edges: [{ from: 'api', to: 'c1' }, emits('c1', 'e1')],
        },
        direction
      );
      expect(labelsBy(snapshot.nodes, direction === 'RIGHT' ? 'x' : 'y')).toEqual([
        'api',
        'c1',
        'e1',
      ]);
    });
  });

  it('says where to write a field that would be dropped', async () => {
    const nodes = ['a', 'b'].map((id) => ({ id, part: 'erd:entity' }));
    const cardinality = { sourceCardinality: 'one', targetCardinality: 'many' };
    await expect(
      buildDrawing({ nodes, edges: [{ from: 'a', to: 'b', ...cardinality }] }, 'RIGHT')
    ).rejects.toThrow(/no field sourceCardinality, targetCardinality.* in data/);
    const { snapshot } = await buildDrawing(
      { nodes, edges: [{ from: 'a', to: 'b', data: cardinality }] },
      'RIGHT'
    );
    expect(snapshot.edges[0]!.data).toMatchObject(cardinality);
  });

  it.each([
    ['an unknown field', { data: { bogus: 1 } }, {}, /a:.*bogus/],
    ['a field of another part', { data: { columns: [] } }, {}, /a:.*columns/],
    ['an unknown edge field', {}, { data: { bogus: 1 } }, /a -> b:.*bogus/],
    ['a value that is not allowed', {}, { data: { sourceCardinality: '1' } }, /sourceCardinality/],
    ['a rule of another edge kind', {}, { data: { onDelete: 'cascade' } }, /onDelete/],
  ])('rejects %s in data instead of dropping it', async (_, node, edge, message) => {
    const nodes = [
      { id: 'a', part: 'langgraph:start', ...node },
      { id: 'b', part: 'erd:entity' },
    ];
    await expect(
      buildDrawing({ nodes, edges: [{ from: 'a', to: 'b', ...edge }] }, 'RIGHT')
    ).rejects.toThrow(message);
  });

  it.each([
    [
      'an unknown column field',
      { columns: [{ name: 'id', nullable: false }] },
      /columns.0.nullable/,
    ],
    [
      'a column without a name',
      { columns: [{ name: 'id' }, { type: 'uuid' }] },
      /columns = .*uuid/,
    ],
    ['a value of the wrong type', { columns: [{ name: 'id', unique: 'yes' }] }, /columns.0.unique/],
    ['an index without columns', { indexes: [{ unique: true }] }, /indexes = /],
  ])('rejects %s in an entity instead of dropping it', async (_, data, message) => {
    const nodes = [{ id: 'a', part: 'erd:entity', data }];
    await expect(buildDrawing({ nodes }, 'RIGHT')).rejects.toThrow(message);
  });

  it('keeps the constraints of a database schema', async () => {
    const columns = [
      { name: 'id', type: 'uuid', pk: true },
      { name: 'user_id', type: 'uuid', fk: true, notNull: true },
      { name: 'code', type: 'text', unique: true, notNull: false },
    ];
    const indexes = [{ columns: ['user_id', 'code'], unique: true }, { columns: ['code'] }];
    const { snapshot } = await buildDrawing(
      {
        nodes: [
          { id: 'a', part: 'erd:entity' },
          { id: 'b', part: 'erd:entity', data: { columns, indexes } },
        ],
        edges: [{ from: 'a', to: 'b', data: { onDelete: 'set-null' } }],
      },
      'RIGHT'
    );
    expect(snapshot.nodes[1]!.data).toMatchObject({ columns, indexes });
    expect(snapshot.edges[0]!.data).toMatchObject({ onDelete: 'set-null' });
  });

  it('accepts data that only repeats a default', async () => {
    const data = { emphasis: false, reasonSide: 'bottom', reason: undefined };
    const nodes = [{ id: 'a', part: 'langgraph:start', data }];
    await expect(buildDrawing({ nodes }, 'RIGHT')).resolves.toBeDefined();
  });

  const C4 = ['a', 'b'].map((id) => ({ id, part: 'c4:component' }));

  it.each([
    ['c4-relationship', { label: 'Calls' }, 'Calls'],
    ['c4-relationship', { label: 'Calls', data: { technology: 'HTTPS' } }, 'Calls [HTTPS]'],
    ['c4-relationship', { data: { label: 'Calls' } }, 'Calls'],
    ['sm-transition', { label: 'submit', data: { guard: 'valid' } }, 'submit [valid]'],
    ['act-flow', { label: 'in stock' }, '[in stock]'],
    ['act-flow', { label: '[in stock]' }, '[in stock]'],
    ['fc-flow', { label: 'Yes' }, 'Yes'],
    ['df-flow', { label: 'orders' }, 'orders'],
    ['lg-data', { label: 'query' }, 'query'],
    ['erd-identifying', { data: { onDelete: 'cascade' } }, 'ON DELETE CASCADE'],
    [
      'erd-identifying',
      { label: 'has', data: { onDelete: 'no-action' } },
      'has [ON DELETE NO ACTION]',
    ],
  ])('shows the label of a %s edge written as %j', async (kind, spec, shown) => {
    const { snapshot } = await buildDrawing(
      { nodes: C4, edges: [{ from: 'a', to: 'b', kind, ...spec }] },
      'RIGHT'
    );
    expect(edgeLabelText(snapshot.edges[0]!.data)).toBe(shown);
  });

  it('rejects a label that conflicts with the field it fills', async () => {
    const edge = { from: 'a', to: 'b', label: 'Calls', data: { description: 'Reads' } };
    await expect(buildDrawing({ nodes: C4, edges: [edge] }, 'RIGHT')).rejects.toThrow(
      /label.*description/
    );
  });

  it('changes the shown label when an edge is updated', async () => {
    const edges = [{ from: 'a', to: 'b', label: 'Calls', data: { technology: 'HTTPS' } }];
    const { snapshot } = await buildDrawing({ nodes: C4, edges }, 'RIGHT');
    const update = [{ id: snapshot.edges[0]!.id, label: 'Reads' }];
    const changed = await editDiagram(snapshot, { update }, 'RIGHT');
    expect(edgeLabelText(changed.snapshot.edges[0]!.data)).toBe('Reads [HTTPS]');
  });
});

describe('drawingWarnings', () => {
  const warnings = async (nodes: object[]) => {
    const { snapshot } = await buildDrawing({ nodes }, 'RIGHT');
    return drawingWarnings(snapshot).join('\n');
  };
  const LONG = 'Orders paid before noon leave the warehouse the same day. '.repeat(3);

  it.each([
    'langgraph:llm-call',
    'uml:class',
    'activity:action',
    'activity:swimlane',
    'sequence:lifeline',
    'erd:entity',
    'c4:container',
    'c4:system-boundary',
  ])('warns when the drawing cuts off the description of %s', async (part) => {
    const node = { id: 'a', part, label: 'Orders' };
    expect(await warnings([{ ...node, description: LONG }])).toMatch(/cut off.*: Orders\./);
    const inside =
      part === 'activity:swimlane' ? [{ id: 'b', part: 'activity:action', parent: 'a' }] : [];
    expect(await warnings([{ ...node, description: 'Within 24 hours' }, ...inside])).toBe('');
  });

  it('does not send the reader of an activation or a fragment to data.reason', async () => {
    const lines = [{ id: 'l', part: 'sequence:lifeline' }];
    for (const spec of [
      { description: 'Holds the lock' },
      { data: { reason: 'Holds the lock' } },
    ]) {
      const text = await warnings([
        ...lines,
        { id: 'a', part: 'sequence:activation', label: 'Lock', parent: 'l', ...spec },
      ]);
      expect(text).toMatch(/draw neither.*: Lock\./);
      expect(text).not.toMatch(/or in data\.reason/);
    }
  });
});

describe('listParts', () => {
  it('tells a caller without a domain which question each one answers and how to draw', () => {
    const { domains, rules } = listParts({});
    expect(domains!.length).toBeGreaterThan(0);
    for (const domain of domains!) expect(domain.question, domain.id).toMatch(/\S/);
    expect(rules!.length).toBeGreaterThan(0);
  });
});
