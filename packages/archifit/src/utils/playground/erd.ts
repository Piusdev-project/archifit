// ERD entity sizes and Crow's foot notation. Node components, geometry, and reference design layout
// use the same values.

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

// Glyph at the entity (max) and the one outside it (min). Without min, only one glyph is drawn.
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

// Splits into PK and other columns. As in IE notation, PKs sit above the divider.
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
