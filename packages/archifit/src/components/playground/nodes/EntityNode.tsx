'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import {
  COLUMN_ROW,
  ENTITY_HEADER,
  ENTITY_PAD_Y,
  ENTITY_WIDTH,
  entityHeight,
  splitColumns,
} from '@/utils/playground/erd';
import type { EntityNodeData, ErdColumn } from '@/types/playground';

import { NodeReason } from './NodeReason';

const rule = 'border-rule dark:border-field-class';

// IE notation: table name in the head, PK above the divider, other columns below.
export function EntityNode({ data, selected }: NodeProps<Node<EntityNodeData, 'erd-entity'>>) {
  const [keys, rest] = splitColumns(data.columns);
  return (
    <div
      style={{ width: ENTITY_WIDTH, height: entityHeight(data.columns) }}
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
        className={cn('flex shrink-0 items-center justify-center border-b bg-muted px-3', rule)}
      >
        <span data-node-label className="truncate text-sm font-semibold text-foreground">
          {data.label}
        </span>
      </div>
      <Columns columns={keys} className={cn('border-b', rule)} />
      <Columns columns={rest} className="flex-1" />

      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

function Columns({ columns, className }: { columns: ErdColumn[]; className?: string }) {
  return (
    <div className={cn('px-2', className)} style={{ paddingBlock: ENTITY_PAD_Y }}>
      {columns.map((c, i) => (
        <div
          key={i}
          style={{ height: COLUMN_ROW, lineHeight: `${COLUMN_ROW}px` }}
          className="flex gap-2 font-mono text-[11px] text-foreground"
        >
          <span className="w-10 shrink-0 font-semibold text-muted-foreground">
            {[c.pk && 'PK', c.fk && 'FK'].filter(Boolean).join(',')}
          </span>
          <span className={cn('min-w-0 flex-1 truncate', c.pk && 'underline underline-offset-2')}>
            {c.name}
          </span>
          <span className="shrink-0 text-muted-foreground">{c.type}</span>
        </div>
      ))}
    </div>
  );
}
