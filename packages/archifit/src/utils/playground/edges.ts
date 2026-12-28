import type { Domain, EdgeData, EdgeKind, Navigability } from '@/types/playground';

import { ON_DELETE_LABEL } from './erd';

// Edge visuals + ELK weight metadata. SVG stroke refers to CSS variables directly.
export interface EdgeMeta {
  kind: EdgeKind;
  domain: Domain;
  // Meaning name (Property Panel · palette tooltip)
  label: string;
  // Korean name in the legend. Unset for terms that stay in English.
  ko?: string;
  // SVG stroke color, from CSS variables in globals.css
  stroke: string;
  // SVG strokeDasharray. Solid if unset.
  dash?: string;
  // SVG markerEnd type (diamond=filled/composition, diamond-open=hollow/aggregation,
  // fork=double arrowhead/splits into branches, join=arrowhead into a bar/merges into one,
  // ball-socket=assembly where the required socket wraps the provided ball, none=no end mark)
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
  // ELK layered priority (higher affects alignment more)
  weight: number;
  associationEnds?: true;
  // Draws the data.sourceCardinality · targetCardinality Crow's foot at both ends.
  cardinalityEnds?: true;
  // Draws the data.sourceNavigability · targetNavigability arrowhead or x at both ends, not marker.
  // marker is the target look when unset, so line samples and gallery diagrams use it.
  navigabilityEnds?: true;
  // Sequence message. Runs horizontally between Lifelines; data.order sets the vertical position.
  sequence?: true;
  // Builds the label from these fields, not data.label. e.g. `event [guard] / action`, `description
  // [technology]`
  labelFields?: ReadonlyArray<LabelField>;
  // UML keyword always put before the label. e.g. «deploy»
  keyword?: string;
}

export type LabelField = 'event' | 'guard' | 'action' | 'description' | 'technology';

