// Turns a diagram description from the AI into a canvas snapshot, and shrinks the canvas into a
// form the AI reads. Only pure functions that leave the store alone. tools.ts puts it on canvas.

import type {
  Domain,
  EdgeKind,
  FrameColor,
  FrameNode,
  GraphEdge,
  GraphNode,
  NodeData,
  NodeShape,
  PlaygroundSnapshot,
} from '@/types/playground';
import { FRAME_COLORS, SNAPSHOT_VERSION, isFrameColor } from '@/types/playground';

import { buildNode, uuid } from '../buildNode';
import { VISIBLE_DOMAINS, defaultProviderFor, getCatalogItem, listByDomain } from '../catalog';
import { cutsDescription, drawsDescription } from '../description';
import {
  DEFAULT_EDGE_KIND_BY_DOMAIN,
  EDGE_KINDS_BY_DOMAIN,
  EDGE_META,
  type EdgeMeta,
} from '../edges';
import { CARDINALITIES, ON_DELETE } from '../erd';
import { boundsOf, findFreeRegion, getFrameRect, getNodeRect, isContainerNode } from '../geometry';
import { isLayer } from '../layerStack';
import { READABLE_ZOOM, SCREEN, applyLayoutResult, autoLayout } from '../layout';
import { parseSnapshot } from '../persistence';
import {
  ACTIVATION_WIDTH,
  LANE_GAP,
  LIFELINE_WIDTH,
  ROW_HEIGHT,
  isLifeline,
  isMessageKind,
  messageScope,
  nextOrder,
  rowOffset,
  sequenceNodeSize,
  type LifelineNode,
} from '../sequence';
import { diagramBounds } from '../shareLink';
import { KEEP_IT_READABLE, WHEN_NOTHING_FITS } from './guide';
import { DIRECTIONS, EDGES, FRAMES, NODES } from './inputSchema';
import { arrange, readParents } from './arrange';

type Args = Record<string, unknown>;
type Direction = (typeof DIRECTIONS)[number];

const ORIGIN = { x: 50, y: 50 };
// How far a Fragment extends past its outer Lifelines
const FRAGMENT_MARGIN = 10;

// ---- Reading arguments ----

function isRecord(value: unknown): value is Args {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function records(args: Args, key: string): Args[] {
  const value = args[key];
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every(isRecord)) {
    throw new Error(`${key} must be an array of objects.`);
  }
  return value;
}

