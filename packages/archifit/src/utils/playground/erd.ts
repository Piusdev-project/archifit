// ERD 엔티티 크기와 Crow's foot 표기. 노드 컴포넌트, 기하 계산, 참조 설계 배치가 같은 값을 쓴다.

import type { Cardinality, ErdColumn, GraphNode } from '@/types/playground';

export const ENTITY_WIDTH = 240;
export const ENTITY_HEADER = 36;
export const COLUMN_ROW = 20;
export const ENTITY_PAD_Y = 6;

export const CARDINALITIES: ReadonlyArray<Cardinality> = [
  'one',
  'many',
  'zero-or-one',
  'one-or-many',
  'zero-or-many',
];

export const CARDINALITY_LABEL: Record<Cardinality, string> = {
  one: 'one (1)',
  many: 'many (N)',
  'zero-or-one': 'zero or one (0..1)',
  'one-or-many': 'one or many (1..N)',
  'zero-or-many': 'zero or many (0..N)',
};

// 엔티티에 붙는 기호(max)와 그 바깥 기호(min). min 이 없으면 기호 하나만 그린다.
export const CARDINALITY_GLYPH: Record<Cardinality, { min?: 'zero' | 'one'; max: 'one' | 'many' }> =
  {
    one: { max: 'one' },
    many: { max: 'many' },
    'zero-or-one': { min: 'zero', max: 'one' },
    'one-or-many': { min: 'one', max: 'many' },
    'zero-or-many': { min: 'zero', max: 'many' },
  };

type EntityNode = Extract<GraphNode, { type: 'erd-entity' }>;

export function isErdNode(node: GraphNode): node is EntityNode {
  return node.type === 'erd-entity';
}

export function isCardinality(value: unknown): value is Cardinality {
  return CARDINALITIES.includes(value as Cardinality);
}

// PK 칸과 나머지 칸으로 나눈다. IE 표기처럼 PK 를 구분선 위에 둔다.
export function splitColumns(columns: ReadonlyArray<ErdColumn>): [ErdColumn[], ErdColumn[]] {
  return [columns.filter((c) => c.pk), columns.filter((c) => !c.pk)];
}

export function entityHeight(columns: ReadonlyArray<ErdColumn>): number {
  const compartment = (rows: number) => Math.max(rows, 1) * COLUMN_ROW + ENTITY_PAD_Y * 2;
  const [keys, rest] = splitColumns(columns);
  return ENTITY_HEADER + compartment(keys.length) + compartment(rest.length);
}

export function entityNodeSize(node: EntityNode): { width: number; height: number } {
  return { width: ENTITY_WIDTH, height: entityHeight(node.data.columns) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseColumns(raw: unknown): ErdColumn[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c) =>
    isRecord(c) && typeof c.name === 'string'
      ? [
          {
            name: c.name,
            type: typeof c.type === 'string' ? c.type : '',
            pk: c.pk === true,
            fk: c.fk === true,
          },
        ]
      : []
  );
}
