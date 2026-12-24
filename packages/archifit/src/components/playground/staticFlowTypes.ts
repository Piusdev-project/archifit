// 읽기 전용 그림이 쓰는 노드와 선. 화면 상태 저장소를 가져오지 않는다.

import { ActionNode, ActivityControlNode, ForkJoinNode, SwimlaneNode } from './nodes/ActivityNodes';
import { C4BoundaryNode, C4ElementNode } from './nodes/C4Nodes';
import { ComponentNode, InterfaceNode } from './nodes/ComponentNodes';
import { ArtifactNode, DeploymentNode } from './nodes/DeploymentNodes';
import { DomainNode } from './nodes/DomainNode';
import { EntityNode } from './nodes/EntityNode';
import { ActivationNode, FragmentNode, LifelineNode } from './nodes/SequenceNodes';
import { CompositeStateNode, PseudoStateNode, StateNode } from './nodes/StateMachineNodes';
import { StaticFrame } from './nodes/StaticFrame';
import { UmlClassNode } from './nodes/UmlClassNode';
import { SemanticEdge } from './edges';

// React Flow 의 nodeTypes / edgeTypes 는 매 렌더 동일 객체여야 한다 (warning 방지).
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
