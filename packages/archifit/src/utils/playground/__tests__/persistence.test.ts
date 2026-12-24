import type { FragmentNodeData, GraphEdge, GraphNode } from '@/types/playground';

import { DOMAIN_META } from '../catalog';
import { navigabilityEnds } from '../edges';
import { exportSnapshot, parseSnapshot } from '../persistence';
import { fragmentTag } from '../sequence';

// 테스트 픽스처 생성기 — 간단한 노드/엣지 두 쌍.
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

describe('persistence — exportSnapshot + parseSnapshot 라운드트립', () => {
  it('노드/엣지를 보존한다', () => {
    const nodes = makeNodes();
    const edges = makeEdges();
    const snap = exportSnapshot(nodes, edges);
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(snap)));
    expect(parsed.version).toBe(2);
    // 구조 동등성 비교 — 키 순서는 비교 대상 아님.
    expect(parsed.nodes).toEqual(nodes);
    expect(parsed.edges).toEqual(edges);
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

  it('변형과 LLM 설정을 되살린다', () => {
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
  ])('형식이 틀린 %j 는 그 값만 버리고 그림을 연다', (bad) => {
    const { data } = parseSnapshot(llmNode(bad)).nodes[0]!;
    expect([data.variant, data.usesLLM, data.llm]).toEqual([undefined, undefined, undefined]);
  });

  it('snapshot 깊은 복제 — 원본 배열 mutation 이 export 결과에 영향 없음', () => {
    const nodes = makeNodes();
    const edges = makeEdges();
    const snap = exportSnapshot(nodes, edges);
    nodes[0].data.label = 'CHANGED';
    expect(snap.nodes[0].data.label).toBe('LLM Call');
  });

  it('frames 를 라운드트립 보존한다', () => {
    const frames = [
      {
        id: 'frame_1',
        position: { x: 10, y: 20 },
        width: 300,
        height: 200,
        label: '프레임 1',
        color: 'blue' as const,
      },
    ];
    const snap = exportSnapshot([], [], [], [], frames);
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(snap)));
    expect(parsed.frames).toEqual(frames);
  });

  it('칸 정보가 없는 옛 UML class 노드는 빈 속성·연산 칸으로 열린다', () => {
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
  ])('연관 끝 multiplicity %s 는 가져올 때 유지=%s', (multiplicity, kept) => {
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

  it('frames 누락(구버전) 시 빈 배열로 복원', () => {
    const parsed = parseSnapshot({ version: 2, nodes: [], edges: [] });
    expect(parsed.frames).toEqual([]);
  });

  it('frame color 가 유효하지 않으면 거부', () => {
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

describe('persistence — parseSnapshot 검증 실패 케이스', () => {
  it('version 이 2 가 아니면 거부', () => {
    expect(() => parseSnapshot({ version: 1, nodes: [], edges: [] })).toThrow();
  });

  it('객체가 아닌 입력 거부', () => {
    expect(() => parseSnapshot(null)).toThrow();
    expect(() => parseSnapshot('string')).toThrow();
  });

  it('노드 id 누락 시 거부', () => {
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

  it('노드 id 중복 거부', () => {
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

  it('C4 element 의 알 수 없는 c4Kind 와 boundary 거부', () => {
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

  it('알 수 없는 EdgeKind 거부', () => {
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

  it('dangling edge source 거부', () => {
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

  it('엣지 id 중복 거부', () => {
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

  it('비-숫자 position 거부', () => {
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

  it('NaN position 거부', () => {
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

// 304d40eb 이전 저장본은 sourceHandle / targetHandle 이 없어 RF 가 모두 'top'
// 핸들로 fallback 했다 → 모든 엣지가 top → top 으로 보이는 회귀. parseSnapshot 이
// 노드 상대 위치로 closest 핸들 한 쌍을 추정해 채워야 한다.
describe('persistence — legacy 엣지 핸들 마이그레이션', () => {
  const legacyNode = (id: string, x: number, y: number): unknown => ({
    id,
    data: { catalogId: 'langgraph:llm-call', domain: 'langgraph', label: id, tags: [] },
    position: { x, y },
  });

  it('가로 우방향: source=right, target=left', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 0, 0), legacyNode('b', 400, 0)],
      edges: [{ id: 'e1', source: 'a', target: 'b', data: { kind: 'lg-data' } }],
    });
    expect(parsed.edges[0].sourceHandle).toBe('right');
    expect(parsed.edges[0].targetHandle).toBe('left');
  });

  it('가로 좌방향: source=left, target=right', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 400, 0), legacyNode('b', 0, 0)],
      edges: [{ id: 'e1', source: 'a', target: 'b', data: { kind: 'lg-data' } }],
    });
    expect(parsed.edges[0].sourceHandle).toBe('left');
    expect(parsed.edges[0].targetHandle).toBe('right');
  });

  it('세로 아래방향: source=bottom, target=top', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 0, 0), legacyNode('b', 0, 400)],
      edges: [{ id: 'e1', source: 'a', target: 'b', data: { kind: 'lg-data' } }],
    });
    expect(parsed.edges[0].sourceHandle).toBe('bottom');
    expect(parsed.edges[0].targetHandle).toBe('top');
  });

  it('이미 핸들이 있으면 덮어쓰지 않는다', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 0, 0), legacyNode('b', 400, 0)],
      edges: [
        {
          id: 'e1',
          source: 'a',
          target: 'b',
          // 사용자가 의도해서 top → bottom 으로 연결한 경우
          sourceHandle: 'top',
          targetHandle: 'bottom',
          data: { kind: 'lg-data' },
        },
      ],
    });
    expect(parsed.edges[0].sourceHandle).toBe('top');
    expect(parsed.edges[0].targetHandle).toBe('bottom');
  });

  it('한쪽만 비어 있으면 비어 있는 쪽만 채운다', () => {
    const parsed = parseSnapshot({
      version: 2,
      nodes: [legacyNode('a', 0, 0), legacyNode('b', 400, 0)],
      edges: [
        {
          id: 'e1',
          source: 'a',
          target: 'b',
          sourceHandle: 'top',
          // targetHandle 없음
          data: { kind: 'lg-data' },
        },
      ],
    });
    expect(parsed.edges[0].sourceHandle).toBe('top');
    expect(parsed.edges[0].targetHandle).toBe('left');
  });
});

describe('persistence — 엣지 메타데이터 / 확장 EdgeKind', () => {
  it('routerCondition·maxIterations 등 EdgeData 부가 필드를 라운드트립 보존', () => {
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

  it('ERD 관계선의 알 수 없는 cardinality 는 그 끝만 버린다', () => {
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

  it('association 양 끝의 navigability 는 내보내고 가져와도 남고, 알 수 없는 값은 그 끝만 버린다', () => {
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

  it('navigability 를 적지 않은 association 은 도착 쪽에만 열린 화살촉이 붙는다', () => {
    const edges: GraphEdge[] = [
      { id: 'edge_old', source: 'node_a', target: 'node_b', data: { kind: 'uml-association' } },
    ];
    const parsed = parseSnapshot(JSON.parse(JSON.stringify(exportSnapshot(makeNodes(), edges))));
    expect(navigabilityEnds(parsed.edges[0].data)).toEqual(['unspecified', 'navigable']);
  });

  it('LangGraph 확장 EdgeKind(lg-cycle 등)도 검증을 통과한다', () => {
    const nodes = makeNodes();
    const edges: GraphEdge[] = [
      { id: 'edge_cycle', source: 'node_a', target: 'node_b', data: { kind: 'lg-cycle' } },
    ];
    const snap = exportSnapshot(nodes, edges);
    expect(() => parseSnapshot(JSON.parse(JSON.stringify(snap)))).not.toThrow();
  });

  it('order 가 빠진 시퀀스 메시지는 있는 행 다음 번호를 받고, 잘못된 order 는 거부한다', () => {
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

  it('break · critical operator 와 loop 의 반복 횟수는 내보내고 가져와도 남고, 잘못된 횟수는 거부한다', () => {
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

  it('create · destroy 메시지는 내보내고 가져와도 종류와 행이 남는다', () => {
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

  it('History pseudostate, internal transition, region 수는 내보내고 가져와도 남고, 그 칸이 없는 옛 파일도 열린다', () => {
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
          label: '재생 중',
          activities: {
            entry: '',
            do: '재생',
            exit: '',
            internal: [{ event: 'volumeUp', guard: '볼륨 < 10', action: '볼륨 올림' }],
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
          label: '켜짐',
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

  it('DOMAIN_META 의 모든 도메인 노드를 가져오기가 통과시킨다', () => {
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
