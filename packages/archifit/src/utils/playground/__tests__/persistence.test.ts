import type { FragmentNodeData, GraphEdge, GraphNode } from '@/types/playground';

import { buildNode } from '../buildNode';
import { DOMAIN_META, listByDomain } from '../catalog';
import { navigabilityEnds } from '../edges';
import { exportSnapshot, parseSnapshot } from '../persistence';
import { fragmentTag } from '../sequence';

// Test fixture builders: a simple node pair and edge.
function makeNodes(): GraphNode[] {
  return [
    {
      id: 'node_a',
      data: {
        catalogId: 'langgraph:llm-call',
        domain: 'langgraph',
        label: 'LLM Call',
        tags: ['llm'],
      },
      position: { x: 100, y: 200 },
    },
    {
      id: 'node_b',
      data: {
        catalogId: 'backend:service',
        domain: 'backend',
        label: 'Service',
        description: 'core service',
        tags: ['svc'],
        framework: 'nestjs',
      },
      position: { x: 300, y: 400 },
    },
  ];
}

function makeEdges(): GraphEdge[] {
  return [
    {
      id: 'edge_1',
      source: 'node_a',
      target: 'node_b',
      sourceHandle: 'right',
      targetHandle: 'left',
      data: { kind: 'lg-data', label: 'invoke' },
    },
  ];
}

describe('persistence: exportSnapshot + parseSnapshot round trip', () => {
  it('preserves nodes and edges', () => {
    const nodes = makeNodes();
    const edges = makeEdges();
    const snap = exportSnapshot(nodes, edges);
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(snap)));
    expect(parsed.version).toBe(2);
    // Structural equality: key order is not compared.
    expect(parsed.nodes).toEqual(nodes);
    expect(parsed.edges).toEqual(edges);
  });

  it.each([
    ['flowchart', 'step'],
    ['data-flow', 'element'],
  ] as const)('keeps every %s part and rejects an unknown %s', (domain, field) => {
    const nodes = listByDomain(domain).map((item) =>
      buildNode(
        item,
        item.id,
        { x: 0, y: 0 },
        { catalogId: item.id, domain: item.domain, label: item.label, tags: [] },
        [],
        []
      )
    );
    const snap = JSON.parse(JSON.stringify(exportSnapshot(nodes, [])));
    expect(parseSnapshot(snap).nodes).toEqual(nodes);
    snap.nodes[0].data[field] = 'cloud';
    expect(() => parseSnapshot(snap)).toThrow(`data.${field}`);
  });

  const llmNode = (data: object) => ({
    version: 2,
    nodes: [
      {
        id: 'a',
        position: { x: 0, y: 0 },
        data: {
          catalogId: 'langgraph:llm-call',
          domain: 'langgraph',
          label: 'A',
          tags: [],
          ...data,
        },
      },
    ],
    edges: [],
  });

  it('restores variant and LLM settings', () => {
    const data = {
      variant: 'planner',
      usesLLM: true,
      llm: { modelTier: 'large', streamable: true, boundTools: ['search'] },
    };
    expect(parseSnapshot(llmNode(data)).nodes[0]!.data).toMatchObject(data);
  });

  it.each([
    { variant: 3 },
    { usesLLM: 'yes' },
    { llm: null },
    { llm: 'x' },
    { llm: { modelTier: 'huge', streamable: 1, boundTools: [1] } },
  ])('drops only the malformed %j and opens the drawing', (bad) => {
    const { data } = parseSnapshot(llmNode(bad)).nodes[0]!;
    expect([data.variant, data.usesLLM, data.llm]).toEqual([undefined, undefined, undefined]);
  });

  it('snapshot is a deep copy: mutating the source does not change it', () => {
    const nodes = makeNodes();
    const edges = makeEdges();
    const snap = exportSnapshot(nodes, edges);
    nodes[0].data.label = 'CHANGED';
    expect(snap.nodes[0].data.label).toBe('LLM Call');
  });

  it('preserves frames in a round trip', () => {
    const frames = [
      {
        id: 'frame_1',
        position: { x: 10, y: 20 },
        width: 300,
        height: 200,
        label: 'Größe 1',
        color: 'blue' as const,
      },
    ];
    const snap = exportSnapshot([], [], [], [], frames);
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(snap)));
    expect(parsed.frames).toEqual(frames);
  });

  it('opens an old UML class node without members with empty compartments', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [
        {
          id: 'node_old',
          type: 'uml-class',
          position: { x: 0, y: 0 },
          data: { catalogId: 'uml:class', domain: 'uml', label: 'Order', tags: ['class'] },
        },
      ],
      edges: [],
    });
    const [node] = parsed.nodes;
    expect(node.type).toBe('uml-class');
    expect(node.data.members).toEqual({ attributes: [], operations: [] });
  });

  it.each([
    ['1', true],
    ['0..1', true],
    ['*', true],
    ['1..*', true],
    ['2..5', true],
    ['*..1', false],
    ['5..2', false],
    ['many', false],
    ['1..', false],
  ])('association end multiplicity %s on import, kept=%s', (multiplicity, kept) => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: makeNodes(),
      edges: [
        {
          id: 'edge_m',
          source: 'node_a',
          target: 'node_b',
          sourceHandle: 'right',
          targetHandle: 'left',
          data: { kind: 'uml-association', sourceEnd: { multiplicity, role: 'owner' } },
        },
      ],
    });
    expect(parsed.edges[0].data.sourceEnd).toEqual(
      kept ? { multiplicity, role: 'owner' } : { role: 'owner' }
    );
  });

  it('restores missing frames (old version) as an empty array', () => {
    const parsed = parseSnapshot({ version: 2, nodes: [], edges: [] });
    expect(parsed.frames).toEqual([]);
  });

  it('rejects an invalid frame color', () => {
    expect(() =>
      parseSnapshot({
        version: 2,
        nodes: [],
        edges: [],
        frames: [
          { id: 'f', position: { x: 0, y: 0 }, width: 10, height: 10, label: 'x', color: 'pink' },
        ],
      })
    ).toThrow();
  });
});

