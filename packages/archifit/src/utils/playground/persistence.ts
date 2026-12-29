import type {
  Domain,
  EdgeData,
  EdgeKind,
  EdgeRoute,
  FragmentOperand,
  FragmentOperator,
  LoopBounds,
  FrameNode,
  Framework,
  GraphEdge,
  GraphNode,
  NodeData,
  PlaygroundSnapshot,
  Provider,
  StateFieldReducer,
  StateFieldType,
  StateSchemaField,
  ToolDefinition,
  ToolSource,
} from '@/types/playground';
import { SNAPSHOT_VERSION, isFrameColor } from '@/types/playground';

import { LocalizedError } from '@/i18n/localized';

import { DOMAIN_META, defaultProviderFor } from './catalog';
import { EDGE_META, isNavigability } from './edges';
import { FRAGMENT_OPERATORS, assignMissingOrders, isMessageKind } from './sequence';
import { isPseudoStateKind, parseActivities } from './stateMachine';
import { isActivityControlKind, isBarOrientation } from './activity';
import { isFlowStepKind } from './flowchart';
import { isDataFlowElementKind } from './dataFlow';
import { isInterfaceKind, isNodeSide } from './component';
import { isDeploymentNodeKind } from './deployment';
import { isCardinality, isOnDelete, parseColumns, parseIndexes } from './erd';
import { isC4BoundaryKind, isC4ElementKind } from './c4';
import { parseAssociationEnd, parseMembers } from './uml';

// localStorage key (v1 single document).
export const STORAGE_KEY = 'archifit:playground:v1';

const EDGE_KIND_VALUES = Object.keys(EDGE_META) as EdgeKind[];

const DOMAIN_VALUES: ReadonlyArray<Domain> = DOMAIN_META.map((m) => m.id);

const FRAMEWORK_VALUES: ReadonlyArray<Framework> = ['spring', 'nestjs', 'django', 'generic'];

const PROVIDER_VALUES: ReadonlyArray<Provider> = [
  ...DOMAIN_META.flatMap((m) => defaultProviderFor(m.id) ?? []),
  'generic',
];

// Literal arrays for runtime checks of the StateSchemaField / ToolDefinition unions
const STATE_FIELD_TYPE_VALUES: ReadonlyArray<StateFieldType> = [
  'string',
  'number',
  'boolean',
  'list',
  'dict',
  'annotated-messages',
];

const STATE_FIELD_REDUCER_VALUES: ReadonlyArray<StateFieldReducer> = [
  'replace',
  'add_messages',
  'merge',
  'custom',
];

const TOOL_SOURCE_VALUES: ReadonlyArray<ToolSource> = ['local', 'mcp'];

const MODEL_TIER_VALUES: ReadonlyArray<string> = ['small', 'medium', 'large'];

// Safely narrows whether a key exists on an outside object.
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPoint(value: unknown): value is { x: number; y: number } {
  return isRecord(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y);
}

function isRouteLabel(value: unknown): value is NonNullable<EdgeRoute['label']> {
  if (!isRecord(value) || !isPoint(value)) return false;
  const { side } = value as { side?: unknown };
  return side === undefined || isNodeSide(side);
}

function isRoute(value: unknown): value is EdgeRoute {
  return (
    isRecord(value) &&
    Array.isArray(value.points) &&
    value.points.length > 1 &&
    value.points.every(isPoint) &&
    (value.label === undefined || isRouteLabel(value.label)) &&
    isPoint(value.source) &&
    isPoint(value.target)
  );
}

function isRowCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function parseRows(value: unknown, id: string): number {
  if (!isRowCount(value))
    throw new LocalizedError({
      en: `Node ${id}: data.rows must be a positive integer.`,
      ko: `노드 ${id} 의 data.rows 가 양의 정수가 아닙니다.`,
    });
  return value;
}

function parseOperands(value: unknown, id: string): FragmentOperand[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new LocalizedError({
      en: `Node ${id}: data.operands must be a non-empty array.`,
      ko: `노드 ${id} 의 data.operands 가 비어 있지 않은 배열이 아닙니다.`,
    });
  }
  return value.map((o) => {
    if (!isRecord(o) || typeof o.guard !== 'string' || !isRowCount(o.rows)) {
      throw new LocalizedError({
        en: `Node ${id}: each data.operands item needs a guard string and a positive integer rows.`,
        ko: `노드 ${id} 의 data.operands 항목은 guard 문자열과 rows 양의 정수여야 합니다.`,
      });
    }
    return { guard: o.guard, rows: o.rows };
  });
}

