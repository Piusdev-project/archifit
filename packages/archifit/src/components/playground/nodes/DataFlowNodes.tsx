'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import type {
  DataFlowElementKind,
  DataFlowElementNodeData,
  TrustBoundaryNodeData,
} from '@/types/playground';
import { DATA_FLOW_HEIGHT, DATA_FLOW_TYPE, DATA_FLOW_WIDTH } from '@/utils/playground/dataFlow';

import { NAME_HALO } from './HolderFill';
import { NodeReason } from './NodeReason';

const selectedRing = 'outline outline-2 outline-dashed outline-offset-4 outline-ring';
const rule = 'border-rule dark:border-field-class';

// Common data flow notation: a box for what is outside, round for a process, open sides for a store.
const ELEMENT_BOX: Record<DataFlowElementKind, string> = {
  'data-source': 'border',
  'data-process': 'rounded-[24px] border',
  'data-store': 'border-y-2',
  'data-consumer': 'border',
};

export function DataFlowElementNode({
  data,
  selected,
}: NodeProps<Node<DataFlowElementNodeData, 'df-element'>>) {
  const quiet = data.emphasis ? 'text-background' : 'text-muted-foreground';
  return (
    <div
      style={{ width: DATA_FLOW_WIDTH, height: DATA_FLOW_HEIGHT }}
      className={cn('relative', selected && selectedRing)}
    >
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
      <div
        className={cn(
          'flex size-full flex-col items-center justify-center px-4 text-center',
          ELEMENT_BOX[data.element],
          rule,
          data.emphasis ? 'bg-mark text-background dark:bg-field-class' : 'bg-card text-foreground'
        )}
      >
        <span className={cn('text-[11px] leading-tight', quiet)}>
          {DATA_FLOW_TYPE[data.element]}
        </span>
        <span data-node-label className="max-w-full truncate text-sm font-semibold">
          {data.label}
        </span>
        {data.description && (
          <span className={cn('max-w-full truncate text-xs', quiet)}>{data.description}</span>
        )}
      </div>
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

// Only the name is hit; parts and lines inside pass through (useFlowGraph pointerEvents).
// Data flows between the parts inside, not to the boundary, so there are no handles.
export function TrustBoundaryNode({
  data,
  selected,
}: NodeProps<Node<TrustBoundaryNodeData, 'df-boundary'>>) {
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className={cn('relative rounded-md border-2 border-dashed', rule, selected && selectedRing)}
    >
      <div className={cn('pointer-events-auto flex items-baseline gap-2 px-3 pt-2', NAME_HALO)}>
        <span data-node-label className="truncate text-sm font-semibold text-foreground">
          {data.label}
        </span>
        <span className="shrink-0 text-[11px] text-muted-foreground">[Trust boundary]</span>
        {data.description && (
          <span className="min-w-0 shrink-[999] truncate text-xs text-muted-foreground">
            {data.description}
          </span>
        )}
      </div>
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