describe('persistence: parseSnapshot validation failures', () => {
  it('rejects a version other than 2', () => {
    expect(() => parseSnapshot({ version: 1, nodes: [], edges: [] })).toThrow();
  });

  it('rejects non-object input', () => {
    expect(() => parseSnapshot(null)).toThrow();
    expect(() => parseSnapshot('string')).toThrow();
  });

  it('rejects a missing node id', () => {
    expect(() =>
      parseSnapshot({
        version: 2,
        nodes: [
          {
            data: { catalogId: 'x', domain: 'langgraph', label: 'L', tags: [] },
            position: { x: 0, y: 0 },
          },
        ],
        edges: [],
      })
    ).toThrow();
  });

  it('rejects duplicate node ids', () => {
    expect(() =>
      parseSnapshot({
        version: 2,
        nodes: [
          {
            id: 'dup',
            data: { catalogId: 'x', domain: 'langgraph', label: 'L', tags: [] },
            position: { x: 0, y: 0 },
          },
          {
            id: 'dup',
            data: { catalogId: 'x', domain: 'langgraph', label: 'M', tags: [] },
            position: { x: 1, y: 1 },
          },
        ],
        edges: [],
      })
    ).toThrow();
  });

  it('rejects unknown c4Kind and boundary on a C4 element', () => {
    const node = (type: string, data: Record<string, unknown>) => ({
      version: 2,
      nodes: [
        {
          id: 'node_c4',
          type,
          data: { catalogId: 'c4:container', domain: 'c4', label: 'L', tags: [], ...data },
          position: { x: 0, y: 0 },
        },
      ],
      edges: [],
    });
    expect(() => parseSnapshot(node('c4-element', { c4Kind: 'c4-queue' }))).toThrow(/c4Kind/);
    expect(() =>
      parseSnapshot(node('c4-boundary', { boundary: 'c4-zone', width: 100, height: 100 }))
    ).toThrow(/boundary/);
  });

  it('rejects an unknown EdgeKind', () => {
    expect(() =>
      parseSnapshot({
        version: 2,
        nodes: [
          {
            id: 'n1',
            data: { catalogId: 'x', domain: 'langgraph', label: 'L', tags: [] },
            position: { x: 0, y: 0 },
          },
          {
            id: 'n2',
            data: { catalogId: 'x', domain: 'langgraph', label: 'M', tags: [] },
            position: { x: 0, y: 0 },
          },
        ],
        edges: [
          {
            id: 'e1',
            source: 'n1',
            target: 'n2',
            data: { kind: 'totally-unknown' },
          },
        ],
      })
    ).toThrow();
  });

  it('rejects a dangling edge source', () => {
    expect(() =>
      parseSnapshot({
        version: 2,
        nodes: [
          {
            id: 'n1',
            data: { catalogId: 'x', domain: 'langgraph', label: 'L', tags: [] },
            position: { x: 0, y: 0 },
          },
        ],
        edges: [
          {
            id: 'e1',
            source: 'missing',
            target: 'n1',
            data: { kind: 'lg-data' },
          },
        ],
      })
    ).toThrow();
  });

  it('rejects duplicate edge ids', () => {
    expect(() =>
      parseSnapshot({
        version: 2,
        nodes: [
          {
            id: 'n1',
            data: { catalogId: 'x', domain: 'langgraph', label: 'L', tags: [] },
            position: { x: 0, y: 0 },
          },
          {
            id: 'n2',
            data: { catalogId: 'x', domain: 'langgraph', label: 'M', tags: [] },
            position: { x: 0, y: 0 },
          },
        ],
        edges: [
          { id: 'e1', source: 'n1', target: 'n2', data: { kind: 'lg-data' } },
          { id: 'e1', source: 'n2', target: 'n1', data: { kind: 'lg-data' } },
        ],
      })
    ).toThrow();
  });

  it('rejects a non-numeric position', () => {
    expect(() =>
      parseSnapshot({
        version: 2,
        nodes: [
          {
            id: 'n1',
            data: { catalogId: 'x', domain: 'langgraph', label: 'L', tags: [] },
            position: { x: 'abc', y: 0 },
          },
        ],
        edges: [],
      })
    ).toThrow();
  });

  it('rejects a NaN position', () => {
    expect(() =>
      parseSnapshot({
        version: 2,
        nodes: [
          {
            id: 'n1',
            data: { catalogId: 'x', domain: 'langgraph', label: 'L', tags: [] },
            position: { x: Number.NaN, y: 0 },
          },
        ],
        edges: [],
      })
    ).toThrow();
  });
});

