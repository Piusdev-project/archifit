'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import {
  ACTIVITY_PADDING_Y,
  ACTIVITY_ROW,
  COMPOSITE_HEADER,
  HISTORY_MARK,
  PSEUDO_SIZE,
  STATE_HEADER,
  STATE_WIDTH,
  activityLines,
  regionDividers,
  stateHeight,
} from '@/utils/playground/stateMachine';
import type {
  CompositeStateNodeData,
  PseudoStateNodeData,
  StateNodeData,
} from '@/types/playground';

import { HolderFill } from './HolderFill';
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

export function StateNode({ data, selected }: NodeProps<Node<StateNodeData, 'sm-state'>>) {
  const rows = activityLines(data.activities);
  const filled = data.emphasis === true;
  return (
    <div
      style={{ width: STATE_WIDTH, height: stateHeight(data.activities) }}
      className={cn(
        'relative flex flex-col rounded-2xl border',
        rule,
        filled ? 'bg-mark text-background dark:bg-field-class' : 'bg-card text-foreground',
        selected && selectedRing
      )}
    >
      <SideHandles />
      <div
        style={{ height: STATE_HEADER }}
        className="flex shrink-0 flex-col items-center justify-center px-3"
      >
        <span data-node-label className="max-w-full truncate text-sm leading-tight font-semibold">
          {data.label}
        </span>
        {data.description && (
          <span
            className={cn(
              'max-w-full truncate text-xs leading-tight',
              filled ? 'text-background' : 'text-muted-foreground'
            )}
          >
            {data.description}
          </span>
        )}
      </div>
      {rows.length > 0 && (
        <div className={cn('border-t px-3', rule)} style={{ paddingBlock: ACTIVITY_PADDING_Y }}>
          {rows.map((line, i) => (
            <div
              key={i}
              style={{ height: ACTIVITY_ROW, lineHeight: `${ACTIVITY_ROW}px` }}
              className="truncate font-mono text-[11px]"
            >
              {line}
            </div>
          ))}
        </div>
      )}
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

// Parts read by shape: filled (initial), double circle (final), diamond (choice), H (history).
// In UML, Final is a State, not a pseudostate, but it is drawn the same way, so it is handled here.
export function PseudoStateNode({
  data,
  selected,
}: NodeProps<Node<PseudoStateNodeData, 'sm-pseudo'>>) {
  const size = PSEUDO_SIZE[data.pseudo];
  const mark = HISTORY_MARK[data.pseudo];
  return (
    <div
      role="img"
      aria-label={`${data.pseudo} ${data.label}`}
      style={{ width: size, height: size }}
      className={cn('relative', selected && selectedRing)}
    >
      <SideHandles />
      {data.pseudo === 'initial' && <span className="block size-full rounded-full bg-mark" />}
      {data.pseudo === 'final' && (
        <span className="flex size-full items-center justify-center rounded-full border-2 border-mark">
          <span className="block size-[60%] rounded-full bg-mark" />
        </span>
      )}
      {data.pseudo === 'choice' && (
        <svg viewBox="0 0 36 36" className="block size-full overflow-visible">
          <path d="M18 1L35 18L18 35L1 18Z" strokeWidth={1.5} className="fill-card stroke-mark" />
        </svg>
      )}
      {mark && (
        <span className="flex size-full items-center justify-center rounded-full border-[1.5px] border-mark bg-card font-mono text-xs font-bold text-foreground">
          {mark}
        </span>
      )}
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

// Only the name box is hit; inner states and transitions pass through (useFlowGraph pointerEvents).
export function CompositeStateNode({
  data,
  selected,
  ...node
}: NodeProps<Node<CompositeStateNodeData, 'sm-composite'>>) {
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className={cn('relative rounded-2xl border', rule, selected && selectedRing)}
    >
      <HolderFill
        node={node}
        width={data.width}
        height={data.height}
        className="rounded-2xl bg-muted/30"
      />
      <SideHandles />
      <div
        style={{ height: COMPOSITE_HEADER }}
        className={cn(
          'pointer-events-auto flex items-baseline gap-2 rounded-t-2xl border-b px-4 leading-[31px]',
          rule,
          data.emphasis ? 'bg-mark text-background dark:bg-field-class' : 'bg-card'
        )}
      >
        <span data-node-label className="truncate text-sm leading-[inherit] font-semibold">
          {data.label}
        </span>
        {data.description && (
          <span
            className={cn(
              'min-w-0 shrink-[999] truncate text-xs leading-[inherit]',
              data.emphasis ? 'text-background' : 'text-muted-foreground'
            )}
          >
            {data.description}
          </span>
        )}
      </div>
      {regionDividers(data.height, data.regions).map((y) => (
        <span
          key={y}
          aria-hidden
          className={cn('absolute inset-x-0 border-t border-dashed', rule)}
          style={{ top: y }}
        />
      ))}
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
