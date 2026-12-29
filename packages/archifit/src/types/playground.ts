/**
 * Core types of the Playground free-drawing canvas.
 * One canvas holds 4 domains (LangGraph · Backend · Infra · UML).
 */

import type { Localized } from '@/i18n/localized';

// Domain: basis for palette categories, node classes, and edge meaning groups
export type Domain =
  | 'langgraph'
  | 'backend'
  | 'infra-aws'
  | 'infra-gcp'
  | 'infra-azure'
  | 'infra-cloudflare'
  | 'infra-oci'
  | 'uml'
  | 'design-pattern'
  | 'sequence'
  | 'state-machine'
  | 'activity'
  | 'flowchart'
  | 'layer-stack'
  | 'tree'
  | 'data-flow'
  | 'component'
  | 'deployment'
  | 'erd'
  | 'c4';

// Framework theme of a Backend domain node. The palette node itself is generic.
export type Framework = 'spring' | 'nestjs' | 'django' | 'generic';

// Cloud provider of an Infra node. Set when picked from the palette, and can be changed.
export type Provider = 'aws' | 'gcp' | 'azure' | 'cloudflare' | 'oci' | 'generic';

// Edge meanings per domain: 25 kinds (including 8 LangGraph extensions)
export type EdgeKind =
  // LangGraph (3)
  | 'lg-data'
  | 'lg-conditional'
  | 'lg-error'
  // LangGraph extensions (8): finer detail of agent flow
  | 'lg-tool-invoke'
  | 'lg-tool-result'
  | 'lg-cycle'
  | 'lg-fan-out'
  | 'lg-fan-in'
  | 'lg-handoff'
  | 'lg-interrupt'
  | 'lg-stream'
  // Backend (8)
  | 'be-depends-on'
  | 'be-calls'
  | 'be-reads'
  | 'be-writes'
  | 'be-implements'
  | 'be-publishes-to'
  | 'be-emits'
  | 'be-projects'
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
  // realization (dashed + hollow triangle, class⟶interface), aggregation (hollow diamond, weak
  // owner)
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
  // Flowchart (1)
  | 'fc-flow'
  // Tree (1). From the parent to the child.
  | 'tree-child'
  // Data flow (1). The label names the data.
  | 'df-flow'
  // Component (2). For dependency, UML's uml-dependency is used too.
  | 'cmp-assembly'
  | 'cmp-interface'
  // Deployment (2)
  | 'dep-deploy'
  | 'dep-communication'
  // ERD (2). Identifying is a solid line, non-identifying is dashed.
  | 'erd-identifying'
  | 'erd-non-identifying'
  // C4 (1). The label is a description and [technology].
  | 'c4-relationship';

// Node shape. Only UML class is a candidate for its own shape. v1 simplifies all to 'rect'.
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
  | FlowStepKind
  | 'layer'
  | 'tree-item'
  | DataFlowElementKind
  | 'trust-boundary'
  | 'component'
  | InterfaceKind
  | DeploymentNodeKind
  | 'artifact'
  | 'entity'
  | C4ElementKind
  | C4BoundaryKind;

// Representation axis of a node: structural vs functional
export type NodeAxis = 'structural' | 'functional';

// Variant option of a catalog node, for picking a sub-variant of one catalog item in the palette
export interface CatalogVariant {
  // Variant id (stored in node data.variant)
  value: string;
  // Variant label (shown in palette · Property Panel)
  label: string;
  // Korean name in the legend, when the label is an ordinary word
  ko?: string;
  // Icon that replaces the one of the item. The legend then lists the variant on its own.
  icon?: string;
  // One-line description of the variant (tooltip)
  description?: Localized;
  // Default tags added to node data.tags when the variant is picked
  defaultTags?: string[];
}

