// Builds a node from a catalog part. Used by both the canvas and AI drawing.

import type { CatalogItem, GraphEdge, GraphNode, NodeData } from '@/types/playground';

import { LAYER_HEIGHT, LAYER_WIDTH } from './layerStack';
import { DEFAULT_ROWS, lifelineAnchor, type LifelineNode } from './sequence';
import { emptyActivities } from './stateMachine';
import { emptyMembers } from './uml';

// uuid generator safe in both jsdom and node.
export function uuid(): string {
  const cryptoRef = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoRef?.randomUUID) {
    return cryptoRef.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// The catalog shape sets the node shape (type) and the data only that shape has.
export function buildNode(
  item: CatalogItem,
  id: string,
  position: { x: number; y: number },
  data: NodeData,
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>
): GraphNode {
  switch (item.shape) {
    case 'class-box':
      return { id, position, type: 'uml-class', data: { ...data, members: emptyMembers() } };
    case 'lifeline': {
      const node: LifelineNode = {
        id,
        position,
        type: 'seq-lifeline',
        data: { ...data, rows: DEFAULT_ROWS },
      };
      const anchor = lifelineAnchor(nodes, edges, node);
      if (!anchor) return node;
      return {
        ...node,
        position: { x: position.x, y: anchor.position.y },
        data: { ...node.data, rows: anchor.data.rows },
      };
    }
    case 'activation':
      return { id, position, type: 'seq-activation', data: { ...data, rows: 2 } };
    case 'fragment':
      return {
        id,
        position,
        type: 'seq-fragment',
        data: {
          ...data,
          operator: 'alt',
          operands: [
            { guard: 'condition', rows: 2 },
            { guard: 'else', rows: 2 },
          ],
          width: 400,
        },
      };
    case 'state':
      return { id, position, type: 'sm-state', data: { ...data, activities: emptyActivities() } };
    case 'initial':
    case 'final':
    case 'choice':
    case 'shallow-history':
    case 'deep-history':
      return { id, position, type: 'sm-pseudo', data: { ...data, pseudo: item.shape } };
    case 'composite-state':
      return {
        id,
        position,
        type: 'sm-composite',
        data: { ...data, width: 480, height: 240, regions: 1 },
      };
    case 'action':
      return { id, position, type: 'act-action', data };
    case 'initial-node':
    case 'activity-final':
    case 'flow-final':
    case 'decision':
      return { id, position, type: 'act-control', data: { ...data, control: item.shape } };
    case 'fork-join':
      return { id, position, type: 'act-bar', data: { ...data, orientation: 'horizontal' } };
    case 'partition':
      return { id, position, type: 'act-partition', data: { ...data, width: 300, height: 480 } };
    case 'flow-terminator':
    case 'flow-process':
    case 'flow-decision':
    case 'flow-data':
      return { id, position, type: 'fc-step', data: { ...data, step: item.shape } };
    case 'layer':
      return {
        id,
        position,
        type: 'ls-layer',
        data: { ...data, width: LAYER_WIDTH, height: LAYER_HEIGHT },
      };
    case 'tree-item':
      return { id, position, type: 'tree-item', data };
    case 'data-source':
    case 'data-process':
    case 'data-store':
    case 'data-consumer':
      return { id, position, type: 'df-element', data: { ...data, element: item.shape } };
    case 'trust-boundary':
      return { id, position, type: 'df-boundary', data: { ...data, width: 520, height: 240 } };
    case 'component':
      return { id, position, type: 'cmp-component', data: { ...data, ports: [] } };
    case 'provided-interface':
    case 'required-interface':
      return { id, position, type: 'cmp-interface', data: { ...data, interfaceKind: item.shape } };
    case 'deployment-node':
    case 'execution-environment':
      return {
        id,
        position,
        type: 'dep-node',
        data: { ...data, nodeKind: item.shape, width: 360, height: 240 },
      };
    case 'artifact':
      return { id, position, type: 'dep-artifact', data };
    case 'entity':
      return { id, position, type: 'erd-entity', data: { ...data, columns: [] } };
    case 'c4-person':
    case 'c4-software-system':
    case 'c4-external-system':
    case 'c4-container':
    case 'c4-database':
    case 'c4-component':
      return {
        id,
        position,
        type: 'c4-element',
        data: { ...data, c4Kind: item.shape, technology: '' },
      };
    case 'c4-system-boundary':
    case 'c4-container-boundary':
      return {
        id,
        position,
        type: 'c4-boundary',
        data: { ...data, boundary: item.shape, width: 520, height: 320 },
      };
    default:
      return { id, position, type: 'domain', data };
  }
}
