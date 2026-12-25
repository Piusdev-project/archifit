// Values embedded in the HTML for the page script to read

import type { HighlightTarget } from '@/utils/playground/highlight';
import type { Rect } from '@/utils/playground/geometry';

export const DATA_ID = 'archifit-data';

// Nodes and edges to keep
export type Lit = [nodeIds: string[], edgeIds: string[]];

export interface PageData {
  bounds: Rect;
  // Position to center on for each node
  centers: Record<string, [x: number, y: number]>;
  lit: Record<HighlightTarget['type'], Record<string, Lit>>;
}