export const EDGE_META: Record<EdgeKind, EdgeMeta> = {
  // ===== LangGraph (3) =====
  'lg-data': {
    kind: 'lg-data',
    domain: 'langgraph',
    label: 'data',
    ko: '데이터',
    stroke: 'var(--xyflow-primary)',
    marker: 'arrow',
    weight: 10,
  },
  // A fork in the path, so a hollow diamond. Dashed is used by cycle.
  'lg-conditional': {
    kind: 'lg-conditional',
    domain: 'langgraph',
    label: 'conditional',
    ko: '조건 분기',
    stroke: 'var(--xyflow-accent)',
    marker: 'diamond-open',
    weight: 8,
  },
  'lg-error': {
    kind: 'lg-error',
    domain: 'langgraph',
    label: 'error',
    ko: '오류',
    stroke: 'var(--xyflow-error)',
    dash: '2 4',
    marker: 'arrow',
    weight: 2,
  },
  // Tool call: when an LLM node invokes an external tool
  'lg-tool-invoke': {
    kind: 'lg-tool-invoke',
    domain: 'langgraph',
    label: 'Tool call',
    ko: '도구 호출',
    stroke: 'var(--xyflow-creative)',
    marker: 'diamond',
    weight: 8,
  },
  // Tool result: when a tool node returns the call result to the LLM
  'lg-tool-result': {
    kind: 'lg-tool-result',
    domain: 'langgraph',
    label: 'Tool result',
    ko: '도구 결과',
    stroke: 'var(--xyflow-creative)',
    marker: 'open',
    weight: 8,
  },
  // Cycle: retry / self-correction loop (dashed)
  'lg-cycle': {
    kind: 'lg-cycle',
    domain: 'langgraph',
    label: 'Cycle (retry)',
    ko: '반복 (재시도)',
    stroke: 'var(--xyflow-signal)',
    dash: '6 4',
    marker: 'arrow',
    weight: 4,
  },
  // Fan-Out: one node splits into parallel branches
  'lg-fan-out': {
    kind: 'lg-fan-out',
    domain: 'langgraph',
    label: 'Fan-Out',
    stroke: 'var(--xyflow-primary)',
    marker: 'fork',
    weight: 7,
  },
  // Fan-In: parallel branch results merge into one node
  'lg-fan-in': {
    kind: 'lg-fan-in',
    domain: 'langgraph',
    label: 'Fan-In',
    stroke: 'var(--xyflow-primary)',
    marker: 'join',
    weight: 7,
  },
  // Hand-Off: passing control between agents
  'lg-handoff': {
    kind: 'lg-handoff',
    domain: 'langgraph',
    label: 'Hand-Off',
    stroke: 'var(--xyflow-creative)',
    marker: 'triangle',
    weight: 6,
  },
  // Interrupt: human-in-loop stop gate
  'lg-interrupt': {
    kind: 'lg-interrupt',
    domain: 'langgraph',
    label: 'Interrupt',
    ko: '중단',
    stroke: 'var(--xyflow-creative)',
    dash: '8 4 2 4',
    marker: 'arrow',
    weight: 5,
  },
  // Stream: token/event streaming channel (faint dashes, secondary flow)
  'lg-stream': {
    kind: 'lg-stream',
    domain: 'langgraph',
    label: 'Stream',
    ko: '스트림',
    stroke: 'var(--xyflow-success)',
    dash: '1 3',
    marker: 'open',
    weight: 1,
  },

  // ===== Backend (8) =====
  // Same dashed open arrowhead as UML dependency
  'be-depends-on': {
    kind: 'be-depends-on',
    domain: 'backend',
    label: 'depends on',
    ko: '의존',
    stroke: 'var(--xyflow-muted)',
    dash: '4 4',
    marker: 'open',
    weight: 10,
  },
  'be-calls': {
    kind: 'be-calls',
    domain: 'backend',
    label: 'calls',
    ko: '호출',
    stroke: 'var(--xyflow-accent)',
    marker: 'arrow',
    weight: 9,
  },
  // Lines to a store. Same color as calls, so the line style alone tells them apart.
  'be-reads': {
    kind: 'be-reads',
    domain: 'backend',
    label: 'reads',
    ko: '읽기',
    stroke: 'var(--xyflow-accent)',
    dash: '2 3',
    marker: 'open',
    weight: 9,
  },
  'be-writes': {
    kind: 'be-writes',
    domain: 'backend',
    label: 'writes',
    ko: '쓰기',
    stroke: 'var(--xyflow-accent)',
    dash: '10 3 2 3',
    marker: 'arrow',
    weight: 9,
  },
  'be-implements': {
    kind: 'be-implements',
    domain: 'backend',
    label: 'implements',
    ko: '구현',
    stroke: 'var(--xyflow-primary)',
    dash: '4 4',
    marker: 'triangle',
    weight: 5,
  },
  // A message with no waiting, so dashed like infra-async
  'be-publishes-to': {
    kind: 'be-publishes-to',
    domain: 'backend',
    label: 'publishes to',
    ko: '발행',
    stroke: 'var(--xyflow-creative)',
    dash: '6 4',
    marker: 'arrow',
    weight: 6,
  },

  // Event modeling: a command leads to an event, and read models are built from events.
  'be-emits': {
    kind: 'be-emits',
    domain: 'backend',
    label: 'emits',
    ko: '이벤트 발생',
    stroke: 'var(--xyflow-creative)',
    marker: 'open',
    weight: 6,
  },
  'be-projects': {
    kind: 'be-projects',
    domain: 'backend',
    label: 'projects',
    ko: '조회 모델 갱신',
    stroke: 'var(--xyflow-primary)',
    dash: '2 3',
    marker: 'arrow',
    weight: 6,
  },

  // ===== Infra (4) =====
  'infra-rest': {
    kind: 'infra-rest',
    domain: 'infra-aws', // domain is arbitrary (shared infra)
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
    ko: '비동기 (큐)',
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
    ko: '연관',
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
    ko: '상속',
    stroke: 'var(--xyflow-muted)',
    marker: 'triangle',
    weight: 5,
  },
  'uml-dependency': {
    kind: 'uml-dependency',
    domain: 'uml',
    label: 'dependency',
    ko: '의존',
    stroke: 'var(--xyflow-muted)',
    dash: '4 4',
    marker: 'open',
    weight: 4,
  },
  'uml-composition': {
    kind: 'uml-composition',
    domain: 'uml',
    label: 'composition',
    ko: '합성',
    stroke: 'var(--xyflow-muted)',
    marker: 'diamond',
    weight: 6,
    associationEnds: true,
  },
  // realization: a class implements an interface (dashed + hollow triangle, unlike inheritance)
  'uml-realization': {
    kind: 'uml-realization',
    domain: 'uml',
    label: 'realization',
    ko: '실체화',
    stroke: 'var(--xyflow-muted)',
    dash: '4 4',
    marker: 'triangle',
    weight: 5,
  },
  // aggregation: weak ownership (separate lifecycle). Hollow diamond vs composition's filled one
  'uml-aggregation': {
    kind: 'uml-aggregation',
    domain: 'uml',
    label: 'aggregation',
    ko: '집합',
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
    ko: '동기 메시지',
    stroke: 'var(--xyflow-muted)',
    marker: 'arrow',
    weight: 5,
    sequence: true,
  },
  'seq-async': {
    kind: 'seq-async',
    domain: 'sequence',
    label: 'async message',
    ko: '비동기 메시지',
    stroke: 'var(--xyflow-muted)',
    marker: 'open',
    weight: 5,
    sequence: true,
  },
  'seq-return': {
    kind: 'seq-return',
    domain: 'sequence',
    label: 'return',
    ko: '응답',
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
    ko: '자기 메시지',
    stroke: 'var(--xyflow-muted)',
    marker: 'arrow',
    weight: 5,
    sequence: true,
  },
  // Reaches the head box of the receiving Lifeline, which starts at this row.
  'seq-create': {
    kind: 'seq-create',
    domain: 'sequence',
    label: 'create message',
    ko: '생성 메시지',
    stroke: 'var(--xyflow-muted)',
    dash: '6 4',
    marker: 'open',
    weight: 5,
    sequence: true,
  },
  // The receiving Lifeline ends with an X at this row.
  'seq-destroy': {
    kind: 'seq-destroy',
    domain: 'sequence',
    label: 'destroy message',
    ko: '소멸 메시지',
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
    ko: '전이',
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
    ko: '제어 흐름',
    stroke: 'var(--xyflow-muted)',
    marker: 'open',
    weight: 6,
    labelFields: ['guard'],
  },

  // ===== Flowchart (1) =====
  'fc-flow': {
    kind: 'fc-flow',
    domain: 'flowchart',
    label: 'flow line',
    ko: '흐름선',
    stroke: 'var(--xyflow-muted)',
    marker: 'arrow',
    weight: 6,
  },

  // ===== Tree (1) =====
  'tree-child': {
    kind: 'tree-child',
    domain: 'tree',
    label: 'child',
    ko: '하위 항목',
    stroke: 'var(--xyflow-muted)',
    marker: 'none',
    weight: 6,
  },

  // ===== Data flow (1) =====
  'df-flow': {
    kind: 'df-flow',
    domain: 'data-flow',
    label: 'data flow',
    ko: '데이터 흐름',
    stroke: 'var(--xyflow-muted)',
    marker: 'arrow',
    weight: 6,
  },

  // ===== Component (2) =====
  // Drawn from the requiring side to the providing side. The label is the joined interface name.
  'cmp-assembly': {
    kind: 'cmp-assembly',
    domain: 'component',
    label: 'assembly connector',
    ko: '조립 커넥터',
    stroke: 'var(--xyflow-muted)',
    marker: 'ball-socket',
    weight: 6,
  },
  // Solid line from a Component to its lollipop · socket. The end shape says provided or required.
  'cmp-interface': {
    kind: 'cmp-interface',
    domain: 'component',
    label: 'interface',
    ko: '인터페이스',
    stroke: 'var(--xyflow-muted)',
    marker: 'none',
    weight: 8,
  },

  // ===== Deployment (2) =====
  'dep-deploy': {
    kind: 'dep-deploy',
    domain: 'deployment',
    label: 'deploy',
    ko: '배포',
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
    ko: '통신 경로',
    stroke: 'var(--xyflow-muted)',
    marker: 'none',
    weight: 6,
  },

  // ===== ERD (2) =====
  // Identifying (solid) if the child's PK includes the parent's PK; non-identifying (dashed) if FK
  // is a plain column.
  'erd-identifying': {
    kind: 'erd-identifying',
    domain: 'erd',
    label: 'identifying relationship',
    ko: '식별 관계',
    stroke: 'var(--xyflow-muted)',
    marker: 'none',
    weight: 8,
    cardinalityEnds: true,
  },
  'erd-non-identifying': {
    kind: 'erd-non-identifying',
    domain: 'erd',
    label: 'non-identifying relationship',
    ko: '비식별 관계',
    stroke: 'var(--xyflow-muted)',
    dash: '6 4',
    marker: 'none',
    weight: 6,
    cardinalityEnds: true,
  },

  // ===== C4 (1) =====
  // Writes what it does and how it communicates as `description [technology]`.
  'c4-relationship': {
    kind: 'c4-relationship',
    domain: 'c4',
    label: 'relationship',
    ko: '관계',
    stroke: 'var(--xyflow-muted)',
    dash: '6 4',
    marker: 'arrow',
    weight: 6,
    labelFields: ['description', 'technology'],
  },
};

