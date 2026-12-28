import { DEFAULT_LOCALE, nameIn, type Locale } from '@/i18n/localized';
import { cn } from '@/lib/utils';
import type { EdgeKind } from '@/types/playground';
import { EDGE_META } from '@/utils/playground/edges';

const HEAD_WIDTH = 20;

/** Line sample per relation type. Color, dash, arrowhead come from EDGE_META, like the canvas. */
export function EdgeLineSample({
  kind,
  width = 112,
  toned = false,
  className,
}: {
  kind: EdgeKind;
  width?: number;
  // The drawing colors lines by where they go, so the sample has no color of its own.
  toned?: boolean;
  className?: string;
}) {
  const { dash, marker, ...meta } = EDGE_META[kind];
  const stroke = toned ? 'var(--xyflow-muted)' : meta.stroke;
  const hollow = { fill: 'var(--card)', stroke, strokeWidth: 1.4 };
  return (
    <svg
      width={width}
      height="20"
      viewBox={`0 0 ${width} 20`}
      aria-hidden
      className={cn('shrink-0', className)}
    >
      <path
        d={`M2 10H${marker === 'none' ? width - 2 : width - 14}`}
        stroke={stroke}
        strokeWidth={1.8}
        strokeDasharray={dash}
      />
      <g transform={`translate(${width - HEAD_WIDTH} 0)`}>
        {marker === 'arrow' && <path d="M6 5L18 10L6 15Z" fill={stroke} />}
        {marker === 'fork' && <path d="M1 6L9 10L1 14ZM9 4.5L19 10L9 15.5Z" fill={stroke} />}
        {marker === 'join' && <path d="M4 5L15 10L4 15ZM16 3H18.5V17H16Z" fill={stroke} />}
        {marker === 'open' && (
          <path d="M7 5L18 10L7 15M6 10H17" fill="none" stroke={stroke} strokeWidth={1.8} />
        )}
        {marker === 'triangle' && <path d="M5 3L18 10L5 17Z" {...hollow} />}
        {marker === 'diamond' && <path d="M2 10L10 5L18 10L10 15Z" fill={stroke} />}
        {marker === 'diamond-open' && <path d="M2 10L10 5L18 10L10 15Z" {...hollow} />}
        {marker === 'ball-socket' && (
          <>
            <path d="M10 3A7 7 0 0 0 10 17" {...hollow} fill="var(--card)" />
            <circle cx={10} cy={10} r={4} {...hollow} />
            <path d="M14 10H20" stroke={stroke} strokeWidth={1.8} />
          </>
        )}
      </g>
    </svg>
  );
}

// List of line samples and names. Shared by the guide figure legend and the canvas legend part.
// If interactive, hover or focus on an item highlights its type (Highlight reads data-legend-edge).
// The language is a prop, since a server component cannot read it from context.
export function EdgeLegendList({
  kinds,
  interactive = false,
  toned,
  locale = DEFAULT_LOCALE,
  className,
}: {
  kinds: readonly EdgeKind[];
  interactive?: boolean;
  toned?: boolean;
  locale?: Locale;
  className?: string;
}) {
  return (
    <ul className={className}>
      {kinds.map((kind) => {
        const item = (
          <>
            <EdgeLineSample kind={kind} width={44} toned={toned} />
            {nameIn(EDGE_META[kind], locale)}
          </>
        );
        const itemClass = 'inline-flex items-center gap-2 whitespace-nowrap';
        return interactive ? (
          <li key={kind} className="flex">
            <button type="button" data-legend-edge={kind} className={itemClass}>
              {item}
            </button>
          </li>
        ) : (
          <li key={kind} className={itemClass}>
            {item}
          </li>
        );
      })}
    </ul>
  );
}