// Static metadata of a node that can be dragged from the Palette
export interface CatalogItem {
  // Unique catalog id, e.g. 'langgraph:llm-call'
  id: string;
  domain: Domain;
  // Part name. An industry term, so English in every language (palette + default node label)
  label: string;
  // Korean name in the legend, when the label is an ordinary word
  ko?: string;
  // One-line description for palette hover / tooltip
  description?: Localized;
  // lucide-react icon name (string). Mapped at render time
  icon: string;
  // Node shape. Default 'rect'.
  shape?: NodeShape;
  // Default tags (copied to node data.tags on drop from the palette)
  defaultTags?: string[];
  // Representation axis: structural/functional (for palette grouping and filtering)
  axis?: NodeAxis;
  // Whether an LLM call is used by default on palette drop
  usesLLMByDefault?: boolean;
  // If true, the LLM toggle is locked and usesLLMByDefault is enforced
  llmLockable?: boolean;
  // Sub-variant options of the catalog item
  variants?: CatalogVariant[];
  // Variant value selected by default on palette drop, when variants exist
  defaultVariant?: string;
  // If true, it wraps parts placed inside. Auto layout treats it as a hierarchy like a frame, and
  // its size is in data.width·height.
  contains?: true;
  // Hidden from the part list and search. Kept because removing the definition turns nodes in saved
  // diagrams into warning shapes.
  retired?: true;
}

// Mutable data of a graph node
export interface NodeData {
  catalogId: string;
  domain: Domain;
  label: string;
  // Role at this spot. If set, it shows on the node's second line instead of chips and tags.
  description?: string;
  // Draws the spot where a decision happens as filled.
  emphasis?: boolean;
  // Color the user picked. Unset means the one from frameTones.
  color?: FrameColor;
  // Why this spot was chosen. First line is the title, the rest is the body, shown under the node.
  reason?: string;
  // Leader line length from the node edge to the reason text (px)
  reasonDrop?: number;
  // Side for the reason text. Default is bottom. Auto layout picks a side clear of the flow.
  reasonSide?: ReasonSide;
  tags: string[];
  // Backend domain only. Editable in Property Panel.
  framework?: Framework;
  // Infra domain only. Set when picked from the palette.
  provider?: Provider;
  // Selected variant id (matches value in CatalogItem.variants)
  variant?: string;
  // Whether this node uses an LLM call (Property Panel toggle)
  usesLLM?: boolean;
  // LLM call settings (meaningful only when usesLLM is true)
  llm?: {
    // Model size tier: small/medium/large (mapped to real model names at render time)
    modelTier?: 'small' | 'medium' | 'large';
    // Ids of tools bound to this node
    boundTools?: string[];
    // Whether the response is streamed
    streamable?: boolean;
  };
  // Index signature: React Flow 12's Node<TData> requires Record compatibility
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

// Vertical position in a sequence diagram is in message rows. rows is the row count of the part.
export type LifelineNodeData = NodeData & { rows: number };
export type ActivationNodeData = NodeData & { rows: number };

export type FragmentOperator = 'alt' | 'opt' | 'loop' | 'par' | 'break' | 'critical';

// Repeat count of loop(min,max). max '*' means no upper bound.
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
  // Present only when operator is loop. Without it, the loop has no count written.
  loop?: LoopBounds;
};

// Event handled without leaving the state. Fields are event [guard] / action, as in a transition
// label.
export interface InternalTransition {
  event: string;
  guard: string;
  action: string;
}

// Behaviors inside a State. An empty string hides that field.
export interface StateActivities {
  entry: string;
  do: string;
  exit: string;
  internal: InternalTransition[];
}

export type StateNodeData = NodeData & { activities: StateActivities };

// Parts drawn by shape only. Only Final is a State in UML, the rest are pseudostates.
// Fork and Join are drawn as the same bar (act-bar) as in Activity.
export type PseudoStateKind = 'initial' | 'final' | 'choice' | 'shallow-history' | 'deep-history';

export type PseudoStateNodeData = NodeData & { pseudo: PseudoStateKind };

// A composite state holds substates by coordinates. Nodes placed inside are substates, with no
// stored membership.
// With regions 2 or more it is an orthogonal state, split by height with dashed lines.
export type CompositeStateNodeData = NodeData & { width: number; height: number; regions: number };

