import type { Cardinality } from '@/types/playground';
import { CARDINALITY_GLYPH } from '@/utils/playground/erd';

// Crow's foot glyph. The right end (x=26) of the 26x20 box is the entity border.
// The mark at the entity is the max (bar=1, foot=N), the outer one the min (circle=0, bar=1).
export function CardinalityGlyph({
  cardinality,
  stroke,
  background = 'var(--xyflow-bg)',
}: {
  cardinality: Cardinality;
  stroke: string;
  background?: string;
}) {
  const { min, max } = CARDINALITY_GLYPH[cardinality];
  const outer = max === 'many' ? 8 : 12;
  const line = { fill: 'none', stroke, strokeWidth: 1.6 };
  return (
    <>
      {max === 'many' ? (
        <path d="M 26 1 L 14 10 L 26 19" style={line} />
      ) : (
        <path d="M 20 3 V 17" style={line} />
      )}
      {min === 'one' && <path d={`M ${outer} 3 V 17`} style={line} />}
      {min === 'zero' && <circle cx={outer} cy={10} r={4} style={{ ...line, fill: background }} />}
    </>
  );
}
