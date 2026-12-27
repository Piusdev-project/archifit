'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import type { NodeData } from '@/types/playground';
import { TREE_ITEM_SIZE } from '@/utils/playground/tree';

import { NodeReason } from './NodeReason';

export function TreeItemNode({ data, selected }: NodeProps<Node<NodeData, 'tree-item'>>) {
  return (
    <div
      style={TREE_ITEM_SIZE}
      className={cn(
        'relative rounded-md border border-rule dark:border-field-class',
        data.emphasis
          ? 'bg-foreground text-background dark:bg-field-class'
          : 'bg-card text-foreground',
        selected && 'outline outline-2 outline-dashed outline-offset-4 outline-ring'
      )}
    >
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
      <div className="flex size-full flex-col items-center justify-center px-3 text-center">
        <span data-node-label className="max-w-full truncate text-sm leading-tight font-semibold">
          {data.label}
        </span>
        {data.description && (
          <span
            className={cn(
              'max-w-full truncate text-xs',
              data.emphasis ? 'text-background' : 'text-muted-foreground'
            )}
          >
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
