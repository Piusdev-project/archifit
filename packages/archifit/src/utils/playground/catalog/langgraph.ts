import type { CatalogItem } from '@/types/playground';

// LangGraph / Agent flow — production RAG 에이전트 표준 노드 카탈로그.
// axis: 구조(structural) — 그래프 골격(흐름 제어). 기능(functional) — 실제 작업 수행.
// usesLLMByDefault / llmLockable: palette 드롭 시 LLM 사용 여부 기본값과 잠금 여부.
export const langgraphCatalog: CatalogItem[] = [
  {
    id: 'langgraph:start',
    domain: 'langgraph',
    label: 'Start',
    description: { en: 'Where the graph starts', ko: '그래프 진입점' },
    icon: 'Play',
    axis: 'structural',
    defaultTags: ['entry'],
  },
  {
    id: 'langgraph:end',
    domain: 'langgraph',
    label: 'End',
    description: { en: 'Where the graph ends', ko: '그래프 종료점' },
    icon: 'StopCircle',
    axis: 'structural',
    defaultTags: ['exit'],
  },
  {
    id: 'langgraph:router',
    domain: 'langgraph',
    label: 'Router',
    description: { en: 'Conditional routing', ko: '조건부 라우팅' },
    icon: 'GitBranch',
    axis: 'structural',
    defaultTags: ['routing', 'conditional'],
    // 라우팅 변형 — 의도 분류 / 점수 임계값 분기 / 에러 라우팅.
    variants: [
      {
        value: 'intent-classify',
        label: 'Intent Classify',
        description: { en: 'Branches by classified intent', ko: '의도 분류 기반 분기' },
      },
      {
        value: 'collection-route',
        label: 'Collection Route',
        description: { en: 'Routes to a collection or index', ko: '컬렉션·인덱스 라우팅' },
      },
      {
        value: 'score-threshold',
        label: 'Score Threshold',
        description: { en: 'Branches on a score threshold', ko: '점수 임계값 분기' },
      },
      {
        value: 'error-route',
        label: 'Error Route',
        description: { en: 'Routes errors to their own path', ko: '에러 경로 라우팅' },
      },
    ],
    defaultVariant: 'intent-classify',
  },
  {
    id: 'langgraph:branch',
    domain: 'langgraph',
    label: 'Branch',
    description: { en: 'Parallel branches', ko: '병렬 분기' },
    icon: 'GitFork',
    axis: 'structural',
    defaultTags: ['routing', 'parallel'],
    // 분기 변형 — 정적 fan-out(여러 엣지) / 동적 fan-out(Send API). 순차는 분기 노드가 아니므로 제외.
    variants: [
      {
        value: 'parallel-fan-out',
        label: 'Static Fan-out',
        description: {
          en: 'Static parallel branches (multiple edges)',
          ko: '정적 병렬 분기 (여러 엣지)',
        },
      },
      {
        value: 'dynamic-send',
        label: 'Dynamic (Send)',
        description: { en: 'Dynamic fan-out with the Send API', ko: 'Send API 동적 fan-out' },
      },
    ],
    defaultVariant: 'parallel-fan-out',
    retired: true,
  },
  {
    id: 'langgraph:query-rewrite',
    domain: 'langgraph',
    label: 'Query Rewrite',
    description: { en: 'Rewrites or expands the query', ko: '쿼리 재작성·확장' },
    icon: 'Pencil',
    axis: 'functional',
    usesLLMByDefault: true,
    llmLockable: false,
    defaultTags: ['retrieval'],
    // 쿼리 재작성 변형 — HyDE / 다중 쿼리 / step-back / 대명사 해소.
    variants: [
      {
        value: 'hyde',
        label: 'HyDE',
        description: { en: 'Embeds a hypothetical answer (HyDE)', ko: '가상 답변 임베딩(HyDE)' },
      },
      {
        value: 'multi-query',
        label: 'Multi-Query',
        description: { en: 'Expands into multiple queries', ko: '다중 쿼리 확장' },
      },
      {
        value: 'step-back',
        label: 'Step-back',
        description: { en: 'Steps back to a broader concept', ko: '상위 개념 step-back' },
      },
      {
        value: 'coreference',
        label: 'Coreference',
        description: { en: 'Resolves pronouns and references', ko: '대명사·지시어 해소' },
      },
    ],
    defaultVariant: 'hyde',
  },
  {
    id: 'langgraph:retrieve',
    domain: 'langgraph',
    label: 'Retrieve',
    description: { en: 'Vector or BM25 search', ko: '벡터/BM25 검색' },
    icon: 'Database',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: false,
    defaultTags: ['retrieval'],
    // 검색 변형 — 밀집 벡터 / 어휘(BM25) / 하이브리드.
    variants: [
      {
        value: 'dense',
        label: 'Dense',
        description: { en: 'Dense vector search', ko: '밀집 벡터 검색' },
      },
      {
        value: 'lexical',
        label: 'Lexical',
        description: { en: 'Lexical (BM25) search', ko: '어휘 기반(BM25) 검색' },
      },
      {
        value: 'hybrid',
        label: 'Hybrid',
        description: { en: 'Hybrid (dense + lexical)', ko: '하이브리드(dense + lexical)' },
      },
    ],
    defaultVariant: 'hybrid',
  },
  {
    id: 'langgraph:rerank',
    domain: 'langgraph',
    label: 'Rerank',
    description: { en: 'Reorders the results', ko: '결과 재정렬' },
    icon: 'ArrowUpDown',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: false,
    defaultTags: ['retrieval'],
    // 재정렬 변형 — 크로스 인코더 / LLM 재정렬 / RRF 단독.
    variants: [
      {
        value: 'cross-encoder',
        label: 'Cross-Encoder',
        description: { en: 'Cross-encoder reranking', ko: '크로스 인코더 재정렬' },
      },
      {
        value: 'llm-rerank',
        label: 'LLM Rerank',
        description: { en: 'LLM-based reranking', ko: 'LLM 기반 재정렬' },
      },
      {
        value: 'rrf-only',
        label: 'RRF Only',
        description: { en: 'Reciprocal Rank Fusion only', ko: 'Reciprocal Rank Fusion 단독' },
      },
    ],
    defaultVariant: 'cross-encoder',
  },
  {
    id: 'langgraph:llm-call',
    domain: 'langgraph',
    label: 'LLM Call',
    description: { en: 'Calls an LLM to generate', ko: 'LLM 호출(생성)' },
    icon: 'Sparkles',
    axis: 'functional',
    usesLLMByDefault: true,
    llmLockable: true,
    defaultTags: ['generation'],
    // 역할/목적별 변형 (모두 단일 LLM 호출). planner/executor 는 단일 호출이라
    // subgraph plan-execute(하위그래프 패턴)와 추상화 레벨이 다르다.
    variants: [
      {
        value: 'generate',
        label: 'Generate',
        description: { en: 'Generates a plain answer', ko: '일반 응답 생성' },
      },
      {
        value: 'generate-rag',
        label: 'Generate (RAG)',
        description: {
          en: 'Generates an answer from search results',
          ko: '검색 결과 기반 응답 생성',
        },
      },
      {
        value: 'planner',
        label: 'Planner',
        description: { en: 'Makes a multi-step plan', ko: '다단계 계획 수립' },
      },
      {
        value: 'executor',
        label: 'Executor',
        description: { en: 'Runs one unit of the plan', ko: '계획 단위 실행' },
      },
      {
        value: 'clarify',
        label: 'Clarify',
        description: { en: 'Asks a follow-up or clarifying question', ko: '추가 질문/명확화' },
      },
    ],
    defaultVariant: 'generate',
  },
  {
    id: 'langgraph:memory',
    domain: 'langgraph',
    label: 'Memory',
    description: { en: 'Reads or writes memory', ko: '메모리 읽기·쓰기' },
    icon: 'BookOpen',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: false,
    defaultTags: ['memory'],
    variants: [
      { value: 'read', label: 'Read', description: { en: 'Loads memory', ko: '메모리 로드' } },
      { value: 'write', label: 'Write', description: { en: 'Saves memory', ko: '메모리 저장' } },
    ],
    defaultVariant: 'read',
  },
  {
    id: 'langgraph:hydrate-memory',
    domain: 'langgraph',
    label: 'Hydrate Memory',
    description: { en: 'Loads memory', ko: '메모리 로드' },
    icon: 'BookOpen',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: false,
    defaultTags: ['memory'],
    // 메모리 스코프 변형 — 스레드 / 유저 / 전역.
    variants: [
      {
        value: 'thread',
        label: 'Thread',
        description: { en: 'Memory per thread', ko: '스레드 단위 메모리' },
      },
      {
        value: 'user',
        label: 'User',
        description: { en: 'Memory per user', ko: '유저 단위 메모리' },
      },
      { value: 'global', label: 'Global', description: { en: 'Global memory', ko: '전역 메모리' } },
    ],
    defaultVariant: 'thread',
    retired: true,
  },
  {
    id: 'langgraph:save-memory',
    domain: 'langgraph',
    label: 'Save Memory',
    description: { en: 'Saves memory', ko: '메모리 저장' },
    icon: 'Save',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: false,
    defaultTags: ['memory'],
    // 메모리 스코프 변형 — 스레드 / 유저 / 전역.
    variants: [
      {
        value: 'thread',
        label: 'Thread',
        description: { en: 'Memory per thread', ko: '스레드 단위 메모리' },
      },
      {
        value: 'user',
        label: 'User',
        description: { en: 'Memory per user', ko: '유저 단위 메모리' },
      },
      { value: 'global', label: 'Global', description: { en: 'Global memory', ko: '전역 메모리' } },
    ],
    defaultVariant: 'thread',
    retired: true,
  },
  {
    id: 'langgraph:critic',
    domain: 'langgraph',
    label: 'Critic',
    description: { en: 'Evaluates and verifies results', ko: '결과 평가·검증' },
    icon: 'Gavel',
    axis: 'functional',
    usesLLMByDefault: true,
    llmLockable: false,
    defaultTags: ['eval'],
    // 평가 변형 — quality(품질) / safety(안전성) / grounding-check(근거 검증) /
    // citation-verify(인용 검증).
    variants: [
      {
        value: 'quality',
        label: 'Quality',
        description: { en: 'Grades quality and consistency', ko: '품질·정합성 평가' },
      },
      { value: 'safety', label: 'Safety', description: { en: 'Grades safety', ko: '안전성 평가' } },
      {
        value: 'grounding-check',
        label: 'Grounding Check',
        description: {
          en: 'Checks the answer against its context',
          ko: '응답의 컨텍스트 근거 검증',
        },
      },
      {
        value: 'citation-verify',
        label: 'Citation Verify',
        description: { en: 'Verifies cited sources', ko: '인용 출처 검증' },
      },
    ],
    defaultVariant: 'quality',
  },
  {
    id: 'langgraph:human-in-loop',
    domain: 'langgraph',
    label: 'Human-in-Loop',
    description: {
      en: 'Human-in-the-loop gate (interrupt point)',
      ko: '사람 개입 게이트 (interrupt 지점)',
    },
    icon: 'UserCheck',
    axis: 'structural',
    defaultTags: ['gate'],
    // 사람 개입 변형 — approval(승인 게이트) / clarify-prompt(질의 게이트).
    variants: [
      {
        value: 'approval',
        label: 'Approval',
        description: { en: 'Approval gate', ko: '승인 게이트' },
      },
      {
        value: 'clarify-prompt',
        label: 'Clarify Prompt',
        description: { en: 'Asks for more input', ko: '추가 질의 요청' },
      },
    ],
    defaultVariant: 'approval',
  },
  {
    id: 'langgraph:state-update',
    domain: 'langgraph',
    label: 'State Update',
    description: { en: 'Computes and updates state fields', ko: 'state 필드 계산·갱신' },
    icon: 'PenSquare',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: false,
    defaultTags: ['core', 'pure-fn'],
    // state 업데이트 방식 — 순수 함수 / 메시지 append / reducer 적용.
    variants: [
      {
        value: 'pure-fn',
        label: 'Pure Fn',
        description: { en: 'Pure function', ko: '순수 함수 계산' },
      },
      {
        value: 'message-append',
        label: 'Message Append',
        description: { en: 'Appends to the message channel', ko: '메시지 채널 append' },
      },
      {
        value: 'reducer-apply',
        label: 'Reducer Apply',
        description: { en: 'Applies a reducer', ko: 'reducer 적용' },
      },
    ],
    defaultVariant: 'pure-fn',
    retired: true,
  },
  {
    id: 'langgraph:tool-node',
    domain: 'langgraph',
    label: 'Tool Node',
    description: { en: 'Runs the tool_call (ToolNode)', ko: 'tool_call 실제 실행 (ToolNode)' },
    icon: 'Hammer',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: true,
    defaultTags: ['agentic', 'tool', 'execution'],
    // 도구 실행 변형 — 로컬 / MCP.
    variants: [
      {
        value: 'local',
        label: 'Local',
        description: { en: 'Runs a local tool', ko: '로컬 도구 실행' },
      },
      { value: 'mcp', label: 'MCP', description: { en: 'Runs an MCP tool', ko: 'MCP 도구 실행' } },
    ],
    defaultVariant: 'local',
  },
  {
    id: 'langgraph:subgraph',
    domain: 'langgraph',
    label: 'Subgraph',
    description: {
      en: 'Subgraph wrapper (supervisor/worker/plan-execute)',
      ko: '서브그래프 래퍼 (supervisor/worker/plan-execute)',
    },
    icon: 'PackageOpen',
    axis: 'structural',
    defaultTags: ['hierarchical', 'subgraph'],
    // 서브그래프 변형 — supervisor(조율자) / worker(실행자) / plan-execute(계획·실행 분리).
    variants: [
      {
        value: 'supervisor',
        label: 'Supervisor',
        description: { en: 'Coordinates sub-agents', ko: '하위 에이전트 조율 패턴' },
      },
      {
        value: 'worker',
        label: 'Worker',
        description: { en: 'Runs a delegated task', ko: '하위 작업 실행 패턴' },
      },
      {
        value: 'plan-execute',
        label: 'Plan-Execute',
        description: {
          en: 'Plans first, then executes separately',
          ko: '계획 수립 후 실행 분리 패턴',
        },
      },
    ],
    defaultVariant: 'supervisor',
  },
  {
    id: 'langgraph:guardrail',
    domain: 'langgraph',
    label: 'Guardrail',
    description: {
      en: 'Input and output safety filter, PII masking',
      ko: '입출력 안전 필터·PII 마스킹',
    },
    icon: 'ShieldCheck',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: false,
    defaultTags: ['safety', 'post-process'],
    // 가드레일 변형 — 입력 필터 / 출력 필터 / PII 마스킹 / 면책 삽입 / 폴백.
    variants: [
      {
        value: 'input-filter',
        label: 'Input Filter',
        description: { en: 'Filters input', ko: '입력 필터링' },
      },
      {
        value: 'output-filter',
        label: 'Output Filter',
        description: { en: 'Filters output', ko: '출력 필터링' },
      },
      {
        value: 'pii-redact',
        label: 'PII Redact',
        description: { en: 'Masks PII', ko: 'PII 마스킹' },
      },
      {
        value: 'disclaimer-inject',
        label: 'Disclaimer Inject',
        description: { en: 'Adds a disclaimer', ko: '면책 문구 삽입' },
      },
      {
        value: 'fallback',
        label: 'Fallback',
        description: { en: 'Fallback on failure', ko: '실패 시 폴백' },
      },
    ],
    defaultVariant: 'output-filter',
  },
  {
    id: 'langgraph:checkpointer',
    domain: 'langgraph',
    label: 'Checkpointer',
    description: {
      en: 'Persists graph state (durable execution)',
      ko: '그래프 상태 영속화 (durable execution)',
    },
    icon: 'HardDrive',
    axis: 'structural',
    defaultTags: ['persistence', 'durable'],
    // 영속화 백엔드 변형 — 인메모리(개발) / Postgres / Redis.
    variants: [
      {
        value: 'memory',
        label: 'In-Memory',
        description: { en: 'In-memory (for development)', ko: '인메모리 (개발용)' },
      },
      {
        value: 'postgres',
        label: 'Postgres',
        description: { en: 'Postgres checkpointer', ko: 'Postgres 체크포인터' },
      },
      {
        value: 'redis',
        label: 'Redis',
        description: { en: 'Redis checkpointer', ko: 'Redis 체크포인터' },
      },
    ],
    defaultVariant: 'postgres',
  },
  {
    id: 'langgraph:custom',
    domain: 'langgraph',
    label: 'Custom Node',
    description: { en: 'Any function (name it yourself)', ko: '임의 함수 노드 (라벨 자유)' },
    icon: 'Box',
    axis: 'functional',
    usesLLMByDefault: false,
    llmLockable: false,
    defaultTags: ['custom'],
  },
];
