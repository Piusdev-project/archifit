import type { GraphEdge, GraphNode } from '@/types/playground';

import { highlightOf, usedNodeKinds } from '../highlight';

const node = (id: string, over: object = {}) =>
  ({
    id,
    position: { x: 0, y: 0 },
    data: { catalogId: 'langgraph:llm-call', domain: 'langgraph', label: id, tags: [] },
    ...over,
  }) as GraphNode;
const edge = (source: string, target: string, kind = 'lg-data') =>
  ({ id: `${source}${target}`, source, target, data: { kind } }) as GraphEdge;

const ids = (r: ReturnType<typeof highlightOf>) =>
  r && { nodes: [...r.nodeIds].sort(), edges: [...r.edgeIds].sort() };

describe('highlightOf', () => {
  const nodes = [node('a'), node('b'), node('c'), node('d')];
  const edges = [edge('a', 'b'), edge('b', 'c', 'lg-error'), edge('c', 'd')];

  it('a node keeps its edges and neighbors', () => {
    expect(ids(highlightOf({ type: 'node', id: 'b' }, nodes, edges))).toEqual({
      nodes: ['a', 'b', 'c'],
      edges: ['ab', 'bc'],
    });
  });

  it('an edge keeps only its two ends', () => {
    expect(ids(highlightOf({ type: 'edge', id: 'cd' }, nodes, edges))).toEqual({
      nodes: ['c', 'd'],
      edges: ['cd'],
    });
  });

  it('a legend edge kind keeps every edge of that kind', () => {
    expect(ids(highlightOf({ type: 'edge-kind', id: 'lg-data' }, nodes, edges))).toEqual({
      nodes: ['a', 'b', 'c', 'd'],
      edges: ['ab', 'cd'],
    });
  });

  it('a legend node kind keeps only those nodes, no edges', () => {
    const mixed = [
      ...nodes,
      node('t', { data: { ...nodes[0].data, catalogId: 'langgraph:tool-node' } }),
    ];
    expect(
      ids(highlightOf({ type: 'node-kind', id: 'langgraph:tool-node' }, mixed, edges))
    ).toEqual({ nodes: ['t'], edges: [] });
  });

  it('a container stays with its inner nodes and does not fade for one of them', () => {
    const lane = node('lane', {
      type: 'act-partition',
      position: { x: -20, y: -60 },
      data: {
        catalogId: 'activity:swimlane',
        domain: 'activity',
        label: 'lane',
        tags: [],
        width: 400,
        height: 400,
      },
    });
    const far = node('far', { position: { x: 2000, y: 0 } });
    const all = [lane, node('in'), far];
    const link = [edge('in', 'far')];
    const whole = { nodes: ['far', 'in', 'lane'], edges: ['infar'] };
    expect(ids(highlightOf({ type: 'node', id: 'lane' }, all, link))).toEqual(whole);
    expect(ids(highlightOf({ type: 'node', id: 'in' }, all, link))).toEqual(whole);
  });

  it('highlights nothing for a deleted target', () => {
    expect(highlightOf({ type: 'node', id: 'gone' }, nodes, edges)).toBeNull();
  });

  it('a variant with its own icon is a separate legend kind', () => {
    const component = (id: string, variant: string) =>
      node(id, {
        data: { catalogId: 'backend:component', domain: 'backend', label: id, tags: [], variant },
      });
    const parts = [
      component('db', 'data'),
      component('job', 'infrastructure'),
      component('x', 'data'),
    ];
    const kinds = usedNodeKinds(parts);
    expect(kinds).toHaveLength(2);
    expect(ids(highlightOf({ type: 'node-kind', id: kinds[0]! }, parts, []))?.nodes).toEqual([
      'db',
      'x',
    ]);
  });
});
