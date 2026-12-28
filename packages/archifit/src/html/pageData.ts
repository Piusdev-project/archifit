// Values embedded in the HTML for the page script to read

import type { HighlightTarget } from '@/utils/playground/highlight';
import type { Rect } from '@/utils/playground/geometry';
import type { PickParts } from '@/utils/playground/selection';
import type { Locale } from '@/i18n/localized';

export const DATA_ID = 'archifit-data';

// Nodes and edges to keep
export type Lit = [nodeIds: string[], edgeIds: string[]];

export interface PageData {
  bounds: Rect;
  parts: PickParts;
  locale: Locale;
  lit: Record<HighlightTarget['type'], Record<string, Lit>>;
}