// Control nodes in an Activity diagram, read by shape without a name. Names follow UML metaclasses.
// decision also stands for merge with the same diamond.
export type ActivityControlKind = 'initial-node' | 'activity-final' | 'flow-final' | 'decision';

export type ActivityControlNodeData = NodeData & { control: ActivityControlKind };

// fork and join are the same bar. It lies flat or stands depending on the flow direction.
export type BarOrientation = 'horizontal' | 'vertical';

export type ForkJoinNodeData = NodeData & { orientation: BarOrientation };

// Swimlane (ActivityPartition). Like a composite state, nodes placed inside are the lane's actions.
export type PartitionNodeData = NodeData & { width: number; height: number };

// Flowchart step, told apart by shape as in ISO 5807. Names match the catalog shape.
export type FlowStepKind = 'flow-terminator' | 'flow-process' | 'flow-decision' | 'flow-data';

export type FlowStepNodeData = NodeData & { step: FlowStepKind };

// Nodes placed inside belong to the layer. Layers rest on each other from top to bottom.
export type LayerNodeData = NodeData & { width: number; height: number };

// Data flow element, told apart by shape and the type line. Names match the catalog shape.
export type DataFlowElementKind = 'data-source' | 'data-process' | 'data-store' | 'data-consumer';

export type DataFlowElementNodeData = NodeData & { element: DataFlowElementKind };

// Nodes placed inside are the ones trusted alike.
export type TrustBoundaryNodeData = NodeData & { width: number; height: number };

export type NodeSide = 'top' | 'right' | 'bottom' | 'left';
export type ReasonSide = 'bottom' | 'right';

// A port is not a separate node but sits on one side of a Component. The handle on that side is the
// port.
export type ComponentNodeData = NodeData & { ports: NodeSide[] };

// lollipop (provided) and socket (required). Names match the catalog shape.
export type InterfaceKind = 'provided-interface' | 'required-interface';

export type InterfaceNodeData = NodeData & { interfaceKind: InterfaceKind };

// In UML an execution environment is a kind of Node, so it is the same 3D box with
// «executionEnvironment».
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
  // Unset on drawings of the design only, which do not say how the table is built.
  unique?: boolean;
  notNull?: boolean;
}

// Columns are free text because an index can be on an expression, such as lower(email).
export interface ErdIndex {
  columns: string[];
  unique?: boolean;
}

// What happens to the child row when its parent row is deleted
export type OnDelete = 'cascade' | 'restrict' | 'set-null' | 'set-default' | 'no-action';

export type EntityNodeData = NodeData & { columns: ErdColumn[]; indexes?: ErdIndex[] };

// C4 element. Told apart by shape, border, and the [type] line, not color. Names match the catalog
// shape.
export type C4ElementKind =
  | 'c4-person'
  | 'c4-software-system'
  | 'c4-external-system'
  | 'c4-container'
  | 'c4-database'
  | 'c4-component';

export type C4ElementNodeData = NodeData & { c4Kind: C4ElementKind; technology: string };

// Elements placed inside make up that system or container.
export type C4BoundaryKind = 'c4-system-boundary' | 'c4-container-boundary';

export type C4BoundaryNodeData = NodeData & {
  boundary: C4BoundaryKind;
  width: number;
  height: number;
};

// Crow's foot end. The symbol next to the entity is the maximum, the outer one is the minimum.
export type Cardinality = 'one' | 'many' | 'zero-or-one' | 'one-or-many' | 'zero-or-many';

