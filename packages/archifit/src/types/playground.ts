/**
 * Playground 자유 그리기 캔버스의 핵심 타입.
 * 4 개 도메인(LangGraph · Backend · Infra · UML)을 한 캔버스에 함께 다룬다.
 */

import type { Localized } from '@/i18n/localized';

// 도메인 — palette 카테고리 + 노드 분류 + 엣지 의미 그룹 기준
export type Domain =
  | 'langgraph'
  | 'backend'
  | 'infra-aws'
  | 'infra-gcp'
  | 'infra-azure'
  | 'uml'
  | 'design-pattern'
  | 'sequence'
  | 'state-machine'
  | 'activity'
  | 'component'
  | 'deployment'
  | 'erd'
  | 'c4';

// Backend 도메인 노드의 프레임워크 테마. palette 노드 자체는 generic.
export type Framework = 'spring' | 'nestjs' | 'django' | 'generic';

// Infra 도메인 노드의 cloud provider. palette 선택 시 자동 설정되고 변경 가능.
export type Provider = 'aws' | 'gcp' | 'azure' | 'generic';

// 도메인별 엣지 의미 — 총 25 종 (LangGraph 확장 8 개 포함)
export type EdgeKind =
  // LangGraph (3)
  | 'lg-data'
  | 'lg-conditional'
  | 'lg-error'
  // LangGraph 확장 (8) — 에이전트 흐름 세부 표현
  | 'lg-tool-invoke'
  | 'lg-tool-result'
  | 'lg-cycle'
  | 'lg-fan-out'
  | 'lg-fan-in'
  | 'lg-handoff'
  | 'lg-interrupt'
  | 'lg-stream'
  // Backend (4)
  | 'be-depends-on'
  | 'be-calls'
  | 'be-implements'
  | 'be-publishes-to'
  // Infra (4)
  | 'infra-rest'
  | 'infra-grpc'
  | 'infra-async'
  | 'infra-tcp'
  // UML (6)
  | 'uml-association'
  | 'uml-inheritance'
  | 'uml-dependency'
  | 'uml-composition'
  // realization(점선+빈 삼각형, class⟶interface), aggregation(빈 다이아몬드, 약한 소유)
  | 'uml-realization'
  | 'uml-aggregation'
  // Sequence (6)
  | 'seq-sync'
  | 'seq-async'
  | 'seq-return'
  | 'seq-self'
  | 'seq-create'
  | 'seq-destroy'
  // State Machine (1)
  | 'sm-transition'
  // Activity (1)
  | 'act-flow'
  // Component (2). dependency 는 UML 의 uml-dependency 를 함께 쓴다.
  | 'cmp-assembly'
  | 'cmp-interface'
  // Deployment (2)
  | 'dep-deploy'
  | 'dep-communication'
  // ERD (2). 식별 관계는 실선, 비식별 관계는 점선이다.
  | 'erd-identifying'
  | 'erd-non-identifying'
  // C4 (1). 라벨은 설명과 [기술]이다.
  | 'c4-relationship';

// 노드 형태 — UML class 만 별도 모양 후보. v1 은 모두 'rect' 로 단순화.
export type NodeShape =
  | 'rect'
  | 'class-box'
  | 'pill'
  | 'lifeline'
  | 'activation'
  | 'fragment'
  | 'state'
  | 'composite-state'
  | PseudoStateKind
  | 'action'
  | 'fork-join'
  | 'partition'
  | ActivityControlKind
  | 'component'
  | InterfaceKind
  | DeploymentNodeKind
  | 'artifact'
  | 'entity'
  | C4ElementKind
  | C4BoundaryKind;

// 노드의 표현 축 — 구조(structural) vs 기능(functional) 분류
export type NodeAxis = 'structural' | 'functional';

