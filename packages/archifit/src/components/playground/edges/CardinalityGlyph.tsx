import type { Cardinality } from '@/types/playground';
import { CARDINALITY_GLYPH } from '@/utils/playground/erd';

// Crow's foot 기호. 26x20 칸의 오른쪽 끝(x=26)이 엔티티 테두리다.
// 엔티티에 붙은 기호가 최대(막대=1, 갈퀴=N), 그 바깥이 최소(원=0, 막대=1)다.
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
