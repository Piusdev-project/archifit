// Legend below a read-only diagram. Shows every kind of line and part in it.

import { nameIn, translator, type Locale } from '@/i18n/localized';
import type { GraphEdge, GraphNode } from '@/types/playground';
import { EDGE_META, usedEdgeKinds } from '@/utils/playground/edges';
import {
  describeNodeKind,
  sameTarget,
  usedNodeKinds,
  type HighlightTarget,
} from '@/utils/playground/highlight';

import { EdgeLineSample } from '../edges/EdgeLineSample';
import { partIcon } from '../nodes/partLook';
import { LEGEND, LINE_COLOR_NOTE } from './viewText';

interface Props {
  nodes: ReadonlyArray<GraphNode>;
  edges: ReadonlyArray<GraphEdge>;
  // Lines take the color of the part they reach.
  toned: boolean;
  locale: Locale;
  pinned?: HighlightTarget | null;
}

const ITEM =
  'inline-flex items-center gap-2 rounded-sm px-1.5 py-1 whitespace-nowrap hover:bg-muted aria-pressed:bg-muted aria-pressed:text-foreground';

export function ViewerLegend({ nodes, edges, toned, locale, pinned = null }: Props) {
  const t = translator(locale);
  return (
    <ul
      data-legend
      aria-label={t(LEGEND)}
      className="flex max-h-28 shrink-0 flex-wrap items-center gap-x-3 gap-y-0.5 overflow-y-auto border-t border-rule bg-card px-4 py-2 text-[13px] text-muted-foreground"
    >
      {usedEdgeKinds(edges).map((kind) => (
        <li key={kind}>
          <button
            type="button"
            data-legend-edge={kind}
            aria-pressed={sameTarget(pinned, { type: 'edge-kind', id: kind })}
            className={ITEM}
          >
            <EdgeLineSample kind={kind} width={44} toned={toned} />
            {nameIn(EDGE_META[kind], locale)}
          </button>
        </li>
      ))}
      {toned && (
        <li data-legend-tone className="px-1.5 py-1 whitespace-nowrap">
          {t(LINE_COLOR_NOTE)}
        </li>
      )}
      {usedNodeKinds(nodes).map((id) => {
        const kind = describeNodeKind(id);
        const Icon = partIcon(kind);
        return (
          <li key={id}>
            <button
              type="button"
              data-legend-node={id}
              aria-pressed={sameTarget(pinned, { type: 'node-kind', id })}
              className={ITEM}
            >
              <Icon size={15} aria-hidden className="shrink-0" />
              {nameIn(kind, locale)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