// 카탈로그 노드의 변형(variant) 옵션 — palette 에서 동일 카탈로그 항목의 하위 변형 선택용
export interface CatalogVariant {
  // 변형 식별자 (노드 data.variant 에 저장)
  value: string;
  // 변형 라벨 (palette · Property Panel 표시용)
  label: string;
  // 변형에 대한 한 줄 설명 (tooltip)
  description?: Localized;
  // 변형 선택 시 노드 data.tags 에 추가될 기본 태그
  defaultTags?: string[];
}

// Palette 에서 끌어다 놓을 수 있는 노드의 정적 메타데이터
export interface CatalogItem {
  // 고유 카탈로그 id, 예: 'langgraph:llm-call'
  id: string;
  domain: Domain;
  // 부품 이름. 현업 용어라 언어와 상관없이 영어로 둔다 (palette + 노드 기본 라벨)
  label: string;
  // palette hover / tooltip 용 한 줄 설명
  description?: Localized;
  // lucide-react 아이콘 이름 (string). 렌더링 단계에서 매핑
  icon: string;
  // 노드 형태. 기본 'rect'.
  shape?: NodeShape;
  // 기본 태그(palette 에서 드롭 시 자동으로 노드 data.tags 에 복사)
  defaultTags?: string[];
  // 노드의 표현 축 — 구조/기능 분류 (palette 그룹핑·필터링에 사용)
  axis?: NodeAxis;
  // palette 드롭 시 기본적으로 LLM 호출을 사용하는지 여부
  usesLLMByDefault?: boolean;
  // true 면 LLM 사용 토글 비활성(잠금) — usesLLMByDefault 가 강제됨
  llmLockable?: boolean;
  // 카탈로그 항목의 하위 변형 옵션 목록
  variants?: CatalogVariant[];
  // 변형이 있을 때 palette 드롭 시 기본 선택될 variant value
  defaultVariant?: string;
  // true 면 안에 놓인 부품을 감싼다. 자동 정렬이 프레임처럼 계층으로 다루고, 크기는 data.width·height 에 둔다.
  contains?: true;
  // 부품 목록과 검색에서 뺀다. 정의를 지우면 저장된 그림의 노드가 경고 모양이 되므로 남겨 둔다.
  retired?: true;
}

// 그래프 노드의 mutable 데이터
export interface NodeData {
  catalogId: string;
  domain: Domain;
  label: string;
  // 이 자리에서 맡은 일. 있으면 노드의 둘째 줄에 칩과 태그 대신 보인다.
  description?: string;
  // 판단이 일어나는 자리를 채워서 그린다.
  emphasis?: boolean;
  // 이 자리를 고른 이유. 첫 줄은 제목, 나머지는 본문으로 노드 아래에 보인다.
  reason?: string;
  // 노드 끝에서 이유 글까지의 지시선 길이(px)
  reasonDrop?: number;
  // 이유 글이 붙는 면. 없으면 아래. 자동 정렬이 흐름을 비켜 가는 면으로 고른다.
  reasonSide?: ReasonSide;
  tags: string[];
  // Backend 도메인 전용. Property Panel 에서 변경 가능.
  framework?: Framework;
  // Infra 도메인 전용. palette 선택 시 자동 설정된다.
  provider?: Provider;
  // 선택된 variant 식별자 (CatalogItem.variants 의 value 와 매칭)
  variant?: string;
  // 이 노드가 LLM 호출을 사용하는지 — Property Panel 토글
  usesLLM?: boolean;
  // LLM 호출 관련 세부 설정 (usesLLM 이 true 일 때만 의미를 가짐)
  llm?: {
    // 모델 크기 티어 — 소/중/대 (실제 모델명 매핑은 렌더링 단계에서 수행)
    modelTier?: 'small' | 'medium' | 'large';
    // 이 노드가 바인딩한 도구(tool) 식별자 목록
    boundTools?: string[];
    // 스트리밍 응답 사용 여부
    streamable?: boolean;
  };
  // 인덱스 시그너처 — React Flow 12 의 Node<TData> 가 Record 호환을 요구
  [key: string]: unknown;
}

