'use client';

import type { Node, NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import type { LayerNodeData } from '@/types/playground';
import { LAYER_NAME_WIDTH } from '@/utils/playground/layerStack';

import { HolderFill, NAME_HALO } from './HolderFill';
import { NodeReason } from './NodeReason';

// Only the name is hit; parts and lines inside pass through (useFlowGraph pointerEvents).
// The order says which layer rests on which, so there are no handles.
export function LayerNode({ data, selected, ...node }: NodeProps<Node<LayerNodeData, 'ls-layer'>>) {
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className={cn(
        'relative flex items-center border border-rule dark:border-field-class',
        selected && 'outline outline-2 outline-dashed outline-offset-4 outline-ring'
      )}
    >
      <HolderFill
        node={node}
        width={data.width}
        height={data.height}
        className={data.emphasis ? 'bg-muted' : 'bg-card/70'}
      />
      <div
        style={{ width: LAYER_NAME_WIDTH }}
        className={cn('pointer-events-auto flex flex-col gap-0.5 px-4', NAME_HALO)}
      >
        <span data-node-label className="line-clamp-2 text-sm font-semibold text-foreground">
          {data.label}
        </span>
        {data.description && (
          <span className="line-clamp-1 text-[13px] text-muted-foreground">{data.description}</span>
        )}
      </div>
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
