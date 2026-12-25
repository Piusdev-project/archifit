// Deployment diagram sizes. Node components, geometry, and reference design layout use the same
// values.

import type { DeploymentNodeKind, GraphNode } from '@/types/playground';

export const ARTIFACT_WIDTH = 180;
export const ARTIFACT_HEIGHT = 64;
export const NODE_HEADER = 44;
export const NODE_DEPTH = 14;

const NODE_KINDS: ReadonlyArray<DeploymentNodeKind> = ['deployment-node', 'execution-environment'];

type DeploymentNode = Extract<GraphNode, { type: 'dep-node' | 'dep-artifact' }>;

export function isDeploymentNode(node: GraphNode): node is DeploymentNode {
  return node.type === 'dep-node' || node.type === 'dep-artifact';
}

export function isDeploymentNodeKind(value: unknown): value is DeploymentNodeKind {
  return NODE_KINDS.includes(value as DeploymentNodeKind);
}

export function deploymentNodeSize(node: DeploymentNode): { width: number; height: number } {
  return node.type === 'dep-node'
    ? { width: node.data.width, height: node.data.height }
    : { width: ARTIFACT_WIDTH, height: ARTIFACT_HEIGHT };
}
