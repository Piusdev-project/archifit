import type { Domain, EdgeData, EdgeKind, Navigability } from '@/types/playground';

// 엣지 시각 + ELK 가중치 메타데이터. SVG stroke 는 CSS 변수 직접 참조.
export interface EdgeMeta {
  kind: EdgeKind;
  domain: Domain;
  // 한국어 의미명 (Property Panel · palette tooltip)
  label: string;
  // SVG stroke 색 — globals.css 의 CSS 변수 사용
  stroke: string;
  // SVG strokeDasharray. 미지정 시 실선.
  dash?: string;
  // SVG markerEnd 종류 (diamond=채움/composition, diamond-open=빈/aggregation,
  // fork=겹화살촉/여러 갈래로 나눔, join=막대에 닿는 화살촉/한곳에 모음,
  // ball-socket=요구 쪽 socket 이 제공 쪽 공을 감싼 assembly, none=끝 표시 없음)
  marker:
    | 'arrow'
    | 'open'
    | 'diamond'
    | 'diamond-open'
    | 'triangle'
    | 'fork'
    | 'join'
    | 'ball-socket'
    | 'none';
  // ELK layered priority (높을수록 더 강한 정렬 영향)
  weight: number;
  associationEnds?: true;
  // 양 끝에 data.sourceCardinality · targetCardinality 의 Crow's foot 을 그린다.
  cardinalityEnds?: true;
  // marker 대신 양 끝에 data.sourceNavigability · targetNavigability 의 열린 화살촉이나 x 를 그린다.
  // marker 는 값이 없을 때의 도착 쪽 모양이라 선 견본과 갤러리 그림이 쓴다.
  navigabilityEnds?: true;
  // 시퀀스 메시지. Lifeline 사이를 가로로 잇고 세로 위치는 data.order 가 정한다.
  sequence?: true;
  // 라벨을 data.label 대신 이 칸들로 만든다. 예: `event [guard] / action`, `설명 [기술]`
  labelFields?: ReadonlyArray<LabelField>;
  // 라벨 앞에 늘 붙는 UML keyword. 예: «deploy»
  keyword?: string;
}

export type LabelField = 'event' | 'guard' | 'action' | 'description' | 'technology';