// Saves made before 304d40eb lack sourceHandle / targetHandle, so RF fell back to the 'top'
// handle for all of them → every edge showed as top → top. parseSnapshot must infer the
// closest handle pair from the relative node positions.
describe('persistence: legacy edge handle migration', () => {
  const legacyNode = (id: string, x: number, y: number): unknown => ({
    id,
    data: { catalogId: 'langgraph:llm-call', domain: 'langgraph', label: id, tags: [] },
    position: { x, y },
  });

  it('rightward: source=right, target=left', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 0, 0), legacyNode('b', 400, 0)],
      edges: [{ id: 'e1', source: 'a', target: 'b', data: { kind: 'lg-data' } }],
    });
    expect(parsed.edges[0].sourceHandle).toBe('right');
    expect(parsed.edges[0].targetHandle).toBe('left');
  });

  it('leftward: source=left, target=right', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 400, 0), legacyNode('b', 0, 0)],
      edges: [{ id: 'e1', source: 'a', target: 'b', data: { kind: 'lg-data' } }],
    });
    expect(parsed.edges[0].sourceHandle).toBe('left');
    expect(parsed.edges[0].targetHandle).toBe('right');
  });

  it('downward: source=bottom, target=top', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 0, 0), legacyNode('b', 0, 400)],
      edges: [{ id: 'e1', source: 'a', target: 'b', data: { kind: 'lg-data' } }],
    });
    expect(parsed.edges[0].sourceHandle).toBe('bottom');
    expect(parsed.edges[0].targetHandle).toBe('top');
  });

  it('does not overwrite existing handles', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 0, 0), legacyNode('b', 400, 0)],
      edges: [
        {
          id: 'e1',
          source: 'a',
          target: 'b',
          // The user connected top → bottom on purpose
          sourceHandle: 'top',
          targetHandle: 'bottom',
          data: { kind: 'lg-data' },
        },
      ],
    });
    expect(parsed.edges[0].sourceHandle).toBe('top');
    expect(parsed.edges[0].targetHandle).toBe('bottom');
  });

  it('fills only the missing side', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 0, 0), legacyNode('b', 400, 0)],
      edges: [
        {
          id: 'e1',
          source: 'a',
          target: 'b',
          sourceHandle: 'top',
          // no targetHandle
          data: { kind: 'lg-data' },
        },
      ],
    });
    expect(parsed.edges[0].sourceHandle).toBe('top');
    expect(parsed.edges[0].targetHandle).toBe('left');
  });
});