interface GraphNodeBase {
  // `node_${uuid}` pattern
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
  | (GraphNodeBase & { type: 'fc-step'; data: FlowStepNodeData })
  | (GraphNodeBase & { type: 'ls-layer'; data: LayerNodeData })
  | (GraphNodeBase & { type: 'tree-item'; data: NodeData })
  | (GraphNodeBase & { type: 'df-element'; data: DataFlowElementNodeData })
  | (GraphNodeBase & { type: 'df-boundary'; data: TrustBoundaryNodeData })
  | (GraphNodeBase & { type: 'cmp-component'; data: ComponentNodeData })
  | (GraphNodeBase & { type: 'cmp-interface'; data: InterfaceNodeData })
  | (GraphNodeBase & { type: 'dep-node'; data: DeploymentNodeData })
  | (GraphNodeBase & { type: 'dep-artifact'; data: NodeData })
  | (GraphNodeBase & { type: 'erd-entity'; data: EntityNodeData })
  | (GraphNodeBase & { type: 'c4-element'; data: C4ElementNodeData })
  | (GraphNodeBase & { type: 'c4-boundary'; data: C4BoundaryNodeData })
  // Legend of line kinds used on the canvas. No edges attach; rows are built from store edges on
  // the fly.
  | (GraphNodeBase & { type: 'legend'; data: NodeData });

// Frame (section) color: key of the --frame-* tokens in theme.css. Hardcoding is banned,
// so pick from the defined palette instead of an arbitrary hex.
export const FRAME_COLORS = ['neutral', 'blue', 'green', 'amber', 'purple', 'red'] as const;
export type FrameColor = (typeof FRAME_COLORS)[number];

export const isFrameColor = (value: unknown): value is FrameColor =>
  FRAME_COLORS.includes(value as FrameColor);

// Figma/FigJam-style frame: a rectangle that holds nodes. Kept in its own array, apart from
// GraphNode, and merged in at render time as a type:'frame' RF node drawn behind nodes.
export interface FrameNode {
  // `frame_${uuid}` pattern
  id: string;
  // Top-left coordinate (RF standard: position is top-left)
  position: { x: number; y: number };
  width: number;
  height: number;
  // Frame name (title bar, inline edit)
  label: string;
  // Distance of the name from the left edge. Auto layout sets it when a line passes at the edge.
  titleX?: number;
  color: FrameColor;
}

export type Multiplicity = string & { readonly __brand: 'Multiplicity' };

// Navigability of one association end. An open arrowhead means reachable from the other side, x
// means not.
export type Navigability = 'unspecified' | 'navigable' | 'non-navigable';

export interface AssociationEnd {
  multiplicity?: Multiplicity;
  role?: string;
}

// Edge path (ends and bends, absolute) and the node positions at that time. If both nodes move by the
// same amount the path moves too. If they move apart, a path from auto layout is not used, and one the
// user bent keeps its bends.
export interface EdgeRoute {
  points: { x: number; y: number }[];
  // Label spot reserved by layout. With side, the label box sits on that side of the line and the
  // point is the middle of the box edge facing the line; without side, it is the box center. The
  // box keeps its distance from the line when the text changes. Unset: the middle of the path.
  label?: { x: number; y: number; side?: NodeSide };
  source: { x: number; y: number };
  target: { x: number; y: number };
  // The user moved a segment.
  bent?: boolean;
}

// Mutable data of a graph edge
export interface EdgeData {
  kind: EdgeKind;
  // Color the user picked. Unset means the one from frameTones.
  color?: FrameColor;
  sourceEnd?: AssociationEnd;
  targetEnd?: AssociationEnd;
  // Crow's foot at both ends of an ERD relationship. sourceCardinality is the symbol at the source
  // entity.
  sourceCardinality?: Cardinality;
  targetCardinality?: Cardinality;
  onDelete?: OnDelete;
  // Unset means nothing at the source and an open arrowhead at the target, as in lines saved before
  // the field existed.
  sourceNavigability?: Navigability;
  targetNavigability?: Navigability;
  route?: EdgeRoute;
  // Row number of a sequence message. Smaller happens first; vertical position comes only from
  // this.
  order?: number;
  // Three fields of the transition label `event [guard] / action`. Activity control flow uses only
  // guard.
  event?: string;
  guard?: string;
  action?: string;
  // Two fields of the C4 relationship label `description [technology]`
  description?: string;
  technology?: string;
  // Result of inline label editing. Hidden if empty/undefined.
  label?: string;
  // Router branch condition (used by lg-conditional etc.)
  routerCondition?: string;
  // Router branch key: which state field to branch on
  routerKey?: string;
  // Max iterations of a cycle (lg-cycle), guards against infinite loops
  maxIterations?: number;
  // Cycle exit condition: the loop ends when met
  breakWhen?: string;
  // Target tool id of tool call edges (lg-tool-invoke / lg-tool-result)
  toolName?: string;
  // Whether marked as parallel, e.g. fan-out / fan-in
  parallel?: boolean;
  // How results are merged, e.g. in fan-in
  reducer?: 'concat' | 'merge' | 'last_write' | 'custom';
  // Message role in the message channel (for handoff/stream)
  messageRole?: 'human' | 'ai' | 'tool' | 'system';
  // Reason an interrupt edge stops (for the human-in-loop gate)
  interruptReason?: string;
  // Max retries of an lg-error edge (LangGraph RetryPolicy)
  maxRetries?: number;
  // lg-error retry backoff strategy
  backoff?: 'none' | 'fixed' | 'exponential';
  // Channel type of a streaming edge (lg-stream)
  streamChannel?: 'token' | 'events' | 'custom';
  [key: string]: unknown;
}

export interface GraphEdge {
  // `edge_${uuid}` pattern
  id: string;
  source: string;
  target: string;
  // Node handles the edge starts and ends at. 'top' | 'right' | 'bottom' | 'left'.
  // Must be kept so a re-render connects at the same spots.
  sourceHandle?: string | null;
  targetHandle?: string | null;
  data: EdgeData;
  selected?: boolean;
  // Branch key for React Flow edgeTypes. One 'semantic' component handles every kind.
  type?: 'semantic';
}

// A single field of the graph-wide State Schema (LangGraph TypedDict definition)
// - Maps to the graph's State TypedDict when compiling for LangGraph
// - type maps to Python typing, reducer to add_messages / default replace etc.
export type StateFieldType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'list'
  | 'dict'
  | 'annotated-messages';

export type StateFieldReducer = 'replace' | 'add_messages' | 'merge' | 'custom';

export interface StateSchemaField {
  // `state_${uuid}` pattern, made by the same id helper as nodes/edges
  id: string;
  fieldName: string;
  type: StateFieldType;
  reducer: StateFieldReducer;
  defaultValue: string;
}

// Tool source: local Python function vs remote tool on an MCP server
export type ToolSource = 'local' | 'mcp';

// A single tool in the graph-wide Tool Library
// boundTools of LLM-using functional nodes refers to this library by name
export interface ToolDefinition {
  // `tool_${uuid}` pattern, made by the same id helper as nodes/edges/state
  id: string;
  // Tool name: the key boundTools refers to
  name: string;
  // Source: local Python function vs remote MCP tool
  source: ToolSource;
  // MCP endpoint, meaningful only when source is 'mcp'
  endpoint?: string;
  // JSON schema string: input parameter schema
  schema?: string;
}

// Raise it when a saved diagram of the old shape can no longer be read.
export const SNAPSHOT_VERSION = 2;

// JSON import/export / localStorage format
export interface PlaygroundSnapshot {
  version: typeof SNAPSHOT_VERSION;
  nodes: GraphNode[];
  edges: GraphEdge[];
  // Added after v0.2, optional for backward compat (old snapshots restore as empty arrays)
  stateSchema?: StateSchemaField[];
  toolLibrary?: ToolDefinition[];
  // Frames (sections), optional for backward compat (old snapshots restore as empty arrays)
  frames?: FrameNode[];
}

// Toast tone
export type ToastTone = 'info' | 'error' | 'success';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  text: Localized;
}

export type PushToast = (tone: ToastTone, text: Localized) => void;

// Accent tone per domain (which family of semantic Tailwind tokens to use)
export type DomainTone = 'primary' | 'creative' | 'accent' | 'success' | 'muted';

export interface DomainMeta {
  id: Domain;
  label: string;
  question: string; // The question this kind of diagram answers
  tone: DomainTone;
}
