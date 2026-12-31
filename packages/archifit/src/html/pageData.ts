// Values embedded in the HTML for the page script to read

import type { HighlightTarget } from '@/utils/playground/highlight';
import type { Rect } from '@/utils/playground/geometry';
import type { PickParts } from '@/utils/playground/selection';
import type { Diagram } from '@/utils/playground/shareLink';
import type { Locale } from '@/i18n/localized';

export const DATA_ID = 'archifit-data';

// Nodes and edges to keep
export type Lit = [nodeIds: string[], edgeIds: string[]];

export interface PageData {
  bounds: Rect;
  diagram: Diagram;
  // Computing them on the page would take more bytes than they do.
  parts: PickParts;
  locale: Locale;
  lit: Record<HighlightTarget['type'], Record<string, Lit>>;
}