export const EDGE_META: Record<EdgeKind, EdgeMeta> = {
  // ===== LangGraph (3) =====
  'lg-data': {
    kind: 'lg-data',
    domain: 'langgraph',
    label: 'data',
    stroke: 'var(--xyflow-primary)',
    marker: 'arrow',
    weight: 10,
  },
  // 갈림길이라 빈 다이아몬드. 점선은 cycle 이 쓴다.
  'lg-conditional': {
    kind: 'lg-conditional',
    domain: 'langgraph',
    label: 'conditional',
    stroke: 'var(--xyflow-accent)',
    marker: 'diamond-open',
    weight: 8,
  },
  'lg-error': {
    kind: 'lg-error',
    domain: 'langgraph',
    label: 'error',
    stroke: 'var(--xyflow-error)',
    dash: '2 4',
    marker: 'arrow',
    weight: 2,
  },
  // 도구 호출 — LLM 노드가 외부 tool 을 invoke 할 때
  'lg-tool-invoke': {
    kind: 'lg-tool-invoke',
    domain: 'langgraph',
    label: 'Tool call',
    stroke: 'var(--xyflow-creative)',
    marker: 'diamond',
    weight: 8,
  },
  // 도구 결과 — tool 노드가 호출 결과를 LLM 으로 되돌릴 때
  'lg-tool-result': {
    kind: 'lg-tool-result',
    domain: 'langgraph',
    label: 'Tool result',
    stroke: 'var(--xyflow-creative)',
    marker: 'open',
    weight: 8,
  },
  // 사이클 — retry / 자가 수정 루프 표현 (점선)
  'lg-cycle': {
    kind: 'lg-cycle',
    domain: 'langgraph',
    label: 'Cycle (retry)',
    stroke: 'var(--xyflow-signal)',
    dash: '6 4',
    marker: 'arrow',
    weight: 4,
  },
  // Fan-Out — 단일 노드에서 여러 병렬 분기로 분산
  'lg-fan-out': {
    kind: 'lg-fan-out',
    domain: 'langgraph',
    label: 'Fan-Out',
    stroke: 'var(--xyflow-primary)',
    marker: 'fork',
    weight: 7,
  },
  // Fan-In — 병렬 분기 결과를 단일 노드로 병합
  'lg-fan-in': {
    kind: 'lg-fan-in',
    domain: 'langgraph',
    label: 'Fan-In',
    stroke: 'var(--xyflow-primary)',
    marker: 'join',
    weight: 7,
  },
  // Hand-Off — 에이전트 간 제어권 인계
  'lg-handoff': {
    kind: 'lg-handoff',
    domain: 'langgraph',
    label: 'Hand-Off',
    stroke: 'var(--xyflow-creative)',
    marker: 'triangle',
    weight: 6,
  },
  // Interrupt — human-in-loop 중단 게이트
  'lg-interrupt': {
    kind: 'lg-interrupt',
    domain: 'langgraph',
    label: 'Interrupt',
    stroke: 'var(--xyflow-creative)',
    dash: '8 4 2 4',
    marker: 'arrow',
    weight: 5,
  },
  // Stream — 토큰/이벤트 스트리밍 채널 (희미한 점선, 보조적 흐름 표기)
  'lg-stream': {
    kind: 'lg-stream',
    domain: 'langgraph',
    label: 'Stream',
    stroke: 'var(--xyflow-success)',
    dash: '1 3',
    marker: 'open',
    weight: 1,
  },

  // ===== Backend (4) =====
  // UML dependency 와 같은 점선 열린 화살촉
  'be-depends-on': {
    kind: 'be-depends-on',
    domain: 'backend',
    label: 'depends on',
    stroke: 'var(--xyflow-muted)',
    dash: '4 4',
    marker: 'open',
    weight: 10,
  },
  'be-calls': {
    kind: 'be-calls',
    domain: 'backend',
    label: 'calls',
    stroke: 'var(--xyflow-accent)',
    marker: 'arrow',
    weight: 9,
  },
  'be-implements': {
    kind: 'be-implements',
    domain: 'backend',
    label: 'implements',
    stroke: 'var(--xyflow-primary)',
    dash: '4 4',
    marker: 'triangle',
    weight: 5,
  },
  // 기다리지 않는 메시지라 infra-async 와 같은 점선
  'be-publishes-to': {
    kind: 'be-publishes-to',
    domain: 'backend',
    label: 'publishes to',
    stroke: 'var(--xyflow-creative)',
    dash: '6 4',
    marker: 'arrow',
    weight: 6,
  },

  // ===== Infra (4) =====
  'infra-rest': {
    kind: 'infra-rest',
    domain: 'infra-aws', // 도메인은 임의 (인프라 공통)
    label: 'REST',
    stroke: 'var(--xyflow-accent)',
    marker: 'arrow',
    weight: 10,
  },
  'infra-grpc': {
    kind: 'infra-grpc',
    domain: 'infra-aws',
    label: 'gRPC',
    stroke: 'var(--xyflow-primary)',
    marker: 'open',
    weight: 10,
  },
  'infra-async': {
    kind: 'infra-async',
    domain: 'infra-aws',
    label: 'Async (Queue)',
    stroke: 'var(--xyflow-creative)',
    dash: '6 4',
    marker: 'arrow',
    weight: 7,
  },
  'infra-tcp': {
    kind: 'infra-tcp',
    domain: 'infra-aws',
    label: 'TCP',
    stroke: 'var(--xyflow-muted)',
    dash: '2 3',
    marker: 'arrow',
    weight: 9,
  },

  // ===== UML (6) =====
  'uml-association': {
    kind: 'uml-association',
    domain: 'uml',
    label: 'association',
    stroke: 'var(--xyflow-muted)',
    marker: 'open',
    weight: 6,
    associationEnds: true,
    navigabilityEnds: true,
  },
  'uml-inheritance': {
    kind: 'uml-inheritance',
    domain: 'uml',
    label: 'inheritance',
    stroke: 'var(--xyflow-muted)',
    marker: 'triangle',
    weight: 5,
  },
  'uml-dependency': {
    kind: 'uml-dependency',
    domain: 'uml',
    label: 'dependency',
    stroke: 'var(--xyflow-muted)',
    dash: '4 4',
    marker: 'open',
    weight: 4,
  },
  'uml-composition': {
    kind: 'uml-composition',
    domain: 'uml',
    label: 'composition',
    stroke: 'var(--xyflow-muted)',
    marker: 'diamond',
    weight: 6,
    associationEnds: true,
  },
  // realization — interface 를 구현하는 class (점선 + 빈 삼각형, inheritance 와 표기 구분)
  'uml-realization': {
    kind: 'uml-realization',
    domain: 'uml',
    label: 'realization',
    stroke: 'var(--xyflow-muted)',
    dash: '4 4',
    marker: 'triangle',
    weight: 5,
  },
  // aggregation — 약한 소유(생명주기 독립). composition(채운 다이아) 과 빈 다이아로 대비
  'uml-aggregation': {
    kind: 'uml-aggregation',
    domain: 'uml',
    label: 'aggregation',
    stroke: 'var(--xyflow-muted)',
    marker: 'diamond-open',
    weight: 6,
    associationEnds: true,
  },

  // ===== Sequence (6) =====
  'seq-sync': {
    kind: 'seq-sync',
    domain: 'sequence',
    label: 'sync message',
    stroke: 'var(--xyflow-muted)',
    marker: 'arrow',
    weight: 5,
    sequence: true,
  },
  'seq-async': {
    kind: 'seq-async',
    domain: 'sequence',
    label: 'async message',
    stroke: 'var(--xyflow-muted)',
    marker: 'open',
    weight: 5,
    sequence: true,
  },
  'seq-return': {
    kind: 'seq-return',
    domain: 'sequence',
    label: 'return',
    stroke: 'var(--xyflow-muted)',
    dash: '6 4',
    marker: 'open',
    weight: 5,
    sequence: true,
  },
  'seq-self': {
    kind: 'seq-self',
    domain: 'sequence',
    label: 'self message',
    stroke: 'var(--xyflow-muted)',
    marker: 'arrow',
    weight: 5,
    sequence: true,
  },
  // 받는 Lifeline 의 머리 상자에 닿고, 그 Lifeline 은 이 행에서 시작한다.
  'seq-create': {
    kind: 'seq-create',
    domain: 'sequence',
    label: 'create message',
    stroke: 'var(--xyflow-muted)',
    dash: '6 4',
    marker: 'open',
    weight: 5,
    sequence: true,
  },
  // 받는 Lifeline 은 이 행에서 X 로 끝난다.
  'seq-destroy': {
    kind: 'seq-destroy',
    domain: 'sequence',
    label: 'destroy message',
    stroke: 'var(--xyflow-muted)',
    marker: 'arrow',
    weight: 5,
    sequence: true,
  },

  // ===== State Machine (1) =====
  'sm-transition': {
    kind: 'sm-transition',
    domain: 'state-machine',
    label: 'transition',
    stroke: 'var(--xyflow-muted)',
    marker: 'open',
    weight: 6,
    labelFields: ['event', 'guard', 'action'],
  },

  // ===== Activity (1) =====
  'act-flow': {
    kind: 'act-flow',
    domain: 'activity',
    label: 'control flow',
    stroke: 'var(--xyflow-muted)',
    marker: 'open',
    weight: 6,
    labelFields: ['guard'],
  },

  // ===== Component (2) =====
  // 요구하는 쪽에서 제공하는 쪽으로 긋는다. 라벨은 맞물린 interface 이름.
  'cmp-assembly': {
    kind: 'cmp-assembly',
    domain: 'component',
    label: 'assembly connector',
    stroke: 'var(--xyflow-muted)',
    marker: 'ball-socket',
    weight: 6,
  },
  // Component 와 그 lollipop · socket 을 잇는 실선. 제공인지 요구인지는 끝의 모양이 말한다.
  'cmp-interface': {
    kind: 'cmp-interface',
    domain: 'component',
    label: 'interface',
    stroke: 'var(--xyflow-muted)',
    marker: 'none',
    weight: 8,
  },

  // ===== Deployment (2) =====
  'dep-deploy': {
    kind: 'dep-deploy',
    domain: 'deployment',
    label: 'deploy',
    stroke: 'var(--xyflow-muted)',
    dash: '4 4',
    marker: 'open',
    weight: 6,
    keyword: '«deploy»',
  },
  'dep-communication': {
    kind: 'dep-communication',
    domain: 'deployment',
    label: 'communication path',
    stroke: 'var(--xyflow-muted)',
    marker: 'none',
    weight: 6,
  },

  // ===== ERD (2) =====
  // 자식의 PK 가 부모의 PK 를 품으면 식별 관계(실선), FK 가 일반 컬럼이면 비식별 관계(점선).
  'erd-identifying': {
    kind: 'erd-identifying',
    domain: 'erd',
    label: 'identifying relationship',
    stroke: 'var(--xyflow-muted)',
    marker: 'none',
    weight: 8,
    cardinalityEnds: true,
  },
  'erd-non-identifying': {
    kind: 'erd-non-identifying',
    domain: 'erd',
    label: 'non-identifying relationship',
    stroke: 'var(--xyflow-muted)',
    dash: '6 4',
    marker: 'none',
    weight: 6,
    cardinalityEnds: true,
  },

  // ===== C4 (1) =====
  // 무엇을 하는지와 무엇으로 통신하는지를 `설명 [기술]` 로 적는다.
  'c4-relationship': {
    kind: 'c4-relationship',
    domain: 'c4',
    label: 'relationship',
    stroke: 'var(--xyflow-muted)',
    dash: '6 4',
    marker: 'arrow',
    weight: 6,
    labelFields: ['description', 'technology'],
  },
};

