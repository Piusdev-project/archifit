// Which parts draw their description, and how much of it fits. Sizes match the node components.

import type { GraphNode, NodeShape } from '@/types/playground';

import { ACTION_WIDTH } from './activity';
import { C4_ELEMENT_WIDTH, c4TypeLine } from './c4';
import { VISIBLE_DOMAINS, getCatalogItem, listByDomain } from './catalog';
import { COMPONENT_WIDTH } from './component';
import { DATA_FLOW_WIDTH } from './dataFlow';
import { ARTIFACT_WIDTH } from './deployment';
import { entityNodeSize } from './erd';
import { STEP_WIDTH } from './flowchart';
import { LAYER_NAME_WIDTH } from './layerStack';
import { DEFAULT_NODE_WIDTH } from './layout';
import { LIFELINE_WIDTH } from './sequence';
import { STATE_WIDTH } from './stateMachine';
import { TREE_ITEM_SIZE } from './tree';

// Read by shape, with no room for a second line of text.
const SYMBOLS: ReadonlySet<NodeShape> = new Set<NodeShape>([
  'activation',
  'fragment',
  'initial',
  'final',
  'choice',
  'shallow-history',
  'deep-history',
  'fork-join',
  'initial-node',
  'activity-final',
  'flow-final',
  'decision',
  'flow-decision',
  'provided-interface',
  'required-interface',
]);

export const SYMBOL_PARTS: readonly string[] = VISIBLE_DOMAINS.flatMap(({ id }) =>
  listByDomain(id)
    .filter((item) => item.shape && SYMBOLS.has(item.shape))
    .map((item) => item.id)
);

export function drawsDescription(node: GraphNode): boolean {
  const shape = getCatalogItem(node.data.catalogId)?.shape;
  return !shape || !SYMBOLS.has(shape);
}

// Close to the render in the page font. textEm in edgePath is always wider than the render.
function textWidth(text: string, px: number): number {
  const em = (ch: string) => {
    if (/[\s.,:;'|!Iijl]/.test(ch)) return 0.24;
    if (/[()[\]ftr/]/.test(ch)) return 0.35;
    if (/[\u1100-\uD7FFmwMW]/.test(ch)) return 0.85;
    if (/[ACDGHNOQUVY]/.test(ch)) return 0.7;
    return 0.57;
  };
  return [...text].reduce((sum, ch) => sum + em(ch) * px, 0);
}

// Width for the description beside the name of a holder.
function besideName(width: number, label: string, type = ''): number {
  return width - 28 - textWidth(label, 14) - 8 - (type ? textWidth(type, 11) + 8 : 0);
}

// Width, font size, and lines the description may take.
function room(node: GraphNode): { width: number; px: number; lines?: number } {
  const { data } = node;
  switch (node.type) {
    case 'uml-class':
      return { width: DEFAULT_NODE_WIDTH - 26, px: 11 };
    case 'c4-element':
      return { width: C4_ELEMENT_WIDTH - 26, px: 12, lines: 3 };
    case 'df-element':
      return { width: DATA_FLOW_WIDTH - 34, px: 12 };
    case 'ls-layer':
      return { width: LAYER_NAME_WIDTH - 32, px: 13 };
    case 'tree-item':
      return { width: TREE_ITEM_SIZE.width - 26, px: 12 };
    case 'fc-step':
      return { width: STEP_WIDTH * 0.86, px: 13 };
    case 'act-action':
      return { width: ACTION_WIDTH - 26, px: 12 };
    case 'sm-state':
      return { width: STATE_WIDTH - 26, px: 12 };
    case 'seq-lifeline':
      return { width: LIFELINE_WIDTH - 26, px: 12 };
    case 'cmp-component':
      return { width: COMPONENT_WIDTH - 66, px: 12 };
    case 'dep-artifact':
      return { width: ARTIFACT_WIDTH - 58, px: 12 };
    case 'erd-entity':
      return { width: entityNodeSize(node).width - 26, px: 11 };
    case 'act-partition':
      return { width: node.data.width - 34, px: 11 };
    case 'sm-composite':
      return { width: besideName(node.data.width, data.label) - 6, px: 12 };
    case 'dep-node':
      return { width: besideName(node.data.width, data.label), px: 12 };
    case 'df-boundary':
      return { width: besideName(node.data.width, data.label, '[Trust boundary]'), px: 12 };
    case 'c4-boundary':
      return {
        width: besideName(node.data.width, data.label, c4TypeLine(node.data.boundary)),
        px: 12,
      };
    default:
      return { width: DEFAULT_NODE_WIDTH - 50, px: 13 };
  }
}

/** Whether the drawing ends the description in `…` */
export function cutsDescription(node: GraphNode): boolean {
  if (!node.data.description || !drawsDescription(node)) return false;
  const { width, px, lines = 1 } = room(node);
  return textWidth(node.data.description, px) > width * lines;
}