export type UmlVisibility = '+' | '-' | '#' | '~';

export interface UmlAttribute {
  visibility: UmlVisibility;
  name: string;
  type: string;
  isStatic: boolean;
}

export interface UmlOperation {
  visibility: UmlVisibility;
  name: string;
  params: string;
  returnType: string;
  isStatic: boolean;
  isAbstract: boolean;
}

export interface UmlMembers {
  attributes: UmlAttribute[];
  operations: UmlOperation[];
}

export type UmlClassNodeData = NodeData & { members: UmlMembers };

// 시퀀스 다이어그램의 세로 위치는 메시지 행(row) 단위다. rows 는 그 부품이 차지하는 행 수.
export type LifelineNodeData = NodeData & { rows: number };
export type ActivationNodeData = NodeData & { rows: number };

export type FragmentOperator = 'alt' | 'opt' | 'loop' | 'par' | 'break' | 'critical';

// loop(min,max) 의 반복 횟수. max 가 '*' 면 상한이 없다.
export interface LoopBounds {
  min: number;
  max: number | '*';
}

export interface FragmentOperand {
  guard: string;
  rows: number;
}

export type FragmentNodeData = NodeData & {
  operator: FragmentOperator;
  operands: FragmentOperand[];
  width: number;
  // operator 가 loop 일 때만 있다. 없으면 횟수를 적지 않은 loop 다.
  loop?: LoopBounds;
};

// 상태를 떠나지 않고 처리하는 event. 칸은 transition 라벨과 같은 event [guard] / action 이다.
export interface InternalTransition {
  event: string;
  guard: string;
  action: string;
}

// State 안에서 일어나는 동작. 빈 문자열이면 그 칸을 그리지 않는다.
export interface StateActivities {
  entry: string;
  do: string;
  exit: string;
  internal: InternalTransition[];
}

export type StateNodeData = NodeData & { activities: StateActivities };

// 모양으로만 그리는 부품. Final 만 UML 에서 State 고 나머지는 pseudostate 다.
// Fork 와 Join 은 Activity 와 같은 막대(act-bar)로 그린다.
export type PseudoStateKind = 'initial' | 'final' | 'choice' | 'shallow-history' | 'deep-history';

export type PseudoStateNodeData = NodeData & { pseudo: PseudoStateKind };

// Composite state 는 substate 를 좌표로 품는다. 저장된 소속 없이 안에 놓인 노드가 substate 다.
// regions 가 2 이상이면 점선으로 높이를 나눈 orthogonal state 다.
export type CompositeStateNodeData = NodeData & { width: number; height: number; regions: number };

// Activity diagram 에서 이름 없이 모양으로 읽는 제어 노드. 이름은 UML 메타클래스를 따른다.
// decision 은 같은 마름모로 merge 도 나타낸다.
export type ActivityControlKind = 'initial-node' | 'activity-final' | 'flow-final' | 'decision';

export type ActivityControlNodeData = NodeData & { control: ActivityControlKind };

// fork 와 join 은 같은 막대다. 흐름 방향에 맞춰 눕히거나 세운다.
export type BarOrientation = 'horizontal' | 'vertical';

export type ForkJoinNodeData = NodeData & { orientation: BarOrientation };

// Swimlane(ActivityPartition). Composite state 처럼 안에 놓인 노드가 그 lane 의 동작이다.
export type PartitionNodeData = NodeData & { width: number; height: number };

export type NodeSide = 'top' | 'right' | 'bottom' | 'left';
export type ReasonSide = 'bottom' | 'right';

// Port 는 따로 떨어진 노드가 아니라 Component 경계의 한 면에 붙는다. 그 면의 핸들이 port 다.
export type ComponentNodeData = NodeData & { ports: NodeSide[] };

// lollipop(제공)과 socket(요구). 이름은 카탈로그 shape 과 같다.
export type InterfaceKind = 'provided-interface' | 'required-interface';

