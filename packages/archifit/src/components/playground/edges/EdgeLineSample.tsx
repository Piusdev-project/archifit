import { cn } from '@/lib/utils';
import type { EdgeKind } from '@/types/playground';
import { EDGE_META } from '@/utils/playground/edges';

const HEAD_WIDTH = 20;

/** 관계 종류별 선 견본. 색, 점선, 화살촉을 캔버스와 같은 정의(EDGE_META)에서 가져온다. */
export function EdgeLineSample({
  kind,
  width = 112,
  className,
}: {
  kind: EdgeKind;
  width?: number;
  className?: string;
}) {
  const { stroke, dash, marker } = EDGE_META[kind];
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

// 선 견본과 이름의 목록. 가이드 그림의 범례와 캔버스의 범례 부품이 함께 쓴다.
// interactive 면 항목을 가리키거나 초점을 줄 때 그 종류가 강조된다(Highlight 가 data-legend-edge 를 읽는다).
export function EdgeLegendList({
  kinds,
  interactive = false,
  className,
}: {
  kinds: readonly EdgeKind[];
  interactive?: boolean;
  className?: string;
}) {
  return (
    <ul className={className}>
      {kinds.map((kind) => {
        const item = (
          <>
            <EdgeLineSample kind={kind} width={44} />
            {EDGE_META[kind].label}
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