// 도메인 별로 사용 가능한 EdgeKind (Property Panel 의 kind select 옵션 구성용).
// Infra 3 종은 AWS/GCP/Azure 모두 공유.
// 범례의 줄. 쓰인 종류를 한 번씩, EDGE_META 의 순서로 낸다.
export function usedEdgeKinds(edges: ReadonlyArray<{ data: Pick<EdgeData, 'kind'> }>): EdgeKind[] {
  const used = new Set(edges.map((e) => e.data.kind));
  return (Object.keys(EDGE_META) as EdgeKind[]).filter((kind) => used.has(kind));
}

export const EDGE_KINDS_BY_DOMAIN: Record<Domain, EdgeKind[]> = {
  langgraph: [
    'lg-data',
    'lg-conditional',
    'lg-error',
    'lg-tool-invoke',
    'lg-tool-result',
    'lg-cycle',
    'lg-fan-out',
    'lg-fan-in',
    'lg-handoff',
    'lg-interrupt',
    'lg-stream',
  ],
  backend: ['be-depends-on', 'be-calls', 'be-implements', 'be-publishes-to'],
  'infra-aws': ['infra-rest', 'infra-grpc', 'infra-async', 'infra-tcp'],
  'infra-gcp': ['infra-rest', 'infra-grpc', 'infra-async', 'infra-tcp'],
  'infra-azure': ['infra-rest', 'infra-grpc', 'infra-async', 'infra-tcp'],
  uml: [
    'uml-association',
    'uml-inheritance',
    'uml-realization',
    'uml-dependency',
    'uml-composition',
    'uml-aggregation',
  ],
  // 디자인 패턴은 UML 클래스 관계를 그대로 사용한다.
  'design-pattern': [
    'uml-association',
    'uml-inheritance',
    'uml-realization',
    'uml-dependency',
    'uml-composition',
    'uml-aggregation',
  ],
  sequence: ['seq-sync', 'seq-async', 'seq-return', 'seq-self', 'seq-create', 'seq-destroy'],
  'state-machine': ['sm-transition'],
  activity: ['act-flow'],
  component: ['cmp-assembly', 'cmp-interface', 'uml-dependency'],
  deployment: ['dep-deploy', 'dep-communication', 'uml-dependency'],
  erd: ['erd-identifying', 'erd-non-identifying'],
  c4: ['c4-relationship'],
};