// EdgeKinds available per domain (builds the kind select options in Property Panel).
// Every cloud domain shares the Infra kinds.
// Legend rows. Each used kind once, in EDGE_META order.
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
  backend: [
    'be-depends-on',
    'be-calls',
    'be-reads',
    'be-writes',
    'be-implements',
    'be-publishes-to',
    'be-emits',
    'be-projects',
  ],
  'infra-aws': ['infra-rest', 'infra-grpc', 'infra-async', 'infra-tcp'],
  'infra-gcp': ['infra-rest', 'infra-grpc', 'infra-async', 'infra-tcp'],
  'infra-azure': ['infra-rest', 'infra-grpc', 'infra-async', 'infra-tcp'],
  'infra-cloudflare': ['infra-rest', 'infra-grpc', 'infra-async', 'infra-tcp'],
  'infra-oci': ['infra-rest', 'infra-grpc', 'infra-async', 'infra-tcp'],
  uml: [
    'uml-association',
    'uml-inheritance',
    'uml-realization',
    'uml-dependency',
    'uml-composition',
    'uml-aggregation',
  ],
  // Design patterns use UML class relationships as is.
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
  flowchart: ['fc-flow'],
  // Layers are not connected. These lines join the parts inside.
  'layer-stack': ['be-calls', 'be-depends-on'],
  tree: ['tree-child'],
  'data-flow': ['df-flow'],
  component: ['cmp-assembly', 'cmp-interface', 'uml-dependency'],
  deployment: ['dep-deploy', 'dep-communication', 'uml-dependency'],
  erd: ['erd-identifying', 'erd-non-identifying'],
  c4: ['c4-relationship'],
};

