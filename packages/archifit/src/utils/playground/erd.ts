// ERD entity sizes and Crow's foot notation. Node components, geometry, and reference design layout
// use the same values.

import type { Cardinality, ErdColumn, ErdIndex, GraphNode, OnDelete } from '@/types/playground';

export const ENTITY_WIDTH = 240;
// Leaves room for the constraint marks without cutting off the column names.
export const CONSTRAINED_WIDTH = 300;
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

export const ON_DELETE_LABEL: Record<OnDelete, string> = {
  cascade: 'CASCADE',
  restrict: 'RESTRICT',
  'set-null': 'SET NULL',
  'set-default': 'SET DEFAULT',
  'no-action': 'NO ACTION',
};

export const ON_DELETE = Object.keys(ON_DELETE_LABEL) as OnDelete[];

type EntityNode = Extract<GraphNode, { type: 'erd-entity' }>;

export function isErdNode(node: GraphNode): node is EntityNode {
  return node.type === 'erd-entity';
}

export function isCardinality(value: unknown): value is Cardinality {
  return CARDINALITIES.includes(value as Cardinality);
}

export function isOnDelete(value: unknown): value is OnDelete {
  return ON_DELETE.includes(value as OnDelete);
}

// Splits into PK and other columns. As in IE notation, PKs sit above the divider.
export function splitColumns(columns: ReadonlyArray<ErdColumn>): [ErdColumn[], ErdColumn[]] {
  return [columns.filter((c) => c.pk), columns.filter((c) => !c.pk)];
}

export function hasConstraints({ columns, indexes }: EntityNode['data']): boolean {
  return !!indexes?.length || columns.some((c) => c.unique || c.notNull);
}

export function entityHeight(
  columns: ReadonlyArray<ErdColumn>,
  indexes: ReadonlyArray<ErdIndex> = []
): number {
  const compartment = (rows: number) => Math.max(rows, 1) * COLUMN_ROW + ENTITY_PAD_Y * 2;
  const [keys, rest] = splitColumns(columns);
  return (
    ENTITY_HEADER +
    compartment(keys.length) +
    compartment(rest.length) +
    (indexes.length > 0 ? compartment(indexes.length) : 0)
  );
}

export function entityNodeSize({ data }: Pick<EntityNode, 'data'>): {
  width: number;
  height: number;
} {
  return {
    width: hasConstraints(data) ? CONSTRAINED_WIDTH : ENTITY_WIDTH,
    height: entityHeight(data.columns, data.indexes),
  };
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
            ...(typeof c.unique === 'boolean' ? { unique: c.unique } : {}),
            ...(typeof c.notNull === 'boolean' ? { notNull: c.notNull } : {}),
          },
        ]
      : []
  );
}

export function parseIndexes(raw: unknown): ErdIndex[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((index) => {
    if (!isRecord(index) || !Array.isArray(index.columns)) return [];
    const columns = index.columns.filter((c) => typeof c === 'string');
    if (columns.length === 0) return [];
    return [{ columns, ...(typeof index.unique === 'boolean' ? { unique: index.unique } : {}) }];
  });
}