function text(args: Args, key: string): string | undefined {
  const value = args[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new Error(`${key} must be a string.`);
  return value;
}

function required(args: Args, key: string, where: string): string {
  const value = text(args, key);
  if (!value) throw new Error(`${where} is missing ${key}.`);
  return value;
}

function extra(args: Args): Args {
  if (args.data === undefined) return {};
  if (!isRecord(args.data)) throw new Error('data must be an object.');
  const { color } = args.data;
  if (color !== undefined && !isFrameColor(color)) {
    throw new Error(`Unknown color: ${String(color)}. Colors: ${FRAME_COLORS.join(', ')}`);
  }
  return args.data;
}

const NODE_FIELDS = Object.keys(NODES.items.properties);
const EDGE_FIELDS = Object.keys(EDGES.items.properties);
const FRAME_FIELDS = Object.keys(FRAMES.items.properties);

// Silently dropping unknown fields would draw a diagram that lacks info such as cardinality.
function onlyFields(specs: Args[], key: string, fields: string[]): Args[] {
  for (const spec of specs) {
    const unknown = Object.keys(spec).filter((k) => !fields.includes(k));
    if (unknown.length === 0) continue;
    const hint = fields.includes('data')
      ? ' Put fields listed by the part or edge kind in data.'
      : '';
    throw new Error(
      `${key} items have no field ${unknown.join(', ')}. Fields: ${fields.join(', ')}.${hint}`
    );
  }
  return specs;
}

function wholeNumber(args: Args, key: string, fallback: number, min: number): number {
  const value = args[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    throw new Error(`${key} must be an integer of at least ${min}.`);
  }
  return value;
}

export function readDirection(args: Args, fallback: Direction): Direction {
  if (args.direction === undefined) return fallback;
  const direction = DIRECTIONS.find((d) => d === args.direction);
  if (!direction) throw new Error(`direction must be ${DIRECTIONS.join(' or ')}.`);
  return direction;
}

// ---- Parts list ----

const COLUMN_HINT =
  'columns: [{ name, type, pk: boolean, fk: boolean, unique: boolean, notNull: boolean }], indexes: [{ columns: [name], unique: boolean }]. unique, notNull, and indexes are for a database schema. Leave them out when only the design matters. A UNIQUE over several columns is a unique index';
const MEMBER_HINT =
  'members: { attributes: [{ visibility: "+|-|#|~", name, type, isStatic }], operations: [{ visibility, name, params, returnType, isStatic, isAbstract }] }';
const SIZE_HINT = 'Use it as the parent of other nodes. It resizes to fit.';
const C4_HINT = 'technology: name of the technology';

// Extra data fields each shape accepts
const DATA_HINT: Partial<Record<NodeShape, string>> = {
  'class-box': MEMBER_HINT,
  entity: COLUMN_HINT,
  lifeline:
    'Lifelines stand left to right in the order you list the nodes. Their length follows the number of messages.',
  activation:
    'Set parent to a Lifeline and row to the starting row (from 0). rows: number of rows it covers',
  fragment:
    'Set parent to the leftmost Lifeline, row to the starting row (from 0), and span to the number of Lifelines it covers. operator: alt|opt|loop|par|break|critical, operands: [{ guard, rows }], loop: { min, max }',
  state: 'activities: { entry, do, exit, internal: [{ event, guard, action }] }',
  'composite-state': `${SIZE_HINT} regions: number of regions to divide it into`,
  partition: SIZE_HINT,
  layer: `${SIZE_HINT} Layers rest on each other from top to bottom in the order you list them. Do not draw lines to a layer`,
  'trust-boundary': SIZE_HINT,
  component: 'ports: ("top"|"right"|"bottom"|"left")[]',
  'deployment-node': SIZE_HINT,
  'execution-environment': SIZE_HINT,
  'c4-person': C4_HINT,
  'c4-software-system': C4_HINT,
  'c4-external-system': C4_HINT,
  'c4-container': C4_HINT,
  'c4-database': C4_HINT,
  'c4-component': C4_HINT,
  'c4-system-boundary': SIZE_HINT,
  'c4-container-boundary': SIZE_HINT,
};

// data fields that mean something for each edge kind.
const EDGE_HINT: Partial<Record<EdgeKind, string>> = {
  'lg-conditional': 'routerCondition: branch condition, routerKey: state field it reads',
  'lg-cycle': 'maxIterations: integer of 1 or more (required), breakWhen: exit condition',
  'lg-tool-invoke': 'toolName',
  'lg-tool-result': 'toolName',
  'lg-interrupt': 'interruptReason',
  'be-emits':
    'From a Command to a Domain Event. A drawing of only commands, domain events, and read models becomes an event model: one row for each, stages left to right in the order you list them. Name a command as a request (Place order) and an event as a fact (Order placed)',
  'be-projects': 'From a Domain Event to a Read Model',
  'be-reads': 'From the part that reads to the store',
  'be-writes': 'From the part that writes to the store',
  'df-flow': 'Name the data that moves in label, on every line',
};

function edgeHint(meta: EdgeMeta): string | undefined {
  const hints = [
    EDGE_HINT[meta.kind],
    meta.labelFields && `${meta.labelFields.join(', ')}. label fills ${meta.labelFields[0]}`,
    meta.cardinalityEnds &&
      `sourceCardinality, targetCardinality: ${CARDINALITIES.join('|')}. onDelete: ${ON_DELETE.join('|')}, what happens to the child row when the parent row is deleted`,
    meta.associationEnds && 'sourceEnd, targetEnd: { multiplicity: "0..*", role }',
    meta.sequence && 'The order you list them is the time order. Each message takes one row',
  ].filter(Boolean);
  return hints.length > 0 ? hints.join('. ') : undefined;
}

export function listParts(args: Args) {
  const domain = text(args, 'domain');
  if (domain === undefined) {
    return {
      domains: VISIBLE_DOMAINS.map(({ id, label, question }) => ({
        id,
        label,
        question,
        parts: listByDomain(id).map((c) => c.label),
      })),
      rules: [...WHEN_NOTHING_FITS, ...KEEP_IT_READABLE],
    };
  }
  if (!VISIBLE_DOMAINS.some((d) => d.id === domain)) {
    throw new Error(
      `Unknown domain: ${domain}. Available values: ${VISIBLE_DOMAINS.map((d) => d.id).join(', ')}`
    );
  }
  return {
    parts: listByDomain(domain as Domain).map((c) => ({
      part: c.id,
      label: c.label,
      description: c.description?.en,
      variants: c.variants?.map((v) => v.value),
      data: c.shape && DATA_HINT[c.shape],
    })),
    edgeKinds: EDGE_KINDS_BY_DOMAIN[domain as Domain].map((kind) => ({
      kind,
      label: EDGE_META[kind].label,
      default: kind === DEFAULT_EDGE_KIND_BY_DOMAIN[domain as Domain] || undefined,
      data: edgeHint(EDGE_META[kind]),
    })),
  };
}

// ---- Read ----

export function describeDiagram(
  snap: PlaygroundSnapshot,
  selection: { nodeIds: string[]; edgeIds: string[]; frameIds: string[] }
) {
  const frames = snap.frames ?? [];
  const parents = readParents(snap.nodes, frames);
  return {
    nodes: snap.nodes
      .filter((n) => n.type !== 'legend')
      .map((n) => {
        const { catalogId, label, description, ...rest } = n.data;
        const data: Args = { ...rest };
        delete data.domain;
        return { id: n.id, part: catalogId, label, description, parent: parents.get(n.id), data };
      }),
    edges: snap.edges.map((e) => {
      const { kind, label, ...data } = e.data;
      delete data.route;
      return { id: e.id, from: e.source, to: e.target, kind, label, data };
    }),
    frames: frames.map(({ id, label, color }) => ({ id, label, color, parent: parents.get(id) })),
    selected: [...selection.nodeIds, ...selection.edgeIds, ...selection.frameIds],
  };
}

/** What a reader would miss in the drawing, so that the AI can fix it */
export function drawingWarnings({ nodes, frames = [] }: PlaygroundSnapshot): string[] {
  const names = (found: GraphNode[]) => found.map((n) => n.data.label).join(', ');
  // These two also leave out the reason.
  const bare = (n: GraphNode) => n.type === 'seq-activation' || n.type === 'seq-fragment';
  const hidden = nodes.filter((n) => n.data.description && !drawsDescription(n) && !bare(n));
  const silent = nodes.filter((n) => (n.data.description || n.data.reason) && bare(n));
  const cut = nodes.filter(cutsDescription);
  const { width, height } = diagramBounds({ nodes, frames });
  const zoom = Math.min(SCREEN.width / width, SCREEN.height / height);
  return [
    ...(hidden.length > 0
      ? [
          `These symbols do not draw a description, so it shows only after a click: ${names(hidden)}. Say it in the label of a connected line, or in data.reason if the reader must not miss it.`,
        ]
      : []),
    ...(silent.length > 0
      ? [
          `Activations and fragments draw neither a description nor data.reason: ${names(silent)}. Say it in the label of a message or the guard of an operand.`,
        ]
      : []),
    ...(cut.length > 0
      ? [
          `These descriptions are cut off, so the rest shows only after a click: ${names(cut)}. Shorten them, or move what the reader must not miss to data.reason.`,
        ]
      : []),
    ...(zoom < READABLE_ZOOM
      ? [
          `The text is too small to read when the whole drawing fits one screen (zoom ${zoom.toFixed(2)}), so the page opens at the start of the drawing. Split it into an overview and a detail diagram if the reader needs to see it at once.`,
        ]
      : []),
  ];
}

// ---- Write ----

interface Draft {
  nodes: GraphNode[];
  edges: GraphEdge[];
  frames: FrameNode[];
}

export interface DiagramChange {
  snapshot: PlaygroundSnapshot;
  // AI id → canvas id
  ids: Record<string, string>;
  // Newly drawn or changed nodes and frames
  touched: string[];
}

// Maps a new part's AI id to a canvas id. Other ids are taken as already on the canvas.
class Names {
  readonly ids = new Map<string, string>();
  constructor(private readonly known: ReadonlySet<string>) {}

  add(name: string, prefix: 'node' | 'frame'): string {
    if (this.ids.has(name) || this.known.has(name)) throw new Error(`Duplicate id: ${name}`);
    const id = `${prefix}_${uuid()}`;
    this.ids.set(name, id);
    return id;
  }

  resolve(name: string): string {
    const id = this.ids.get(name) ?? (this.known.has(name) ? name : undefined);
    if (!id) throw new Error(`Unknown id: ${name}`);
    return id;
  }

  // Maps canvas ids in validation errors back to ids the AI knows.
  readable(message: string): string {
    return [...this.ids].reduce((m, [name, id]) => m.replaceAll(id, name), message);
  }
}

function checkVariant(catalogId: string, variant: unknown): void {
  if (variant === undefined) return;
  const values = getCatalogItem(catalogId)?.variants?.map((v) => v.value) ?? [];
  if (!values.includes(variant as string)) {
    throw new Error(`${catalogId} has no variant ${String(variant)} (${values.join(', ')})`);
  }
}

function makeNode(spec: Args, id: string, x: number): GraphNode {
  const part = required(spec, 'part', 'A nodes item');
  const item = getCatalogItem(part);
  if (!item) throw new Error(`Unknown part: ${part}. Use a part value from the parts list.`);
  // row and span only set the position. placeOnLifeline reads them.
  const data = { ...extra(spec) };
  delete data.row;
  delete data.span;
  checkVariant(item.id, data.variant);
  const base: NodeData = {
    catalogId: item.id,
    domain: item.domain,
    label: text(spec, 'label') ?? item.label,
    description: text(spec, 'description'),
    tags: [...(item.defaultTags ?? [])],
    framework: item.domain === 'backend' ? 'generic' : undefined,
    provider: defaultProviderFor(item.domain),
    variant: item.defaultVariant,
  };
  // Lifelines stand LANE_GAP apart in the order given; arrange places the rest.
  const node = buildNode(item, id, { x, y: 0 }, base, [], []);
  Object.assign(node.data, data, { catalogId: base.catalogId, domain: base.domain });
  return node;
}

// A cycle in parent membership would keep arrange from placing those parts.
function checkParents(parentOf: ReadonlyMap<string, string>): void {
  for (const start of parentOf.keys()) {
    const seen = new Set<string>();
    for (let id: string | undefined = start; id; id = parentOf.get(id)) {
      if (seen.has(id)) throw new Error('These parents point at each other.');
      seen.add(id);
    }
  }
}

// Adds new parts and edges to the draft and records membership in parentOf.
function addParts(draft: Draft, args: Args, names: Names, parentOf: Map<string, string>): void {
  const frameSpecs = onlyFields(records(args, 'frames'), 'frames', FRAME_FIELDS);
  const nodeSpecs = onlyFields(records(args, 'nodes'), 'nodes', NODE_FIELDS);
  const parentName = new Map<string, string>();
  const created = new Map<string, Args>();

  for (const spec of frameSpecs) {
    const id = names.add(required(spec, 'id', 'A frames item'), 'frame');
    draft.frames.push({
      id,
      position: { ...ORIGIN },
      width: 1,
      height: 1,
      label: text(spec, 'label') ?? '',
      color: (text(spec, 'color') ?? 'neutral') as FrameColor,
    });
    const parent = text(spec, 'parent');
    if (parent) parentName.set(id, parent);
  }

  // Lanes, layers, and stages keep the order of their positions, so new ones go after the old ones.
  const drawn = boundsOf(draft.nodes.map(getNodeRect));
  const lifelines = draft.nodes.filter(isLifeline);
  let nextX = Math.max(0, ...lifelines.map((n) => n.position.x + LANE_GAP));
  for (const spec of nodeSpecs) {
    const id = names.add(required(spec, 'id', 'A nodes item'), 'node');
    const node = makeNode(spec, id, nextX);
    nextX += LANE_GAP;
    if (!isLifeline(node)) {
      node.position = {
        x: node.position.x + drawn.x + drawn.width,
        y: drawn.y + drawn.height,
      };
    }
    draft.nodes.push(node);
    created.set(id, spec);
    const parent = text(spec, 'parent');
    if (parent) parentName.set(id, parent);
  }

  addEdges(draft, onlyFields(records(args, 'edges'), 'edges', EDGE_FIELDS), names);

  const nodeById = new Map(draft.nodes.map((n) => [n.id, n]));
  // A new Lifeline's top follows the top of the diagram it connects to.
  for (const id of created.keys()) {
    const node = nodeById.get(id)!;
    if (!isLifeline(node)) continue;
    const scope = messageScope(draft.nodes, draft.edges, id, id);
    const anchor = lifelines.find((l) => scope.lifelines.has(l.id));
    if (anchor) node.position = { ...node.position, y: anchor.position.y };
  }

  const frameIds = new Set(draft.frames.map((f) => f.id));
  for (const [id, name] of parentName) {
    const parent = names.resolve(name);
    const node = nodeById.get(id);
    const holder = nodeById.get(parent);
    if (node?.type === 'seq-activation' || node?.type === 'seq-fragment') {
      if (!holder || !isLifeline(holder)) {
        throw new Error(`The parent of ${node.data.label} must be a Lifeline.`);
      }
      const spec = created.get(id)!;
      placeOnLifeline(node, holder, { ...extra(spec), ...spec });
      continue;
    }
    if (!frameIds.has(parent) && !(holder && isContainerNode(holder))) {
      throw new Error(`parent must be a frame or a node that can hold parts: ${name}`);
    }
    parentOf.set(id, parent);
  }
  for (const id of created.keys()) {
    const node = nodeById.get(id)!;
    if ((node.type === 'seq-activation' || node.type === 'seq-fragment') && !parentName.has(id)) {
      throw new Error(`${node.data.label} needs a parent (Lifeline).`);
    }
  }
  checkParents(parentOf);
}

function placeOnLifeline(
  node: Extract<GraphNode, { type: 'seq-activation' | 'seq-fragment' }>,
  lifeline: LifelineNode,
  spec: Args
): void {
  const y = lifeline.position.y + rowOffset(wholeNumber(spec, 'row', 0, 0)) - ROW_HEIGHT / 2;
  if (node.type === 'seq-activation') {
    node.position = { x: lifeline.position.x + (LIFELINE_WIDTH - ACTIVATION_WIDTH) / 2, y };
    return;
  }
  node.position = { x: lifeline.position.x - FRAGMENT_MARGIN, y };
  const span = wholeNumber(spec, 'span', 2, 1);
  node.data.width = (span - 1) * LANE_GAP + LIFELINE_WIDTH + FRAGMENT_MARGIN * 2;
}

// Kinds with labelFields never show data.label, so the label goes to the first of those fields.
function edgeData(kind: EdgeKind, spec: Args): Args {
  const { label: inData, ...data } = extra(spec);
  const label = text(spec, 'label') ?? inData;
  const field = EDGE_META[kind].labelFields?.[0];
  if (label === undefined) return data;
  if (!field || typeof label !== 'string') return { ...data, label };
  // The brackets of a guard are added when it is drawn.
  const value = field === 'guard' ? label.replace(/^\[(.*)\]$/, '$1') : label;
  if (data[field] !== undefined && data[field] !== value) {
    throw new Error(`label and data.${field} of a ${kind} edge are the same text. Write only one.`);
  }
  return { ...data, [field]: value };
}

function addEdges(draft: Draft, specs: Args[], names: Names): void {
  const nodeById = new Map(draft.nodes.map((n) => [n.id, n]));
  const added: GraphEdge[] = [];
  for (const spec of specs) {
    const source = names.resolve(required(spec, 'from', 'An edges item'));
    const target = names.resolve(required(spec, 'to', 'An edges item'));
    const from = nodeById.get(source);
    const to = nodeById.get(target);
    if (!from || !to) throw new Error('Edges can only connect nodes.');
    if (isLayer(from) || isLayer(to)) {
      throw new Error(
        'A layer cannot be connected: the order already says which layer rests on which. Connect the parts inside.'
      );
    }
    const self = source === target && isLifeline(from);
    const kind =
      text(spec, 'kind') ?? (self ? 'seq-self' : DEFAULT_EDGE_KIND_BY_DOMAIN[from.data.domain]);
    if (!(kind in EDGE_META)) {
      throw new Error(`Unknown edge kind: ${kind}. Use a kind from edgeKinds in the parts list.`);
    }
    added.push({
      id: `edge_${uuid()}`,
      source,
      target,
      type: 'semantic',
      data: { ...edgeData(kind as EdgeKind, spec), kind: kind as EdgeKind },
    });
  }
  draft.edges.push(...added);
  // Which row of which diagram is known only after all edges added now are connected.
  for (const edge of added) {
    if (!isMessageKind(edge.data.kind) || edge.data.order !== undefined) continue;
    edge.data.order = nextOrder(
      messageScope(draft.nodes, draft.edges, edge.source, edge.target).messages
    );
  }
}

// Lengthens the diagram's Lifelines so messages and Activations do not run past them.
function growLifelines(draft: Draft): void {
  for (const node of draft.nodes) {
    if (!isLifeline(node)) continue;
    const { lifelines, messages } = messageScope(draft.nodes, draft.edges, node.id, node.id);
    const bottom = Math.max(
      0,
      ...draft.nodes
        .filter((n) => n.type === 'seq-activation')
        .filter((n) =>
          draft.nodes.some(
            (l) =>
              lifelines.has(l.id) &&
              Math.abs(l.position.x + LIFELINE_WIDTH / 2 - n.position.x) < LIFELINE_WIDTH / 2
          )
        )
        .map((n) => n.position.y + sequenceNodeSize(n).height - node.position.y)
    );
    const rows = Math.ceil((bottom - rowOffset(0)) / ROW_HEIGHT);
    node.data.rows = Math.max(node.data.rows, nextOrder(messages), rows);
  }
}

// Goes through the same checks as loading.
function validate(draft: Draft, current: PlaygroundSnapshot, names: Names): PlaygroundSnapshot {
  try {
    return parseSnapshot(
      JSON.parse(
        JSON.stringify({
          version: SNAPSHOT_VERSION,
          ...draft,
          stateSchema: current.stateSchema,
          toolLibrary: current.toolLibrary,
        })
      )
    );
  } catch (err) {
    throw new Error(names.readable(err instanceof Error ? err.message : String(err)));
  }
}

// Paths of what was written but is gone after parsing. A list that lost an item is named as a whole,
// because the items after it have moved.
function lost(written: unknown, kept: unknown, path: string): Array<[string, unknown]> {
  if (written === undefined || written === null || written === '') return [];
  if (kept === undefined || kept === null) return [[path, written]];
  if (typeof written !== 'object' || typeof kept !== 'object') return [];
  if (Array.isArray(written) && written.length !== (kept as unknown[]).length) {
    return [[path, written]];
  }
  return Object.entries(written).flatMap(([key, value]) =>
    lost(value, (kept as Args)[key], `${path}.${key}`)
  );
}

// Parsing drops data fields it does not know and values it cannot read, so the diagram would lack
// them without a word.
function rejectDropped(draft: Draft, parsed: PlaygroundSnapshot, names: Names): void {
  const check = (where: string, written: Args, kept: Args) => {
    const dropped = Object.entries(written)
      .filter(
        ([key, value]) =>
          (value !== false || key in kept) && !(key === 'reasonSide' && value === 'bottom')
      )
      .flatMap(([key, value]) => lost(value, kept[key], key));
    if (dropped.length === 0) return;
    const fields = dropped.map(([key, value]) => `${key} = ${JSON.stringify(value)}`).join(', ');
    throw new Error(
      `${names.readable(where)}: data cannot hold ${fields}. Use the fields and values in the parts list.`
    );
  };
  draft.nodes.forEach((n, i) => check(n.id, n.data, parsed.nodes[i]!.data));
  draft.edges.forEach((e, i) =>
    check(`${e.source} -> ${e.target}`, { ...e.data }, { ...parsed.edges[i]!.data })
  );
}

async function layout(
  snap: PlaygroundSnapshot,
  parentOf: ReadonlyMap<string, string>,
  origin: { x: number; y: number },
  direction: Direction,
  minSizes: ReadonlyMap<string, { width: number; height: number }>
): Promise<void> {
  const graph = { nodes: snap.nodes, edges: snap.edges, frames: snap.frames ?? [] };
  growLifelines(graph);
  arrange(graph, parentOf, origin);
  applyLayoutResult(
    graph,
    await autoLayout(graph.nodes, graph.edges, graph.frames, { direction, minSizes })
  );
}

const rectsOf = (snap: PlaygroundSnapshot) => [
  ...snap.nodes.map(getNodeRect),
  ...(snap.frames ?? []).map(getFrameRect),
];

// Lays out only the new drawing. mergeDrawing combines it with the canvas.
export async function buildDrawing(args: Args, direction: Direction): Promise<DiagramChange> {
  const names = new Names(new Set());
  const draft: Draft = { nodes: [], edges: [], frames: [] };
  const parentOf = new Map<string, string>();
  addParts(draft, args, names, parentOf);
  if (draft.nodes.length === 0) throw new Error('nodes is empty.');
  const snapshot = validate(draft, { version: SNAPSHOT_VERSION, nodes: [], edges: [] }, names);
  rejectDropped(draft, snapshot, names);
  await layout(snapshot, parentOf, ORIGIN, direction, new Map());
  return { snapshot, ids: Object.fromEntries(names.ids), touched: [...names.ids.values()] };
}

// Puts the drawing on the canvas. Unless replace, moves it to an empty spot.
export function mergeDrawing(
  current: PlaygroundSnapshot,
  drawing: PlaygroundSnapshot,
  replace: boolean
): PlaygroundSnapshot {
  const kept = { stateSchema: current.stateSchema, toolLibrary: current.toolLibrary };
  if (replace) return { ...drawing, ...kept };
  const box = boundsOf(rectsOf(drawing));
  const to = findFreeRegion(box, rectsOf(current), { startNear: ORIGIN });
  const move = (p: { x: number; y: number }) => ({ x: p.x + to.x - box.x, y: p.y + to.y - box.y });
  return {
    version: SNAPSHOT_VERSION,
    ...kept,
    nodes: [
      ...current.nodes,
      ...drawing.nodes.map((n) => ({ ...n, position: move(n.position) }) as GraphNode),
    ],
    // A route moves along when both end nodes move together.
    edges: [...current.edges, ...drawing.edges],
    frames: [
      ...(current.frames ?? []),
      ...(drawing.frames ?? []).map((f) => ({ ...f, position: move(f.position) })),
    ],
  };
}

// Edits, deletes, then adds on the canvas.
// Lays out again only if a node was added or relayout is true, keeping the user's positions.
export async function editDiagram(
  current: PlaygroundSnapshot,
  args: Args,
  direction: Direction
): Promise<DiagramChange> {
  const copy = JSON.parse(JSON.stringify(current)) as PlaygroundSnapshot;
  const draft: Draft = { nodes: copy.nodes, edges: copy.edges, frames: copy.frames ?? [] };
  const parentOf = readParents(draft.nodes, draft.frames);
  const touched: string[] = [];

  for (const spec of records(args, 'update')) {
    const id = required(spec, 'id', 'An update item');
    const label = text(spec, 'label');
    const patch = { ...extra(spec), ...(label !== undefined ? { label } : {}) };
    const node = draft.nodes.find((n) => n.id === id);
    const edge = draft.edges.find((e) => e.id === id);
    const frame = draft.frames.find((f) => f.id === id);
    if (node) {
      const { catalogId, domain } = node.data;
      const description = text(spec, 'description');
      const data = extra(spec);
      checkVariant(catalogId, data.variant);
      Object.assign(node.data, patch, { catalogId, domain });
      if (description !== undefined) node.data.description = description;
      touched.push(id);
    } else if (edge) {
      const kind = (text(spec, 'kind') ?? edge.data.kind) as EdgeKind;
      if (!(kind in EDGE_META)) throw new Error(`Unknown edge kind: ${kind}`);
      const wasMessage = isMessageKind(edge.data.kind);
      Object.assign(edge.data, edgeData(kind, spec), { kind });
      if (wasMessage && !isMessageKind(kind)) delete edge.data.order;
      touched.push(edge.source, edge.target);
    } else if (frame) {
      if (label !== undefined) frame.label = label;
      const color = text(spec, 'color');
      if (color !== undefined) frame.color = color as FrameColor;
      touched.push(id);
    } else {
      throw new Error(`Unknown id: ${id}. Call get_diagram to check again.`);
    }
  }

  const remove = args.remove ?? [];
  if (!Array.isArray(remove) || !remove.every((id) => typeof id === 'string')) {
    throw new Error('remove must be an array of ids.');
  }
  const gone = new Set<string>(remove);
  const existing = new Set([...draft.nodes, ...draft.edges, ...draft.frames].map((x) => x.id));
  for (const id of gone) if (!existing.has(id)) throw new Error(`Unknown id: ${id}`);
  // Deleting a holder moves its parts up to the outer parent.
  for (const [id, parent] of [...parentOf]) {
    let up: string | undefined = parent;
    while (up && gone.has(up)) up = parentOf.get(up);
    if (up) parentOf.set(id, up);
    else parentOf.delete(id);
  }
  draft.nodes = draft.nodes.filter((n) => !gone.has(n.id));
  draft.frames = draft.frames.filter((f) => !gone.has(f.id));
  draft.edges = draft.edges.filter(
    (e) => !gone.has(e.id) && !gone.has(e.source) && !gone.has(e.target)
  );

  const names = new Names(new Set([...draft.nodes, ...draft.frames].map((x) => x.id)));
  addParts(draft, args, names, parentOf);
  touched.push(...names.ids.values());

  const snapshot = validate(draft, current, names);
  if (names.ids.size > 0 || args.relayout === true) {
    const rects = rectsOf(current);
    const origin = rects.length > 0 ? boundsOf(rects) : ORIGIN;
    const sizes = new Map([
      ...current.nodes.filter(isContainerNode).map((n) => [n.id, getNodeRect(n)] as const),
      ...(current.frames ?? []).map((f) => [f.id, getFrameRect(f)] as const),
    ]);
    await layout(snapshot, parentOf, origin, direction, sizes);
    // A new layout moves everything, so show all of it.
    touched.push(...[...snapshot.nodes, ...(snapshot.frames ?? [])].map((x) => x.id));
  }
  return {
    snapshot,
    ids: Object.fromEntries(names.ids),
    touched: touched.filter((id) => !gone.has(id)),
  };
}
