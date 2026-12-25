'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import {
  ACTION_HEIGHT,
  ACTION_WIDTH,
  CONTROL_SIZE,
  PARTITION_HEADER,
  barSize,
} from '@/utils/playground/activity';
import type {
  ActivityControlNodeData,
  ForkJoinNodeData,
  NodeData,
  PartitionNodeData,
} from '@/types/playground';

import { NodeReason } from './NodeReason';

const selectedRing = 'outline outline-2 outline-dashed outline-offset-4 outline-ring';
const rule = 'border-rule dark:border-field-class';

function SideHandles() {
  return (
    <>
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
    </>
  );
}

export function ActionNode({ data, selected }: NodeProps<Node<NodeData, 'act-action'>>) {
  return (
    <div
      style={{ width: ACTION_WIDTH, height: ACTION_HEIGHT }}
      className={cn(
        'relative flex items-center justify-center rounded-2xl border px-3',
        rule,
        data.emphasis
          ? 'bg-foreground text-background dark:bg-field-class'
          : 'bg-card text-foreground',
        selected && selectedRing
      )}
    >
      <SideHandles />
      <span data-node-label className="truncate text-sm font-semibold">
        {data.label}
      </span>
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

// Control nodes read by shape alone: filled circle, double circle, X circle, diamond.
export function ActivityControlNode({
  data,
  selected,
}: NodeProps<Node<ActivityControlNodeData, 'act-control'>>) {
  const size = CONTROL_SIZE[data.control];
  return (
    <div
      role="img"
      aria-label={`${data.control} ${data.label}`}
      style={{ width: size, height: size }}
      className={cn('relative', selected && selectedRing)}
    >
      <SideHandles />
      {data.control === 'initial-node' && (
        <span className="block size-full rounded-full bg-foreground" />
      )}
      {data.control === 'activity-final' && (
        <span className="flex size-full items-center justify-center rounded-full border-2 border-foreground">
          <span className="block size-[60%] rounded-full bg-foreground" />
        </span>
      )}
      {data.control === 'flow-final' && (
        <svg viewBox="0 0 28 28" className="block size-full overflow-visible">
          <circle cx={14} cy={14} r={13} strokeWidth={2} className="fill-card stroke-foreground" />
          <path d="M5 5L23 23M23 5L5 23" strokeWidth={2} className="stroke-foreground" />
        </svg>
      )}
      {data.control === 'decision' && (
        <svg viewBox="0 0 36 36" className="block size-full overflow-visible">
          <path
            d="M18 1L35 18L18 35L1 18Z"
            strokeWidth={1.5}
            className="fill-card stroke-foreground"
          />
        </svg>
      )}
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

export function ForkJoinNode({ data, selected }: NodeProps<Node<ForkJoinNodeData, 'act-bar'>>) {
  return (
    <div
      role="img"
      aria-label={`fork/join ${data.label}`}
      style={barSize(data.orientation)}
      className={cn('relative rounded-sm bg-foreground', selected && selectedRing)}
    >
      <SideHandles />
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

// Only the name box is hit; actions and edges inside pass through (useFlowGraph pointerEvents).
// Flows connect to the actions inside, not to the lane, so there are no handles.
export function SwimlaneNode({
  data,
  selected,
}: NodeProps<Node<PartitionNodeData, 'act-partition'>>) {
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className={cn('relative border', rule, selected && selectedRing)}
    >
      <div
        style={{ height: PARTITION_HEADER }}
        className={cn(
          'pointer-events-auto flex items-center justify-center border-b bg-card px-4',
          rule
        )}
      >
        <span data-node-label className="truncate text-sm font-semibold">
          {data.label}
        </span>
      </div>
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