describe('persistence: edge metadata / extended EdgeKind', () => {
  it('preserves extra EdgeData fields such as routerCondition and maxIterations', () => {
    const nodes = makeNodes();
    const edges: GraphEdge[] = [
      {
        id: 'edge_meta',
        source: 'node_a',
        target: 'node_b',
        sourceHandle: 'bottom',
        targetHandle: 'top',
        data: {
          kind: 'lg-conditional',
          label: 'branch',
          routerCondition: 'state.ok',
          routerKey: 'ok',
          maxIterations: 3,
          breakWhen: 'done',
          toolName: 'search',
          parallel: true,
          reducer: 'concat',
          messageRole: 'ai',
          interruptReason: 'human',
          streamChannel: 'token',
        },
      },
    ];
    const snap = exportSnapshot(nodes, edges);
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(snap)));
    expect(parsed.edges[0].data).toEqual(edges[0].data);
  });

  it('drops only the end with unknown cardinality on an ERD relationship', () => {
    const edges: GraphEdge[] = [
      {
        id: 'edge_rel',
        source: 'node_a',
        target: 'node_b',
        data: { kind: 'erd-identifying', sourceCardinality: 'one' },
      },
    ];
    const snap = JSON.parse(JSON.stringify(exportSnapshot(makeNodes(), edges)));
    snap.edges[0].data.targetCardinality = 'several';
    expect(parseSnapshot(snap).edges[0].data).toEqual({
      kind: 'erd-identifying',
      sourceCardinality: 'one',
    });
  });

  it('keeps association navigability in a round trip, drops unknown values', () => {
    const edges: GraphEdge[] = [
      {
        id: 'edge_assoc',
        source: 'node_a',
        target: 'node_b',
        data: {
          kind: 'uml-association',
          sourceNavigability: 'non-navigable',
          targetNavigability: 'unspecified',
        },
      },
    ];
    const snap = JSON.parse(JSON.stringify(exportSnapshot(makeNodes(), edges)));
    expect(parseSnapshot(snap).edges[0].data).toEqual(edges[0].data);

    snap.edges[0].data.targetNavigability = 'both';
    expect(parseSnapshot(snap).edges[0].data).toEqual({
      kind: 'uml-association',
      sourceNavigability: 'non-navigable',
    });
  });

  it('an association without navigability gets an open arrow at the target only', () => {
    const edges: GraphEdge[] = [
      { id: 'edge_old', source: 'node_a', target: 'node_b', data: { kind: 'uml-association' } },
    ];
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(exportSnapshot(makeNodes(), edges))));
    expect(navigabilityEnds(parsed.edges[0].data)).toEqual(['unspecified', 'navigable']);
  });

  it('extended LangGraph EdgeKind (lg-cycle etc.) passes validation', () => {
    const nodes = makeNodes();
    const edges: GraphEdge[] = [
      { id: 'edge_cycle', source: 'node_a', target: 'node_b', data: { kind: 'lg-cycle' } },
    ];
    const snap = exportSnapshot(nodes, edges);
    expect(() => parseSnapshot(JSON.parse(JSON.stringify(snap)))).not.toThrow();
  });

  it('numbers a message without order after the last row, rejects a bad order', () => {
    const lifeline = (id: string, x: number): GraphNode => ({
      id,
      type: 'seq-lifeline',
      data: { catalogId: 'sequence:lifeline', domain: 'sequence', label: id, tags: [], rows: 4 },
      position: { x, y: 0 },
    });
    const nodes = [lifeline('node_a', 0), lifeline('node_b', 250)];
    const edges: GraphEdge[] = [
      { id: 'edge_late', source: 'node_a', target: 'node_b', data: { kind: 'seq-sync', order: 3 } },
      { id: 'edge_new', source: 'node_b', target: 'node_a', data: { kind: 'seq-return' } },
    ];
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(exportSnapshot(nodes, edges))));
    expect(parsed.edges.map((e) => e.data.order)).toEqual([3, 4]);

    const bad = JSON.parse(JSON.stringify(exportSnapshot(nodes, edges)));
    bad.edges[0].data.order = 1.5;
    expect(() => parseSnapshot(bad)).toThrow(/order/);
  });

  it('keeps break, critical and loop bounds in a round trip, rejects bad bounds', () => {
    const fragment = (
      id: string,
      data: Pick<FragmentNodeData, 'operator' | 'loop'>
    ): GraphNode => ({
      id,
      type: 'seq-fragment',
      data: {
        catalogId: 'sequence:fragment',
        domain: 'sequence',
        label: id,
        tags: [],
        operands: [{ guard: '', rows: 2 }],
        width: 300,
        ...data,
      },
      position: { x: 0, y: 0 },
    });
    const nodes = [
      fragment('node_break', { operator: 'break' }),
      fragment('node_critical', { operator: 'critical' }),
      fragment('node_loop', { operator: 'loop', loop: { min: 1, max: 3 } }),
      fragment('node_open', { operator: 'loop', loop: { min: 0, max: '*' } }),
    ];
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(exportSnapshot(nodes, []))));
    expect(
      parsed.nodes.map((n) => (n.type === 'seq-fragment' ? fragmentTag(n.data) : null))
    ).toEqual(['break', 'critical', 'loop(1,3)', 'loop(0,*)']);

    const bad = JSON.parse(JSON.stringify(exportSnapshot(nodes, [])));
    bad.nodes[2].data.loop = { min: 3, max: 1 };
    expect(() => parseSnapshot(bad)).toThrow(/loop/);
  });

  it('keeps kind and row of create and destroy messages in a round trip', () => {
    const lifeline = (id: string, x: number): GraphNode => ({
      id,
      type: 'seq-lifeline',
      data: { catalogId: 'sequence:lifeline', domain: 'sequence', label: id, tags: [], rows: 4 },
      position: { x, y: 0 },
    });
    const nodes = [lifeline('node_a', 0), lifeline('node_b', 250)];
    const edges: GraphEdge[] = [
      {
        id: 'edge_new',
        source: 'node_a',
        target: 'node_b',
        data: { kind: 'seq-create', order: 0 },
      },
      {
        id: 'edge_end',
        source: 'node_a',
        target: 'node_b',
        data: { kind: 'seq-destroy', order: 2 },
      },
    ];
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(exportSnapshot(nodes, edges))));
    expect(parsed.edges.map((e) => [e.data.kind, e.data.order])).toEqual([
      ['seq-create', 0],
      ['seq-destroy', 2],
    ]);
  });

  it('keeps History, internal transitions and regions, opens old files without them', () => {
    const base = { domain: 'state-machine' as const, tags: [] };
    const nodes: GraphNode[] = [
      {
        id: 'node_h',
        type: 'sm-pseudo',
        data: {
          ...base,
          catalogId: 'state-machine:deep-history',
          label: 'H*',
          pseudo: 'deep-history',
        },
        position: { x: 0, y: 0 },
      },
      {
        id: 'node_s',
        type: 'sm-state',
        data: {
          ...base,
          catalogId: 'state-machine:state',
          label: 'Playing',
          activities: {
            entry: '',
            do: 'play',
            exit: '',
            internal: [{ event: 'volumeUp', guard: 'volume < 10', action: 'raise volume' }],
          },
        },
        position: { x: 300, y: 0 },
      },
      {
        id: 'node_c',
        type: 'sm-composite',
        data: {
          ...base,
          catalogId: 'state-machine:composite',
          label: 'On',
          width: 400,
          height: 300,
          regions: 2,
        },
        position: { x: 0, y: 200 },
      },
    ];
    const snap = JSON.parse(JSON.stringify(exportSnapshot(nodes, [])));
    expect(parseSnapshot(snap).nodes).toEqual(nodes);

    delete snap.nodes[1].data.activities.internal;
    delete snap.nodes[2].data.regions;
    const legacy = parseSnapshot(snap).nodes;
    expect(legacy[1]!.type === 'sm-state' && legacy[1]!.data.activities.internal).toEqual([]);
    expect(legacy[2]!.type === 'sm-composite' && legacy[2]!.data.regions).toBe(1);
  });

  it('import accepts nodes of every domain in DOMAIN_META', () => {
    const nodes: GraphNode[] = DOMAIN_META.map((m, i) => ({
      id: `node_${m.id}`,
      data: { catalogId: `${m.id}:item`, domain: m.id, label: m.label, tags: [] },
      position: { x: i * 10, y: 0 },
    }));
    const snap = exportSnapshot(nodes, []);
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(snap)));
    expect(parsed.nodes.map((n) => n.data.domain)).toEqual(DOMAIN_META.map((m) => m.id));
  });
});