// source 노드 도메인 → 기본 EdgeKind (drag-connect 시 적용)
export const DEFAULT_EDGE_KIND_BY_DOMAIN: Record<Domain, EdgeKind> = {
  langgraph: 'lg-data',
  backend: 'be-depends-on',
  'infra-aws': 'infra-rest',
  'infra-gcp': 'infra-rest',
  'infra-azure': 'infra-rest',
  uml: 'uml-association',
  'design-pattern': 'uml-association',
  sequence: 'seq-sync',
  'state-machine': 'sm-transition',
  activity: 'act-flow',
  component: 'cmp-interface',
  deployment: 'dep-communication',
  erd: 'erd-non-identifying',
  c4: 'c4-relationship',
};

export const NAVIGABILITIES: readonly Navigability[] = [
  'unspecified',
  'navigable',
  'non-navigable',
];

export function isNavigability(value: unknown): value is Navigability {
  return NAVIGABILITIES.includes(value as Navigability);
}

// [출발 쪽, 도착 쪽]. 빈 값의 기본은 EdgeData 의 sourceNavigability 주석을 따른다.
export function navigabilityEnds(
  data: Pick<EdgeData, 'sourceNavigability' | 'targetNavigability'> | undefined
): [Navigability, Navigability] {
  return [data?.sourceNavigability ?? 'unspecified', data?.targetNavigability ?? 'navigable'];
}

// 칸마다 라벨에 들어가는 모양. 대괄호와 슬래시는 칸에 값이 있을 때만 붙는다.
const LABEL_FIELD_FORMAT: Record<LabelField, (text: string) => string> = {
  event: (t) => t,
  guard: (t) => `[${t}]`,
  action: (t) => `/ ${t}`,
  description: (t) => t,
  technology: (t) => `[${t}]`,
};

// UML `event [guard] / action`, C4 `설명 [기술]`. 칸은 fields 순서로 잇고 빈 칸은 뺀다.
export function formatEdgeLabel(
  data: Pick<EdgeData, LabelField>,
  fields: ReadonlyArray<LabelField>
): string {
  return fields
    .flatMap((field) => {
      const text = data[field];
      return text ? [LABEL_FIELD_FORMAT[field](text)] : [];
    })
    .join(' ');
}

// 캔버스 연결선 가운데에 뜨는 라벨. keyword 와 칸 라벨(또는 자유 라벨)을 잇는다.
export function edgeLabelText(data: EdgeData): string | undefined {
  const meta = EDGE_META[data.kind];
  const text = meta.labelFields ? formatEdgeLabel(data, meta.labelFields) : data.label;
  return [meta.keyword, text].filter(Boolean).join(' ') || undefined;
}