// source node domain → default EdgeKind (applied on drag-connect)
export const DEFAULT_EDGE_KIND_BY_DOMAIN: Record<Domain, EdgeKind> = {
  langgraph: 'lg-data',
  backend: 'be-depends-on',
  'infra-aws': 'infra-rest',
  'infra-gcp': 'infra-rest',
  'infra-azure': 'infra-rest',
  'infra-cloudflare': 'infra-rest',
  'infra-oci': 'infra-rest',
  uml: 'uml-association',
  'design-pattern': 'uml-association',
  sequence: 'seq-sync',
  'state-machine': 'sm-transition',
  activity: 'act-flow',
  flowchart: 'fc-flow',
  'layer-stack': 'be-calls',
  tree: 'tree-child',
  'data-flow': 'df-flow',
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

// [source end, target end]. Defaults follow the sourceNavigability comment in EdgeData.
export function navigabilityEnds(
  data: Pick<EdgeData, 'sourceNavigability' | 'targetNavigability'> | undefined
): [Navigability, Navigability] {
  return [data?.sourceNavigability ?? 'unspecified', data?.targetNavigability ?? 'navigable'];
}

// Label shape per field. Brackets and slash are added only when the field has a value.
const LABEL_FIELD_FORMAT: Record<LabelField, (text: string) => string> = {
  event: (t) => t,
  guard: (t) => `[${t}]`,
  action: (t) => `/ ${t}`,
  description: (t) => t,
  technology: (t) => `[${t}]`,
};

// UML `event [guard] / action`, C4 `description [technology]`. Joins fields in order, skipping
// empty ones.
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

// Label at the middle of a canvas edge. Joins keyword, field label (or free label), and the delete
// rule of an ERD relationship.
export function edgeLabelText(data: EdgeData): string | undefined {
  const meta = EDGE_META[data.kind];
  const text = meta.labelFields ? formatEdgeLabel(data, meta.labelFields) : data.label;
  const rule =
    meta.cardinalityEnds && data.onDelete && `ON DELETE ${ON_DELETE_LABEL[data.onDelete]}`;
  return (
    [meta.keyword, text, text && rule ? `[${rule}]` : rule].filter(Boolean).join(' ') || undefined
  );
}