export type InterfaceNodeData = NodeData & { interfaceKind: InterfaceKind };

// Execution environment 는 UML 에서 Node 의 한 종류라 같은 3D 상자에 «executionEnvironment» 를 붙인다.
export type DeploymentNodeKind = 'deployment-node' | 'execution-environment';

export type DeploymentNodeData = NodeData & {
  nodeKind: DeploymentNodeKind;
  width: number;
  height: number;
};

export interface ErdColumn {
  name: string;
  type: string;
  pk: boolean;
  fk: boolean;
}

export type EntityNodeData = NodeData & { columns: ErdColumn[] };

// C4 element. 색이 아니라 모양, 테두리, [유형] 줄로 구분한다. 이름은 카탈로그 shape 과 같다.
export type C4ElementKind =
  | 'c4-person'
  | 'c4-software-system'
  | 'c4-external-system'
  | 'c4-container'
  | 'c4-database'
  | 'c4-component';

export type C4ElementNodeData = NodeData & { c4Kind: C4ElementKind; technology: string };

// 안에 놓인 element 가 그 system 이나 container 를 이룬다.
export type C4BoundaryKind = 'c4-system-boundary' | 'c4-container-boundary';

export type C4BoundaryNodeData = NodeData & {
  boundary: C4BoundaryKind;
  width: number;
  height: number;
};

// Crow's foot 끝 표시. 엔티티에 붙은 기호가 최대 개수, 그 바깥 기호가 최소 개수다.
export type Cardinality = 'one' | 'many' | 'zero-or-one' | 'one-or-many' | 'zero-or-many';

interface GraphNodeBase {
  // `node_${uuid}` 패턴
  id: string;
  position: { x: number; y: number };
  selected?: boolean;
}

export type GraphNode =
  | (GraphNodeBase & { type?: 'domain'; data: NodeData })
  | (GraphNodeBase & { type: 'uml-class'; data: UmlClassNodeData })
  | (GraphNodeBase & { type: 'seq-lifeline'; data: LifelineNodeData })
  | (GraphNodeBase & { type: 'seq-activation'; data: ActivationNodeData })
  | (GraphNodeBase & { type: 'seq-fragment'; data: FragmentNodeData })
  | (GraphNodeBase & { type: 'sm-state'; data: StateNodeData })
  | (GraphNodeBase & { type: 'sm-pseudo'; data: PseudoStateNodeData })
  | (GraphNodeBase & { type: 'sm-composite'; data: CompositeStateNodeData })
  | (GraphNodeBase & { type: 'act-action'; data: NodeData })
  | (GraphNodeBase & { type: 'act-control'; data: ActivityControlNodeData })
  | (GraphNodeBase & { type: 'act-bar'; data: ForkJoinNodeData })
  | (GraphNodeBase & { type: 'act-partition'; data: PartitionNodeData })
  | (GraphNodeBase & { type: 'cmp-component'; data: ComponentNodeData })
  | (GraphNodeBase & { type: 'cmp-interface'; data: InterfaceNodeData })
  | (GraphNodeBase & { type: 'dep-node'; data: DeploymentNodeData })
  | (GraphNodeBase & { type: 'dep-artifact'; data: NodeData })
  | (GraphNodeBase & { type: 'erd-entity'; data: EntityNodeData })
  | (GraphNodeBase & { type: 'c4-element'; data: C4ElementNodeData })
  | (GraphNodeBase & { type: 'c4-boundary'; data: C4BoundaryNodeData })
  // 캔버스에 쓰인 선 종류를 모아 보이는 범례. 선은 잇지 않고, 줄은 store 의 엣지에서 그때그때 만든다.
  | (GraphNodeBase & { type: 'legend'; data: NodeData });

// 프레임(구획) 색상 — globals.css 의 --frame-* 토큰 키. 하드코딩 금지 규칙상
// 임의 hex 대신 정의된 팔레트 중에서만 고른다.
export type FrameColor = 'neutral' | 'blue' | 'green' | 'amber' | 'purple' | 'red';

