// Nodes and edges for read-only diagrams. Does not import the screen state stores.

import { ActionNode, ActivityControlNode, ForkJoinNode, SwimlaneNode } from './nodes/ActivityNodes';
import { C4BoundaryNode, C4ElementNode } from './nodes/C4Nodes';
import { ComponentNode, InterfaceNode } from './nodes/ComponentNodes';
import { DataFlowElementNode, TrustBoundaryNode } from './nodes/DataFlowNodes';
import { ArtifactNode, DeploymentNode } from './nodes/DeploymentNodes';
import { DomainNode } from './nodes/DomainNode';
import { EntityNode } from './nodes/EntityNode';
import { FlowStepNode } from './nodes/FlowchartNodes';
import { LayerNode } from './nodes/LayerNode';
import { ActivationNode, FragmentNode, LifelineNode } from './nodes/SequenceNodes';
import { CompositeStateNode, PseudoStateNode, StateNode } from './nodes/StateMachineNodes';
import { StaticFrame } from './nodes/StaticFrame';
import { TreeItemNode } from './nodes/TreeItemNode';
import { UmlClassNode } from './nodes/UmlClassNode';
import { SemanticEdge } from './edges';

// React Flow nodeTypes / edgeTypes must be the same object every render (avoids a warning).
export const STATIC_NODE_TYPES = {
  domain: DomainNode,
  'uml-class': UmlClassNode,
  'seq-lifeline': LifelineNode,
  'seq-activation': ActivationNode,
  'seq-fragment': FragmentNode,
  'sm-state': StateNode,
  'sm-pseudo': PseudoStateNode,
  'sm-composite': CompositeStateNode,
  'act-action': ActionNode,
  'act-control': ActivityControlNode,
  'act-bar': ForkJoinNode,
  'act-partition': SwimlaneNode,
  'fc-step': FlowStepNode,
  'ls-layer': LayerNode,
  'tree-item': TreeItemNode,
  'df-element': DataFlowElementNode,
  'df-boundary': TrustBoundaryNode,
  'cmp-component': ComponentNode,
  'cmp-interface': InterfaceNode,
  'dep-node': DeploymentNode,
  'dep-artifact': ArtifactNode,
  'erd-entity': EntityNode,
  'c4-element': C4ElementNode,
  'c4-boundary': C4BoundaryNode,
  frame: StaticFrame,
} as const;

export const EDGE_TYPES = {
  semantic: SemanticEdge,
} as const;
