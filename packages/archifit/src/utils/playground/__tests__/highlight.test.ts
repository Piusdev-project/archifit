import type { GraphEdge, GraphNode } from '@/types/playground';

import { highlightOf } from '../highlight';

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

  it('노드는 이어진 선과 이웃까지 남긴다', () => {
    expect(ids(highlightOf({ type: 'node', id: 'b' }, nodes, edges))).toEqual({
      nodes: ['a', 'b', 'c'],
      edges: ['ab', 'bc'],
    });
  });

  it('선은 양 끝만 남긴다', () => {
    expect(ids(highlightOf({ type: 'edge', id: 'cd' }, nodes, edges))).toEqual({
      nodes: ['c', 'd'],
      edges: ['cd'],
    });
  });

  it('범례의 선 종류는 그 종류를 모두 남긴다', () => {
    expect(ids(highlightOf({ type: 'edge-kind', id: 'lg-data' }, nodes, edges))).toEqual({
      nodes: ['a', 'b', 'c', 'd'],
      edges: ['ab', 'cd'],
    });
  });

  it('범례의 노드 종류는 선 없이 그 노드만 남긴다', () => {
    const mixed = [
      ...nodes,
      node('t', { data: { ...nodes[0].data, catalogId: 'langgraph:tool-node' } }),
    ];
    expect(
      ids(highlightOf({ type: 'node-kind', id: 'langgraph:tool-node' }, mixed, edges))
    ).toEqual({ nodes: ['t'], edges: [] });
  });

  it('감싸는 부품은 안에 놓인 노드와 함께 남고, 안의 노드를 가리켜도 흐려지지 않는다', () => {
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

  it('지워진 대상은 강조하지 않는다', () => {
    expect(highlightOf({ type: 'node', id: 'gone' }, nodes, edges)).toBeNull();
  });
});
