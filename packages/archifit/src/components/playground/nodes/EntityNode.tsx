'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import {
  COLUMN_ROW,
  ENTITY_HEADER,
  ENTITY_PAD_Y,
  entityNodeSize,
  hasConstraints,
  splitColumns,
} from '@/utils/playground/erd';
import type { EntityNodeData } from '@/types/playground';

import { NodeReason } from './NodeReason';

const rule = 'border-rule dark:border-field-class';

// IE notation: table name in the head, PK above the divider, other columns below. A database schema
// adds the indexes at the bottom.
export function EntityNode({ data, selected }: NodeProps<Node<EntityNodeData, 'erd-entity'>>) {
  const constrained = hasConstraints(data);
  const [keys, rest] = splitColumns(data.columns).map((columns) =>
    columns.map((c) => ({
      // A PK column is never null, and it is unique unless the PK has more columns.
      tags: [c.pk && 'PK', c.fk && 'FK', c.unique && !(c.pk && columns.length === 1) && 'UQ'],
      name: c.name,
      type: c.type,
      pk: c.pk,
      notNull: c.notNull && !c.pk,
    }))
  );
  const indexes = (data.indexes ?? []).map((index) => ({
    tags: [index.unique ? 'UQ' : 'IDX'],
    name: index.columns.join(', '),
  }));
  return (
    <div
      style={entityNodeSize({ data })}
      className={cn(
        'relative flex flex-col rounded-[3px] border bg-card',
        rule,
        selected && 'outline outline-2 outline-dashed outline-offset-4 outline-ring'
      )}
    >
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />

      <div
        style={{ height: ENTITY_HEADER }}
        className={cn(
          'flex shrink-0 flex-col items-center justify-center border-b bg-muted px-3',
          rule
        )}
      >
        <span
          data-node-label
          className="max-w-full truncate text-sm leading-tight font-semibold text-foreground"
        >
          {data.label}
        </span>
        {data.description && (
          <span className="max-w-full truncate text-[11px] leading-tight text-muted-foreground">
            {data.description}
          </span>
        )}
      </div>
      <Rows rows={keys!} constrained={constrained} className={cn('border-b', rule)} />
      <Rows rows={rest!} constrained={constrained} className="flex-1" />
      {indexes.length > 0 && (
        <Rows rows={indexes} constrained={constrained} className={cn('border-t', rule)} />
      )}

      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

interface Row {
  tags: Array<string | false | undefined>;
  name: string;
  type?: string;
  pk?: boolean;
  notNull?: boolean;
}

function Rows({
  rows,
  constrained,
  className,
}: {
  rows: Row[];
  constrained: boolean;
  className?: string;
}) {
  return (
    <div className={cn('px-2', className)} style={{ paddingBlock: ENTITY_PAD_Y }}>
      {rows.map((row, i) => (
        <div
          key={i}
          data-table-row
          style={{ height: COLUMN_ROW, lineHeight: `${COLUMN_ROW}px` }}
          className="flex gap-2 font-mono text-[11px] text-foreground"
        >
          <span
            className={cn(
              'shrink-0 font-semibold text-muted-foreground',
              constrained ? 'w-14' : 'w-10'
            )}
          >
            {row.tags.filter(Boolean).join(',')}
          </span>
          <span className={cn('min-w-0 flex-1 truncate', row.pk && 'underline underline-offset-2')}>
            {row.name}
          </span>
          {row.type !== undefined && (
            <span className="shrink-0 text-muted-foreground">{row.type}</span>
          )}
          {constrained && row.type !== undefined && (
            <span className="w-4 shrink-0 font-semibold text-muted-foreground">
              {row.notNull && 'NN'}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