// Figma/FigJam 식 프레임 — 노드를 담는 사각 구획. 그래프 노드(GraphNode)와 분리해
// 별도 배열로 관리하고, 렌더 시 type:'frame' RF 노드로 합쳐 노드 뒤에 그린다.
export interface FrameNode {
  // `frame_${uuid}` 패턴
  id: string;
  // 좌상단 좌표 (RF 표준 — position 은 top-left)
  position: { x: number; y: number };
  width: number;
  height: number;
  // 프레임 이름 (타이틀 바, 인라인 편집)
  label: string;
  color: FrameColor;
}

export type Multiplicity = string & { readonly __brand: 'Multiplicity' };

// association 한쪽 끝의 navigability. 열린 화살촉은 반대쪽에서 찾아갈 수 있음, x 는 찾아갈 수 없음이다.
export type Navigability = 'unspecified' | 'navigable' | 'non-navigable';

export interface AssociationEnd {
  multiplicity?: Multiplicity;
  role?: string;
}

// 자동 정렬이 잡은 연결선 경로(양 끝과 꺾인 점, 절대 좌표)와 그때 양 끝 노드의 위치.
// 양 끝 노드가 같은 만큼 움직이면 경로도 따라 옮기고, 따로 움직이면 쓰지 않는다.
export interface EdgeRoute {
  points: { x: number; y: number }[];
  // 정렬이 비워 둔 라벨 자리. side 가 있으면 라벨 상자가 선의 그쪽에 붙고 점은 선을 마주한 변의 가운데,
  // 없으면 상자 가운데다. 글이 바뀌어도 상자가 선에서 같은 거리에 붙는다. 없으면 경로 길이의 가운데에 둔다.
  label?: { x: number; y: number; side?: NodeSide };
  source: { x: number; y: number };
  target: { x: number; y: number };
}

// 그래프 엣지의 mutable 데이터
export interface EdgeData {
  kind: EdgeKind;
  sourceEnd?: AssociationEnd;
  targetEnd?: AssociationEnd;
  // ERD 관계선 양 끝의 Crow's foot. source 쪽 엔티티에 붙는 기호가 sourceCardinality 다.
  sourceCardinality?: Cardinality;
  targetCardinality?: Cardinality;
  // 값이 없으면 출발 쪽은 표시 없음, 도착 쪽은 열린 화살촉이다. 필드가 없던 때 저장한 선의 모양을 지킨다.
  sourceNavigability?: Navigability;
  targetNavigability?: Navigability;
  route?: EdgeRoute;
  // 시퀀스 메시지의 행 번호. 작을수록 먼저 일어나고, 세로 위치는 이 값에서만 나온다.
  order?: number;
  // transition 라벨 `event [guard] / action` 을 이루는 세 칸. Activity control flow 는 guard 만 쓴다.
  event?: string;
  guard?: string;
  action?: string;
  // C4 relationship 라벨 `설명 [기술]` 의 두 칸
  description?: string;
  technology?: string;
  // 인라인 라벨 편집 결과. 빈 문자열/undefined 면 미표시.
  label?: string;
  // 라우터 분기 조건식 (lg-conditional 등에서 사용)
  routerCondition?: string;
  // 라우터 분기 키 — 상태 객체의 어느 필드를 보고 분기할지
  routerKey?: string;
  // 사이클(lg-cycle) 최대 반복 횟수 — 무한루프 방어용
  maxIterations?: number;
  // 사이클 종료 조건식 — 충족 시 루프 탈출
  breakWhen?: string;
  // 도구 호출 엣지(lg-tool-invoke / lg-tool-result) 의 대상 도구 식별자
  toolName?: string;
  // fan-out / fan-in 등 병렬 실행 표기 여부
  parallel?: boolean;
  // fan-in 등에서 결과 병합 방식
  reducer?: 'concat' | 'merge' | 'last_write' | 'custom';
  // 메시지 채널에서의 메시지 역할 (handoff/stream 시 의미)
  messageRole?: 'human' | 'ai' | 'tool' | 'system';
  // interrupt 엣지의 중단 사유 (human-in-loop 게이트 표시용)
  interruptReason?: string;
  // lg-error 엣지의 최대 재시도 횟수 (LangGraph RetryPolicy 표현)
  maxRetries?: number;
  // lg-error 재시도 백오프 전략
  backoff?: 'none' | 'fixed' | 'exponential';
  // 스트리밍 엣지(lg-stream) 의 채널 종류
  streamChannel?: 'token' | 'events' | 'custom';
  [key: string]: unknown;
}