function parseLoopBounds(value: unknown, id: string): LoopBounds {
  const min = isRecord(value) ? value.min : undefined;
  const max = isRecord(value) ? value.max : undefined;
  const minOk = typeof min === 'number' && Number.isInteger(min) && min >= 0;
  const maxOk = max === '*' || (typeof max === 'number' && Number.isInteger(max) && max >= 1);
  if (!minOk || !maxOk || (typeof max === 'number' && max < min)) {
    throw new LocalizedError({
      en: `Node ${id}: data.loop needs an integer min of 0 or more and a max that is '*' or an integer of at least min.`,
      ko: `노드 ${id} 의 data.loop 는 0 이상 정수 min 과 min 이상 정수 또는 '*' 인 max 여야 합니다.`,
    });
  }
  return { min, max };
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

// Builds a serialized snapshot from nodes/edges/frames/stateSchema/toolLibrary. A mutable copy.
export function exportSnapshot(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  stateSchema: ReadonlyArray<StateSchemaField> = [],
  toolLibrary: ReadonlyArray<ToolDefinition> = [],
  frames: ReadonlyArray<FrameNode> = []
): PlaygroundSnapshot {
  return {
    version: SNAPSHOT_VERSION,
    // Deep copy by JSON round trip to block outside mutation.
    nodes: JSON.parse(JSON.stringify(nodes)) as GraphNode[],
    edges: JSON.parse(JSON.stringify(edges)) as GraphEdge[],
    stateSchema: JSON.parse(JSON.stringify(stateSchema)) as StateSchemaField[],
    toolLibrary: JSON.parse(JSON.stringify(toolLibrary)) as ToolDefinition[],
    frames: JSON.parse(JSON.stringify(frames)) as FrameNode[],
  };
}

// Validates raw JSON from outside into a PlaygroundSnapshot. Throws a readable error on failure.
export function parseSnapshot(raw: unknown): PlaygroundSnapshot {
  if (!isRecord(raw)) {
    throw new LocalizedError({
      en: 'Invalid snapshot: not an object.',
      ko: '스냅샷 형식이 올바르지 않습니다: 객체가 아닙니다.',
    });
  }
  if (raw.version !== SNAPSHOT_VERSION) {
    throw new LocalizedError({
      en: `Unsupported snapshot version: ${String(raw.version)}`,
      ko: `지원하지 않는 스냅샷 버전입니다: ${String(raw.version)}`,
    });
  }
  if (!Array.isArray(raw.nodes)) {
    throw new LocalizedError({
      en: 'The snapshot has no nodes array.',
      ko: '스냅샷에 nodes 배열이 없습니다.',
    });
  }
  if (!Array.isArray(raw.edges)) {
    throw new LocalizedError({
      en: 'The snapshot has no edges array.',
      ko: '스냅샷에 edges 배열이 없습니다.',
    });
  }

  // Check nodes.
  const nodeIds = new Set<string>();
  const nodes: GraphNode[] = raw.nodes.map((item, index) => parseNode(item, index, nodeIds));

  // Check edges: source/target must be in the node id set.
  const edgeIds = new Set<string>();
  const edges: GraphEdge[] = raw.edges.map((item, index) =>
    parseEdge(item, index, nodeIds, edgeIds)
  );

  // Saves from before 304d40eb lack sourceHandle / targetHandle.
  // Passed to RF as is, all fall back to the first handle ('top'), and every edge looks
  // top to top. Fill in the nearest sides once from relative node positions,
  // and the next autosave stores the right values.
  const nodeById = new Map(nodes.map((n) => [n.id, n] as const));
  const migrated = assignMissingOrders(edges.map((edge) => migrateEdgeHandles(edge, nodeById)));

  // stateSchema / toolLibrary arrived after v0.2: restore as empty if missing (backward compat)
  const stateSchemaIds = new Set<string>();
  const stateSchema: StateSchemaField[] = Array.isArray(raw.stateSchema)
    ? raw.stateSchema.map((item, index) => parseStateField(item, index, stateSchemaIds))
    : [];

  const toolIds = new Set<string>();
  const toolLibrary: ToolDefinition[] = Array.isArray(raw.toolLibrary)
    ? raw.toolLibrary.map((item, index) => parseTool(item, index, toolIds))
    : [];

  // frames is optional: restore as empty if missing (backward compat)
  const frameIds = new Set<string>();
  const frames: FrameNode[] = Array.isArray(raw.frames)
    ? raw.frames.map((item, index) => parseFrame(item, index, frameIds))
    : [];

  return { version: SNAPSHOT_VERSION, nodes, edges: migrated, stateSchema, toolLibrary, frames };
}

// Guesses a source/target handle pair from the relative position of two nodes.
// Larger horizontal distance picks left/right, larger vertical picks top/bottom.
export function pickClosestHandlePair(
  source: GraphNode,
  target: GraphNode
): {
  sourceHandle: 'top' | 'right' | 'bottom' | 'left';
  targetHandle: 'top' | 'right' | 'bottom' | 'left';
} {
  const dx = target.position.x - source.position.x;
  const dy = target.position.y - source.position.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { sourceHandle: 'right', targetHandle: 'left' }
      : { sourceHandle: 'left', targetHandle: 'right' };
  }
  return dy >= 0
    ? { sourceHandle: 'bottom', targetHandle: 'top' }
    : { sourceHandle: 'top', targetHandle: 'bottom' };
}

