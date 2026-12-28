import type { EdgeKind, FrameColor, FrameNode, GraphEdge, GraphNode } from '@/types/playground';

import { buildNode } from '../buildNode';
import { VISIBLE_DOMAINS, listByDomain } from '../catalog';
import { frameTones } from '../frameTones';
import { KEEP_IT_READABLE } from '../mcp/guide';

const node = (id: string, x: number, catalogId = 'backend:service') =>
  ({
    id,
    position: { x, y: 0 },
    data: { catalogId, domain: catalogId.split(':')[0], label: id, tags: [] },
  }) as unknown as GraphNode;
const frame = (id: string, x: number, color: FrameColor, width = 300): FrameNode => ({
  id,
  position: { x: x - 20, y: -20 },
  width,
  height: 200,
  label: id,
  color,
});
const edge = (source: string, target: string, kind: EdgeKind = 'be-calls') =>
  ({ id: `${source}-${target}`, source, target, data: { kind } }) as GraphEdge;

const NODES = [node('api', 0), node('index', 500), node('db', 1000)];
const EDGES = [edge('api', 'index'), edge('index', 'api'), edge('api', 'db')];
const FRAMES = [frame('backend', 0, 'blue'), frame('search', 500, 'green')];

const tones = (nodes = NODES, edges = EDGES, frames = FRAMES) => {
  const found = frameTones(nodes, edges, frames);
  return { nodes: Object.fromEntries(found.nodes), edges: Object.fromEntries(found.edges) };
};

describe('frameTones', () => {
  it('colors a part by its frame and a line by the part it reaches', () => {
    expect(tones()).toEqual({
      nodes: { api: 'blue', index: 'green', db: 'neutral' },
      edges: { 'api-index': 'green', 'index-api': 'blue', 'api-db': 'neutral' },
    });
  });

  it('uses the innermost frame', () => {
    const outer = frame('all', 0, 'amber', 900);
    expect(tones(NODES, EDGES, [outer, ...FRAMES]).nodes).toMatchObject({
      api: 'blue',
      index: 'green',
    });
  });

  it('keeps the field color when the frames do not differ', () => {
    const same = FRAMES.map((f) => ({ ...f, color: 'blue' as const }));
    expect(tones(NODES, EDGES, same)).toEqual({ nodes: {}, edges: {} });
  });

  it('keeps the field color when parts of several fields are drawn', () => {
    const mixed = [NODES[0]!, NODES[1]!, node('db', 1000, 'infra-aws:rds')];
    expect(tones(mixed)).toEqual({ nodes: {}, edges: {} });
  });

  describe('deployment parts', () => {
    const artifact = (id: string, x: number) =>
      ({ ...node(id, x, 'deployment:artifact'), type: 'dep-artifact' }) as unknown as GraphNode;

    it('take the color of their frame, and lines the color of the part they reach', () => {
      const found = tones(
        [artifact('api', 0), artifact('orders', 500)],
        [edge('api', 'orders', 'dep-communication')]
      );
      expect(found).toEqual({
        nodes: { api: 'blue', orders: 'green' },
        edges: { 'api-orders': 'green' },
      });
    });

    it('do not count as another field beside cards', () => {
      const found = tones([node('api', 0), artifact('index', 500)], [edge('api', 'index')]);
      expect(found.nodes).toEqual({ api: 'blue', index: 'green' });
    });
  });

  it.each(VISIBLE_DOMAINS.map(({ id }) => id))(
    'the drawing rules say whether parts of %s take the color of their frame',
    (domain) => {
      const item = listByDomain(domain)[0]!;
      const part = (id: string, x: number) =>
        buildNode(
          item,
          id,
          { x, y: 0 },
          { catalogId: item.id, domain, label: id, tags: [] },
          [],
          []
        );
      const frames = [frame('left', 0, 'blue', 900), frame('right', 1000, 'green', 900)].map(
        (f) => ({ ...f, height: 900 })
      );
      const colored = tones([part('a', 0), part('b', 1000)], [], frames).nodes;
      const named = KEEP_IT_READABLE.join('\n').match(/Parts of (.*?) then take the color/)?.[1];
      expect(named).toBeDefined();
      expect(named!.includes(`\`${domain.replace(/^infra-.*/, 'infra-*')}\``)).toBe(
        Object.keys(colored).length > 0
      );
    }
  );

  it('keeps the line color when it tells the kinds apart', () => {
    const found = tones(NODES, [...EDGES, edge('db', 'api', 'be-publishes-to')]);
    expect(found.edges).toEqual({});
    expect(found.nodes).toMatchObject({ api: 'blue' });
  });

  describe('a color the user picked', () => {
    const pick = <T extends GraphNode | GraphEdge>(item: T, color: FrameColor) =>
      ({ ...item, data: { ...item.data, color } }) as T;

    it('wins over the frame, and automatic lines follow the picked part', () => {
      const found = tones([NODES[0]!, pick(NODES[1]!, 'red'), NODES[2]!]);
      expect(found.nodes).toEqual({ api: 'blue', index: 'red', db: 'neutral' });
      expect(found.edges).toMatchObject({ 'api-index': 'red', 'index-api': 'blue' });
    });

    it('on a line wins over the part it reaches', () => {
      const found = tones(NODES, [pick(EDGES[0]!, 'purple'), ...EDGES.slice(1)]);
      expect(found.edges).toMatchObject({ 'api-index': 'purple', 'index-api': 'blue' });
    });

    it('works on any shape without frames and leaves the rest alone', () => {
      const steps = ['a', 'b', 'c'].map((id, i) => ({
        ...node(id, i * 500, 'flowchart:process'),
        type: 'fc-step',
      })) as unknown as GraphNode[];
      const lines = [edge('a', 'b', 'fc-flow'), edge('b', 'c', 'fc-flow')];
      const found = tones([steps[0]!, pick(steps[1]!, 'green'), steps[2]!], lines, []);
      expect(found).toEqual({ nodes: { b: 'green' }, edges: { 'a-b': 'green' } });
    });

    it('on a part does not recolor lines whose color tells the kinds apart', () => {
      const lines = [...EDGES, edge('db', 'api', 'be-publishes-to')];
      expect(tones([pick(NODES[0]!, 'red'), NODES[1]!, NODES[2]!], lines).edges).toEqual({});
    });
  });

  it('colors reads and writes, which differ by line style', () => {
    const lines = [edge('api', 'index', 'be-reads'), edge('db', 'index', 'be-writes')];
    expect(tones(NODES, lines).edges).toEqual({ 'api-index': 'green', 'db-index': 'green' });
  });
});