export interface GraphEdge {
  // `edge_${uuid}` 패턴
  id: string;
  source: string;
  target: string;
  // 노드의 어느 핸들에서 출발/도착했는지. 'top' | 'right' | 'bottom' | 'left'.
  // 보존해야 다시 렌더할 때 원래 위치로 연결된다.
  sourceHandle?: string | null;
  targetHandle?: string | null;
  data: EdgeData;
  selected?: boolean;
  // React Flow edgeTypes 분기 키. 단일 'semantic' 컴포넌트가 모든 kind 분기.
  type?: 'semantic';
}

// 그래프 전역 State Schema (LangGraph TypedDict 정의) 의 단일 필드
// - LangGraph 컴파일 시 그래프의 State TypedDict 로 매핑됨
// - type 은 Python typing 표현으로, reducer 는 add_messages / 기본 replace 등으로 매핑
export type StateFieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'list'
  | 'dict'
  | 'annotated-messages';

export type StateFieldReducer = 'replace' | 'add_messages' | 'merge' | 'custom';

export interface StateSchemaField {
  // `state_${uuid}` 패턴 — 노드/엣지와 동일한 id 헬퍼로 생성
  id: string;
  fieldName: string;
  type: StateFieldType;
  reducer: StateFieldReducer;
  defaultValue: string;
}

// 도구(Tool) 출처 — local Python 함수 vs MCP 서버 원격 도구
export type ToolSource = 'local' | 'mcp';

// 그래프 전역 Tool Library 의 단일 도구 정의
// LLM 사용 functional 노드의 boundTools 는 이 라이브러리의 name 으로 참조한다
export interface ToolDefinition {
  // `tool_${uuid}` 패턴 — 노드/엣지/state 와 동일한 id 헬퍼로 생성
  id: string;
  // 도구 이름 — boundTools 참조 키
  name: string;
  // 출처 — local Python 함수 vs MCP 원격 도구
  source: ToolSource;
  // MCP endpoint — source 가 'mcp' 일 때만 의미를 가짐
  endpoint?: string;
  // JSON schema 문자열 — 입력 파라미터 스키마
  schema?: string;
}

// JSON 입출력 / localStorage 포맷
export interface PlaygroundSnapshot {
  version: 2;
  nodes: GraphNode[];
  edges: GraphEdge[];
  // v0.2 이후 추가 — 옵셔널로 backward compat 유지 (구버전 스냅샷은 빈 배열로 복원됨)
  stateSchema?: StateSchemaField[];
  toolLibrary?: ToolDefinition[];
  // 프레임(구획) — 옵셔널로 backward compat 유지 (구버전 스냅샷은 빈 배열로 복원됨)
  frames?: FrameNode[];
}

// 토스트 톤
export type ToastTone = 'info' | 'error' | 'success';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  text: Localized;
}

export type PushToast = (tone: ToastTone, text: Localized) => void;

// 도메인 별 강조 톤(semantic Tailwind 토큰의 어떤 계열을 쓸지)
export type DomainTone = 'primary' | 'creative' | 'accent' | 'success' | 'muted';

export interface DomainMeta {
  id: Domain;
  label: string;
  tone: DomainTone;
}