// Fills an empty handle with a position-based guess. Existing values stay,
// so a handle the user chose is not overwritten.
export function migrateEdgeHandles(
  edge: GraphEdge,
  nodeById: ReadonlyMap<string, GraphNode>
): GraphEdge {
  const hasSource = typeof edge.sourceHandle === 'string';
  const hasTarget = typeof edge.targetHandle === 'string';
  if (hasSource && hasTarget) return edge;

  const source = nodeById.get(edge.source);
  const target = nodeById.get(edge.target);
  if (!source || !target) return edge;

  const picked = pickClosestHandlePair(source, target);
  return {
    ...edge,
    sourceHandle: hasSource ? edge.sourceHandle : picked.sourceHandle,
    targetHandle: hasTarget ? edge.targetHandle : picked.targetHandle,
  };
}

// Drops only the malformed fields. undefined if none remain.
function parseLlm(value: unknown): NodeData['llm'] {
  if (!isRecord(value)) return undefined;
  const llm: NonNullable<NodeData['llm']> = {};
  if (MODEL_TIER_VALUES.includes(value.modelTier as string)) {
    llm.modelTier = value.modelTier as typeof llm.modelTier;
  }
  if (typeof value.streamable === 'boolean') llm.streamable = value.streamable;
  if (isStringArray(value.boundTools)) llm.boundTools = [...value.boundTools];
  return Object.keys(llm).length > 0 ? llm : undefined;
}

