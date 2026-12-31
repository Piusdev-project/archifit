'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import type { FlowStepKind, FlowStepNodeData, ReasonSide } from '@/types/playground';
import { DATA_SLANT, STEP_HEIGHT, STEP_WIDTH } from '@/utils/playground/flowchart';
import { REASON_LEFT, REASON_TITLE_MID } from '@/utils/playground/layout';

import { NodeReason } from './NodeReason';
import { SELECTED_RING } from './partLook';

// The middle of each slanted side meets the node box, where the lines attach.
function outline(step: FlowStepKind): string {
  const w = STEP_WIDTH;
  const h = STEP_HEIGHT[step];
  switch (step) {
    case 'flow-terminator':
      return `M${h / 2} 0H${w - h / 2}A${h / 2} ${h / 2} 0 0 1 ${w - h / 2} ${h}H${h / 2}A${h / 2} ${h / 2} 0 0 1 ${h / 2} 0Z`;
    case 'flow-process':
      return `M0 0H${w}V${h}H0Z`;
    case 'flow-decision':
      return `M${w / 2} 0L${w} ${h / 2}L${w / 2} ${h}L0 ${h / 2}Z`;
    case 'flow-data':
      return `M${DATA_SLANT} 0H${w + DATA_SLANT}L${w - DATA_SLANT} ${h}H${-DATA_SLANT}Z`;
  }
}

// NodeReason starts at the border of the node box. This joins it to the slope of the diamond.
function reasonLead(side: ReasonSide = 'bottom'): string {
  const w = STEP_WIDTH;
  const h = STEP_HEIGHT['flow-decision'];
  return side === 'bottom'
    ? `M${REASON_LEFT} ${h / 2 + (REASON_LEFT * h) / w}V${h}`
    : `M${w / 2 + (REASON_TITLE_MID * w) / h} ${REASON_TITLE_MID}H${w}`;
}

export function FlowStepNode({ data, selected }: NodeProps<Node<FlowStepNodeData, 'fc-step'>>) {
  const height = STEP_HEIGHT[data.step];
  return (
    <div
      data-slanted={data.step === 'flow-data' || undefined}
      style={{ width: STEP_WIDTH, height }}
      className={cn(
        'relative flex items-center justify-center',
        selected && SELECTED_RING,
        // The data shape reaches DATA_SLANT past the node box. 4px more keeps the same gap as other parts.
        selected && data.step === 'flow-data' && 'outline-offset-12'
      )}
    >
      <svg
        aria-hidden
        viewBox={`0 0 ${STEP_WIDTH} ${height}`}
        className="absolute inset-0 size-full overflow-visible"
      >
        <path
          d={outline(data.step)}
          className={cn(
            'stroke-rule dark:stroke-field-class',
            data.emphasis ? 'fill-mark dark:fill-field-class' : 'fill-card'
          )}
        />
        {data.reason && data.step === 'flow-decision' && (
          <path d={reasonLead(data.reasonSide)} className="stroke-input" />
        )}
      </svg>
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />
      <div
        className={cn(
          'relative text-center',
          data.step === 'flow-decision' ? 'max-w-[56%]' : 'max-w-[86%]'
        )}
      >
        <span
          data-node-label
          className={cn(
            'text-sm leading-tight font-semibold break-words',
            data.description && data.step === 'flow-terminator' ? 'line-clamp-1' : 'line-clamp-2',
            data.emphasis ? 'text-background' : 'text-foreground'
          )}
        >
          {data.label}
        </span>
        {/* A diamond has no room for a second line. */}
        {data.description && data.step !== 'flow-decision' && (
          <span
            className={cn(
              'line-clamp-1 text-[13px] leading-tight',
              data.emphasis ? 'text-background/85' : 'text-muted-foreground'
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