function parseNode(raw: unknown, index: number, nodeIds: Set<string>): GraphNode {
  if (!isRecord(raw)) {
    throw new LocalizedError({
      en: `Node [${index}] is malformed.`,
      ko: `노드[${index}] 형식이 올바르지 않습니다.`,
    });
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0) {
    throw new LocalizedError({
      en: `Node [${index}]: id must be a non-empty string.`,
      ko: `노드[${index}] id 가 유효한 문자열이 아닙니다.`,
    });
  }
  if (nodeIds.has(raw.id)) {
    throw new LocalizedError({
      en: `Duplicate node id: ${raw.id}`,
      ko: `노드 id 가 중복되었습니다: ${raw.id}`,
    });
  }
  nodeIds.add(raw.id);

  if (!isRecord(raw.position)) {
    throw new LocalizedError({
      en: `Node ${raw.id} has no position.`,
      ko: `노드 ${raw.id} 의 position 이 없습니다.`,
    });
  }
  if (!isFiniteNumber(raw.position.x) || !isFiniteNumber(raw.position.y)) {
    throw new LocalizedError({
      en: `Node ${raw.id}: position coordinates must be numbers.`,
      ko: `노드 ${raw.id} 의 position 좌표가 숫자가 아닙니다.`,
    });
  }

  if (!isRecord(raw.data)) {
    throw new LocalizedError({
      en: `Node ${raw.id} has no data.`,
      ko: `노드 ${raw.id} 의 data 가 없습니다.`,
    });
  }
  const data = raw.data;
  if (typeof data.catalogId !== 'string') {
    throw new LocalizedError({
      en: `Node ${raw.id}: data.catalogId must be a string.`,
      ko: `노드 ${raw.id} 의 data.catalogId 가 문자열이 아닙니다.`,
    });
  }
  if (typeof data.label !== 'string') {
    throw new LocalizedError({
      en: `Node ${raw.id}: data.label must be a string.`,
      ko: `노드 ${raw.id} 의 data.label 이 문자열이 아닙니다.`,
    });
  }
  if (typeof data.domain !== 'string' || !DOMAIN_VALUES.includes(data.domain as Domain)) {
    throw new LocalizedError({
      en: `Node ${raw.id}: invalid data.domain: ${String(data.domain)}`,
      ko: `노드 ${raw.id} 의 data.domain 이 유효하지 않습니다: ${String(data.domain)}`,
    });
  }
  if (!isStringArray(data.tags)) {
    throw new LocalizedError({
      en: `Node ${raw.id}: data.tags must be an array of strings.`,
      ko: `노드 ${raw.id} 의 data.tags 가 문자열 배열이 아닙니다.`,
    });
  }
  if (data.description !== undefined && typeof data.description !== 'string') {
    throw new LocalizedError({
      en: `Node ${raw.id}: data.description must be a string.`,
      ko: `노드 ${raw.id} 의 data.description 이 문자열이 아닙니다.`,
    });
  }
  if (data.framework !== undefined && !FRAMEWORK_VALUES.includes(data.framework as Framework)) {
    throw new LocalizedError({
      en: `Node ${raw.id}: invalid data.framework: ${String(data.framework)}`,
      ko: `노드 ${raw.id} 의 data.framework 가 유효하지 않습니다: ${String(data.framework)}`,
    });
  }
  if (data.provider !== undefined && !PROVIDER_VALUES.includes(data.provider as Provider)) {
    throw new LocalizedError({
      en: `Node ${raw.id}: invalid data.provider: ${String(data.provider)}`,
      ko: `노드 ${raw.id} 의 data.provider 가 유효하지 않습니다: ${String(data.provider)}`,
    });
  }

  const llm = parseLlm(data.llm);
  const nodeData: NodeData = {
    catalogId: data.catalogId,
    domain: data.domain as Domain,
    label: data.label,
    tags: [...data.tags],
    ...(typeof data.description === 'string' ? { description: data.description } : {}),
    ...(data.emphasis === true ? { emphasis: true } : {}),
    ...(isFrameColor(data.color) ? { color: data.color } : {}),
    ...(typeof data.reason === 'string' ? { reason: data.reason } : {}),
    ...(isFiniteNumber(data.reasonDrop) ? { reasonDrop: data.reasonDrop } : {}),
    ...(data.reasonSide === 'right' ? { reasonSide: 'right' as const } : {}),
    ...(data.framework !== undefined ? { framework: data.framework as Framework } : {}),
    ...(data.provider !== undefined ? { provider: data.provider as Provider } : {}),
    ...(typeof data.variant === 'string' ? { variant: data.variant } : {}),
    ...(typeof data.usesLLM === 'boolean' ? { usesLLM: data.usesLLM } : {}),
    ...(llm ? { llm } : {}),
  };

  const base = {
    id: raw.id,
    position: { x: raw.position.x, y: raw.position.y },
    ...(typeof raw.selected === 'boolean' ? { selected: raw.selected } : {}),
  };
  if (raw.type === 'uml-class') {
    return {
      ...base,
      type: 'uml-class',
      data: { ...nodeData, members: parseMembers(data.members) },
    };
  }
  if (raw.type === 'seq-lifeline' || raw.type === 'seq-activation') {
    return { ...base, type: raw.type, data: { ...nodeData, rows: parseRows(data.rows, raw.id) } };
  }
  if (raw.type === 'seq-fragment') {
    if (!FRAGMENT_OPERATORS.includes(data.operator as FragmentOperator)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.operator: ${String(data.operator)}`,
        ko: `노드 ${raw.id} 의 data.operator 가 유효하지 않습니다: ${String(data.operator)}`,
      });
    }
    if (!isFiniteNumber(data.width) || data.width <= 0) {
      throw new LocalizedError({
        en: `Node ${raw.id}: data.width must be a positive number.`,
        ko: `노드 ${raw.id} 의 data.width 가 양수가 아닙니다.`,
      });
    }
    return {
      ...base,
      type: 'seq-fragment',
      data: {
        ...nodeData,
        operator: data.operator as FragmentOperator,
        operands: parseOperands(data.operands, raw.id),
        width: data.width,
        ...(data.operator === 'loop' && data.loop !== undefined
          ? { loop: parseLoopBounds(data.loop, raw.id) }
          : {}),
      },
    };
  }
  if (raw.type === 'sm-state') {
    return {
      ...base,
      type: 'sm-state',
      data: { ...nodeData, activities: parseActivities(data.activities, raw.id) },
    };
  }
  if (raw.type === 'sm-pseudo') {
    if (!isPseudoStateKind(data.pseudo)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.pseudo: ${String(data.pseudo)}`,
        ko: `노드 ${raw.id} 의 data.pseudo 가 유효하지 않습니다: ${String(data.pseudo)}`,
      });
    }
    return { ...base, type: 'sm-pseudo', data: { ...nodeData, pseudo: data.pseudo } };
  }
  if (
    raw.type === 'sm-composite' ||
    raw.type === 'act-partition' ||
    raw.type === 'ls-layer' ||
    raw.type === 'df-boundary' ||
    raw.type === 'dep-node' ||
    raw.type === 'c4-boundary'
  ) {
    if (!isFiniteNumber(data.width) || data.width <= 0) {
      throw new LocalizedError({
        en: `Node ${raw.id}: data.width must be a positive number.`,
        ko: `노드 ${raw.id} 의 data.width 가 양수가 아닙니다.`,
      });
    }
    if (!isFiniteNumber(data.height) || data.height <= 0) {
      throw new LocalizedError({
        en: `Node ${raw.id}: data.height must be a positive number.`,
        ko: `노드 ${raw.id} 의 data.height 가 양수가 아닙니다.`,
      });
    }
    const size = { width: data.width, height: data.height };
    if (raw.type === 'c4-boundary') {
      if (!isC4BoundaryKind(data.boundary)) {
        throw new LocalizedError({
          en: `Node ${raw.id}: invalid data.boundary: ${String(data.boundary)}`,
          ko: `노드 ${raw.id} 의 data.boundary 가 유효하지 않습니다: ${String(data.boundary)}`,
        });
      }
      return {
        ...base,
        type: 'c4-boundary',
        data: { ...nodeData, ...size, boundary: data.boundary },
      };
    }
    if (raw.type === 'sm-composite') {
      // Old files without regions open with one region.
      const regions = data.regions ?? 1;
      if (!isRowCount(regions)) {
        throw new LocalizedError({
          en: `Node ${raw.id}: data.regions must be a positive integer.`,
          ko: `노드 ${raw.id} 의 data.regions 가 양의 정수가 아닙니다.`,
        });
      }
      return { ...base, type: 'sm-composite', data: { ...nodeData, ...size, regions } };
    }
    if (raw.type !== 'dep-node') return { ...base, type: raw.type, data: { ...nodeData, ...size } };
    if (!isDeploymentNodeKind(data.nodeKind)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.nodeKind: ${String(data.nodeKind)}`,
        ko: `노드 ${raw.id} 의 data.nodeKind 가 유효하지 않습니다: ${String(data.nodeKind)}`,
      });
    }
    return { ...base, type: 'dep-node', data: { ...nodeData, ...size, nodeKind: data.nodeKind } };
  }
  if (raw.type === 'cmp-component') {
    if (!Array.isArray(data.ports) || !data.ports.every(isNodeSide)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.ports.`,
        ko: `노드 ${raw.id} 의 data.ports 가 유효하지 않습니다.`,
      });
    }
    return { ...base, type: 'cmp-component', data: { ...nodeData, ports: data.ports } };
  }
  if (raw.type === 'cmp-interface') {
    if (!isInterfaceKind(data.interfaceKind)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.interfaceKind: ${String(data.interfaceKind)}`,
        ko: `노드 ${raw.id} 의 data.interfaceKind 가 유효하지 않습니다: ${String(data.interfaceKind)}`,
      });
    }
    return {
      ...base,
      type: 'cmp-interface',
      data: { ...nodeData, interfaceKind: data.interfaceKind },
    };
  }
  if (raw.type === 'erd-entity') {
    const indexes = parseIndexes(data.indexes);
    return {
      ...base,
      type: 'erd-entity',
      data: {
        ...nodeData,
        columns: parseColumns(data.columns),
        ...(indexes.length > 0 ? { indexes } : {}),
      },
    };
  }
  if (raw.type === 'c4-element') {
    if (!isC4ElementKind(data.c4Kind)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.c4Kind: ${String(data.c4Kind)}`,
        ko: `노드 ${raw.id} 의 data.c4Kind 가 유효하지 않습니다: ${String(data.c4Kind)}`,
      });
    }
    return {
      ...base,
      type: 'c4-element',
      data: {
        ...nodeData,
        c4Kind: data.c4Kind,
        technology: typeof data.technology === 'string' ? data.technology : '',
      },
    };
  }
  if (raw.type === 'tree-item') return { ...base, type: 'tree-item', data: nodeData };
  if (raw.type === 'legend') return { ...base, type: 'legend', data: nodeData };
  if (raw.type === 'dep-artifact') return { ...base, type: 'dep-artifact', data: nodeData };
  if (raw.type === 'act-action') return { ...base, type: 'act-action', data: nodeData };
  if (raw.type === 'act-control') {
    if (!isActivityControlKind(data.control)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.control: ${String(data.control)}`,
        ko: `노드 ${raw.id} 의 data.control 이 유효하지 않습니다: ${String(data.control)}`,
      });
    }
    return { ...base, type: 'act-control', data: { ...nodeData, control: data.control } };
  }
  if (raw.type === 'fc-step') {
    if (!isFlowStepKind(data.step)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.step: ${String(data.step)}`,
        ko: `노드 ${raw.id} 의 data.step 이 유효하지 않습니다: ${String(data.step)}`,
      });
    }
    return { ...base, type: 'fc-step', data: { ...nodeData, step: data.step } };
  }
  if (raw.type === 'df-element') {
    if (!isDataFlowElementKind(data.element)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.element: ${String(data.element)}`,
        ko: `노드 ${raw.id} 의 data.element 가 유효하지 않습니다: ${String(data.element)}`,
      });
    }
    return { ...base, type: 'df-element', data: { ...nodeData, element: data.element } };
  }
  if (raw.type === 'act-bar') {
    if (!isBarOrientation(data.orientation)) {
      throw new LocalizedError({
        en: `Node ${raw.id}: invalid data.orientation: ${String(data.orientation)}`,
        ko: `노드 ${raw.id} 의 data.orientation 이 유효하지 않습니다: ${String(data.orientation)}`,
      });
    }
    return { ...base, type: 'act-bar', data: { ...nodeData, orientation: data.orientation } };
  }
  return { ...base, data: nodeData, ...(raw.type === 'domain' ? { type: 'domain' } : {}) };
}

function parseEdge(
  raw: unknown,
  index: number,
  nodeIds: ReadonlySet<string>,
  edgeIds: Set<string>
): GraphEdge {
  if (!isRecord(raw)) {
    throw new LocalizedError({
      en: `Edge [${index}] is malformed.`,
      ko: `엣지[${index}] 형식이 올바르지 않습니다.`,
    });
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0) {
    throw new LocalizedError({
      en: `Edge [${index}]: id must be a non-empty string.`,
      ko: `엣지[${index}] id 가 유효한 문자열이 아닙니다.`,
    });
  }
  if (edgeIds.has(raw.id)) {
    throw new LocalizedError({
      en: `Duplicate edge id: ${raw.id}`,
      ko: `엣지 id 가 중복되었습니다: ${raw.id}`,
    });
  }
  edgeIds.add(raw.id);

  if (typeof raw.source !== 'string') {
    throw new LocalizedError({
      en: `Edge ${raw.id}: source must be a string.`,
      ko: `엣지 ${raw.id} 의 source 가 문자열이 아닙니다.`,
    });
  }
  if (typeof raw.target !== 'string') {
    throw new LocalizedError({
      en: `Edge ${raw.id}: target must be a string.`,
      ko: `엣지 ${raw.id} 의 target 이 문자열이 아닙니다.`,
    });
  }
  if (!nodeIds.has(raw.source)) {
    throw new LocalizedError({
      en: `Edge ${raw.id}: source node does not exist: ${raw.source}`,
      ko: `엣지 ${raw.id} 의 source 노드가 존재하지 않습니다: ${raw.source}`,
    });
  }
  if (!nodeIds.has(raw.target)) {
    throw new LocalizedError({
      en: `Edge ${raw.id}: target node does not exist: ${raw.target}`,
      ko: `엣지 ${raw.id} 의 target 노드가 존재하지 않습니다: ${raw.target}`,
    });
  }

  if (!isRecord(raw.data)) {
    throw new LocalizedError({
      en: `Edge ${raw.id} has no data.`,
      ko: `엣지 ${raw.id} 의 data 가 없습니다.`,
    });
  }
  if (typeof raw.data.kind !== 'string' || !EDGE_KIND_VALUES.includes(raw.data.kind as EdgeKind)) {
    throw new LocalizedError({
      en: `Edge ${raw.id}: data.kind is not a valid EdgeKind: ${String(raw.data.kind)}`,
      ko: `엣지 ${raw.id} 의 data.kind 가 유효한 EdgeKind 가 아닙니다: ${String(raw.data.kind)}`,
    });
  }
  if (raw.data.label !== undefined && typeof raw.data.label !== 'string') {
    throw new LocalizedError({
      en: `Edge ${raw.id}: data.label must be a string.`,
      ko: `엣지 ${raw.id} 의 data.label 이 문자열이 아닙니다.`,
    });
  }

  // Also keeps EdgeData metadata besides kind / label (router condition, cycle, tool, stream, etc.)
  // so JSON copy/paste and import/export do not lose conditional or cycle edge info.
  // This enrichment is optional: a wrong type is dropped silently, not thrown (label stays strict).
  const d = raw.data;
  const kind = raw.data.kind as EdgeKind;
  if (
    d.order !== undefined &&
    !(
      isMessageKind(kind) &&
      typeof d.order === 'number' &&
      Number.isInteger(d.order) &&
      d.order >= 0
    )
  ) {
    throw new LocalizedError({
      en: `Edge ${raw.id}: data.order must be an integer of 0 or more on a sequence message.`,
      ko: `엣지 ${raw.id} 의 data.order 는 시퀀스 메시지의 0 이상 정수여야 합니다.`,
    });
  }
  const sourceEnd = parseAssociationEnd(d.sourceEnd);
  const targetEnd = parseAssociationEnd(d.targetEnd);
  const edgeData: EdgeData = {
    kind,
    ...(isFrameColor(d.color) ? { color: d.color } : {}),
    ...(typeof d.order === 'number' ? { order: d.order } : {}),
    ...(typeof d.label === 'string' ? { label: d.label } : {}),
    ...(typeof d.event === 'string' ? { event: d.event } : {}),
    ...(typeof d.guard === 'string' ? { guard: d.guard } : {}),
    ...(typeof d.action === 'string' ? { action: d.action } : {}),
    ...(typeof d.description === 'string' ? { description: d.description } : {}),
    ...(typeof d.technology === 'string' ? { technology: d.technology } : {}),
    ...(typeof d.routerCondition === 'string' ? { routerCondition: d.routerCondition } : {}),
    ...(typeof d.routerKey === 'string' ? { routerKey: d.routerKey } : {}),
    ...(isFiniteNumber(d.maxIterations) ? { maxIterations: d.maxIterations } : {}),
    ...(typeof d.breakWhen === 'string' ? { breakWhen: d.breakWhen } : {}),
    ...(typeof d.toolName === 'string' ? { toolName: d.toolName } : {}),
    ...(typeof d.parallel === 'boolean' ? { parallel: d.parallel } : {}),
    ...(typeof d.reducer === 'string' ? { reducer: d.reducer as EdgeData['reducer'] } : {}),
    ...(typeof d.messageRole === 'string'
      ? { messageRole: d.messageRole as EdgeData['messageRole'] }
      : {}),
    ...(typeof d.interruptReason === 'string' ? { interruptReason: d.interruptReason } : {}),
    ...(typeof d.streamChannel === 'string'
      ? { streamChannel: d.streamChannel as EdgeData['streamChannel'] }
      : {}),
    ...(sourceEnd ? { sourceEnd } : {}),
    ...(targetEnd ? { targetEnd } : {}),
    ...(isCardinality(d.sourceCardinality) ? { sourceCardinality: d.sourceCardinality } : {}),
    ...(isCardinality(d.targetCardinality) ? { targetCardinality: d.targetCardinality } : {}),
    ...(EDGE_META[kind].cardinalityEnds && isOnDelete(d.onDelete) ? { onDelete: d.onDelete } : {}),
    ...(isNavigability(d.sourceNavigability) ? { sourceNavigability: d.sourceNavigability } : {}),
    ...(isNavigability(d.targetNavigability) ? { targetNavigability: d.targetNavigability } : {}),
    ...(isRoute(d.route) ? { route: d.route } : {}),
  };

  // sourceHandle / targetHandle are optional: null or a string like 'top'/'right'/'bottom'/'left'
  if (
    raw.sourceHandle !== undefined &&
    raw.sourceHandle !== null &&
    typeof raw.sourceHandle !== 'string'
  ) {
    throw new LocalizedError({
      en: `Edge ${raw.id}: sourceHandle is malformed.`,
      ko: `엣지 ${raw.id} 의 sourceHandle 형식이 올바르지 않습니다.`,
    });
  }
  if (
    raw.targetHandle !== undefined &&
    raw.targetHandle !== null &&
    typeof raw.targetHandle !== 'string'
  ) {
    throw new LocalizedError({
      en: `Edge ${raw.id}: targetHandle is malformed.`,
      ko: `엣지 ${raw.id} 의 targetHandle 형식이 올바르지 않습니다.`,
    });
  }

  const edge: GraphEdge = {
    id: raw.id,
    source: raw.source,
    target: raw.target,
    data: edgeData,
    ...(raw.sourceHandle !== undefined ? { sourceHandle: raw.sourceHandle as string | null } : {}),
    ...(raw.targetHandle !== undefined ? { targetHandle: raw.targetHandle as string | null } : {}),
    ...(typeof raw.selected === 'boolean' ? { selected: raw.selected } : {}),
    ...(raw.type === 'semantic' ? { type: raw.type } : {}),
  };
  return edge;
}

function parseStateField(raw: unknown, index: number, ids: Set<string>): StateSchemaField {
  if (!isRecord(raw)) {
    throw new LocalizedError({
      en: `stateSchema[${index}] is malformed.`,
      ko: `stateSchema[${index}] 형식이 올바르지 않습니다.`,
    });
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0) {
    throw new LocalizedError({
      en: `stateSchema[${index}]: id must be a non-empty string.`,
      ko: `stateSchema[${index}] id 가 유효한 문자열이 아닙니다.`,
    });
  }
  if (ids.has(raw.id)) {
    throw new LocalizedError({
      en: `Duplicate stateSchema id: ${raw.id}`,
      ko: `stateSchema id 가 중복되었습니다: ${raw.id}`,
    });
  }
  ids.add(raw.id);
  if (typeof raw.fieldName !== 'string') {
    throw new LocalizedError({
      en: `stateSchema ${raw.id}: fieldName must be a string.`,
      ko: `stateSchema ${raw.id} 의 fieldName 이 문자열이 아닙니다.`,
    });
  }
  if (
    typeof raw.type !== 'string' ||
    !STATE_FIELD_TYPE_VALUES.includes(raw.type as StateFieldType)
  ) {
    throw new LocalizedError({
      en: `stateSchema ${raw.id}: invalid type: ${String(raw.type)}`,
      ko: `stateSchema ${raw.id} 의 type 이 유효하지 않습니다: ${String(raw.type)}`,
    });
  }
  if (
    typeof raw.reducer !== 'string' ||
    !STATE_FIELD_REDUCER_VALUES.includes(raw.reducer as StateFieldReducer)
  ) {
    throw new LocalizedError({
      en: `stateSchema ${raw.id}: invalid reducer: ${String(raw.reducer)}`,
      ko: `stateSchema ${raw.id} 의 reducer 가 유효하지 않습니다: ${String(raw.reducer)}`,
    });
  }
  if (typeof raw.defaultValue !== 'string') {
    throw new LocalizedError({
      en: `stateSchema ${raw.id}: defaultValue must be a string.`,
      ko: `stateSchema ${raw.id} 의 defaultValue 가 문자열이 아닙니다.`,
    });
  }
  return {
    id: raw.id,
    fieldName: raw.fieldName,
    type: raw.type as StateFieldType,
    reducer: raw.reducer as StateFieldReducer,
    defaultValue: raw.defaultValue,
  };
}

function parseTool(raw: unknown, index: number, ids: Set<string>): ToolDefinition {
  if (!isRecord(raw)) {
    throw new LocalizedError({
      en: `toolLibrary[${index}] is malformed.`,
      ko: `toolLibrary[${index}] 형식이 올바르지 않습니다.`,
    });
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0) {
    throw new LocalizedError({
      en: `toolLibrary[${index}]: id must be a non-empty string.`,
      ko: `toolLibrary[${index}] id 가 유효한 문자열이 아닙니다.`,
    });
  }
  if (ids.has(raw.id)) {
    throw new LocalizedError({
      en: `Duplicate toolLibrary id: ${raw.id}`,
      ko: `toolLibrary id 가 중복되었습니다: ${raw.id}`,
    });
  }
  ids.add(raw.id);
  if (typeof raw.name !== 'string') {
    throw new LocalizedError({
      en: `toolLibrary ${raw.id}: name must be a string.`,
      ko: `toolLibrary ${raw.id} 의 name 이 문자열이 아닙니다.`,
    });
  }
  if (typeof raw.source !== 'string' || !TOOL_SOURCE_VALUES.includes(raw.source as ToolSource)) {
    throw new LocalizedError({
      en: `toolLibrary ${raw.id}: invalid source: ${String(raw.source)}`,
      ko: `toolLibrary ${raw.id} 의 source 가 유효하지 않습니다: ${String(raw.source)}`,
    });
  }
  if (raw.endpoint !== undefined && typeof raw.endpoint !== 'string') {
    throw new LocalizedError({
      en: `toolLibrary ${raw.id}: endpoint must be a string.`,
      ko: `toolLibrary ${raw.id} 의 endpoint 가 문자열이 아닙니다.`,
    });
  }
  if (raw.schema !== undefined && typeof raw.schema !== 'string') {
    throw new LocalizedError({
      en: `toolLibrary ${raw.id}: schema must be a string.`,
      ko: `toolLibrary ${raw.id} 의 schema 가 문자열이 아닙니다.`,
    });
  }
  return {
    id: raw.id,
    name: raw.name,
    source: raw.source as ToolSource,
    ...(typeof raw.endpoint === 'string' ? { endpoint: raw.endpoint } : {}),
    ...(typeof raw.schema === 'string' ? { schema: raw.schema } : {}),
  };
}

function parseFrame(raw: unknown, index: number, ids: Set<string>): FrameNode {
  if (!isRecord(raw)) {
    throw new LocalizedError({
      en: `frames[${index}] is malformed.`,
      ko: `frames[${index}] 형식이 올바르지 않습니다.`,
    });
  }
  if (typeof raw.id !== 'string' || raw.id.length === 0) {
    throw new LocalizedError({
      en: `frames[${index}]: id must be a non-empty string.`,
      ko: `frames[${index}] id 가 유효한 문자열이 아닙니다.`,
    });
  }
  if (ids.has(raw.id)) {
    throw new LocalizedError({
      en: `Duplicate frame id: ${raw.id}`,
      ko: `frame id 가 중복되었습니다: ${raw.id}`,
    });
  }
  ids.add(raw.id);
  if (
    !isRecord(raw.position) ||
    !isFiniteNumber(raw.position.x) ||
    !isFiniteNumber(raw.position.y)
  ) {
    throw new LocalizedError({
      en: `Frame ${raw.id}: position coordinates must be numbers.`,
      ko: `frame ${raw.id} 의 position 좌표가 숫자가 아닙니다.`,
    });
  }
  if (!isFiniteNumber(raw.width) || !isFiniteNumber(raw.height)) {
    throw new LocalizedError({
      en: `Frame ${raw.id}: width and height must be numbers.`,
      ko: `frame ${raw.id} 의 width/height 가 숫자가 아닙니다.`,
    });
  }
  if (typeof raw.label !== 'string') {
    throw new LocalizedError({
      en: `Frame ${raw.id}: label must be a string.`,
      ko: `frame ${raw.id} 의 label 이 문자열이 아닙니다.`,
    });
  }
  if (!isFrameColor(raw.color)) {
    throw new LocalizedError({
      en: `Frame ${raw.id}: invalid color: ${String(raw.color)}`,
      ko: `frame ${raw.id} 의 color 가 유효하지 않습니다: ${String(raw.color)}`,
    });
  }
  return {
    id: raw.id,
    position: { x: raw.position.x, y: raw.position.y },
    width: raw.width,
    height: raw.height,
    label: raw.label,
    ...(isFiniteNumber(raw.titleX) ? { titleX: raw.titleX } : {}),
    color: raw.color,
  };
}

// Reads localStorage. null in SSR or when disabled. Broken data is silently null.
export function loadFromLocalStorage(): PlaygroundSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parseSnapshot(parsed);
  } catch {
    // The caller need not know about a broken save: start with an empty canvas.
    return null;
  }
}

// Saves to localStorage. No-op in SSR.
export function saveToLocalStorage(snapshot: PlaygroundSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore quota errors and the like, so the UX is not blocked.
  }
}

// Default download filename: playground-YYYYMMDD-HHmm.json (local time).
function defaultFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = now.getFullYear();
  const mm = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const hh = pad(now.getHours());
  const mi = pad(now.getMinutes());
  return `playground-${yyyy}${mm}${dd}-${hh}${mi}.json`;
}

// Triggers a browser download. No-op in SSR.
export function downloadSnapshotFile(snapshot: PlaygroundSnapshot, filename?: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const json = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename ?? defaultFilename();
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Reads an import file into a validated snapshot. Rethrows JSON syntax errors with a message.
export async function readSnapshotFile(file: File): Promise<PlaygroundSnapshot> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new LocalizedError({
      en: `Invalid JSON: ${message}`,
      ko: `JSON 형식이 올바르지 않습니다: ${message}`,
    });
  }
  return parseSnapshot(parsed);
}
