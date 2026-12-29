'use client';

import {
  Handle,
  Position,
  useStore,
  type Node,
  type NodeProps,
  type ReactFlowState,
} from '@xyflow/react';

import { cn } from '@/lib/utils';
import {
  ACTIVATION_WIDTH,
  LIFELINE_HEAD,
  LIFELINE_WIDTH,
  ROW_HEIGHT,
  fragmentHeight,
  fragmentTag,
  lifelineHeight,
  lifelineSpan,
  rowOffset,
} from '@/utils/playground/sequence';
import type {
  ActivationNodeData,
  FragmentNodeData,
  GraphEdge,
  LifelineNodeData,
} from '@/types/playground';

import { NodeReason } from './NodeReason';

const selectedRing = 'outline outline-2 outline-dashed outline-offset-4 outline-ring';
const DESTROY_X = 22;

const spanOf = ({ edges }: ReactFlowState, id: string) =>
  lifelineSpan(
    (edges as GraphEdge[]).map((e) => ({ to: e.target, kind: e.data.kind, order: e.data.order })),
    id
  );

// Only the head box is hit; the dashed line area passes clicks on (useFlowGraph pointerEvents).
// A create message lowers the head box to its row; a destroy message ends at an X in its row.
export function LifelineNode({
  id,
  data,
  selected,
}: NodeProps<Node<LifelineNodeData, 'seq-lifeline'>>) {
  const created = useStore((s) => spanOf(s, id).created);
  const destroyed = useStore((s) => spanOf(s, id).destroyed);
  const headTop = created === undefined ? 0 : rowOffset(created) - LIFELINE_HEAD / 2;
  const end = destroyed === undefined ? undefined : rowOffset(destroyed);
  return (
    <div
      className="relative flow-root"
      style={{ width: LIFELINE_WIDTH, height: lifelineHeight(data.rows) }}
    >
      <div
        style={{ height: LIFELINE_HEAD, marginTop: headTop }}
        className={cn(
          'pointer-events-auto relative flex flex-col items-center justify-center rounded-[3px] border border-rule bg-card px-3 dark:border-field-class',
          data.emphasis && 'bg-mark text-background dark:bg-field-class',
          selected && selectedRing
        )}
      >
        <Handle id="top" type="source" position={Position.Top} />
        <Handle id="right" type="source" position={Position.Right} />
        <Handle id="bottom" type="source" position={Position.Bottom} />
        <Handle id="left" type="source" position={Position.Left} />
        <span data-node-label className="max-w-full truncate text-sm leading-tight font-semibold">
          {data.label}
        </span>
        {data.description && (
          <span
            className={cn(
              'max-w-full truncate text-xs leading-tight',
              data.emphasis ? 'text-background' : 'text-muted-foreground'
            )}
          >
            {data.description}
          </span>
        )}
      </div>
      <span
        aria-hidden
        className="absolute left-1/2 border-l border-dashed border-mark-quiet"
        style={
          end === undefined
            ? { top: headTop + LIFELINE_HEAD, bottom: 0 }
            : { top: headTop + LIFELINE_HEAD, height: Math.max(0, end - headTop - LIFELINE_HEAD) }
        }
      />
      {end !== undefined && (
        <svg
          role="img"
          aria-label="destruction"
          viewBox="0 0 22 22"
          width={DESTROY_X}
          height={DESTROY_X}
          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 stroke-mark"
          style={{ top: end }}
        >
          <path d="M2 2L20 20M20 2L2 20" strokeWidth={2.5} />
        </svg>
      )}
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

export function ActivationNode({
  data,
  selected,
}: NodeProps<Node<ActivationNodeData, 'seq-activation'>>) {
  return (
    <div
      aria-label={data.label}
      style={{ width: ACTIVATION_WIDTH, height: data.rows * ROW_HEIGHT }}
      className={cn(
        'border border-rule bg-muted dark:border-field-class',
        selected && selectedRing
      )}
    />
  );
}

// Only the operator tag is hit; the inside passes through to Lifelines and messages.
export function FragmentNode({
  data,
  selected,
}: NodeProps<Node<FragmentNodeData, 'seq-fragment'>>) {
  return (
    <div
      className={cn('relative border border-mark-quiet', selected && selectedRing)}
      style={{ width: data.width, height: fragmentHeight(data.operands) }}
    >
      <div className="absolute top-0 left-0 flex items-start gap-1.5">
        <span className="pointer-events-auto rounded-br-md border-r border-b border-mark-quiet bg-card px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
          {fragmentTag(data)}
        </span>
        {data.operands[0]?.guard && (
          <span className="mt-0.5 bg-card/90 px-1 font-mono text-xs text-muted-foreground">
            [{data.operands[0].guard}]
          </span>
        )}
      </div>
      {data.operands.slice(1).map((o, i) => (
        <div
          key={i}
          className="absolute inset-x-0"
          style={{ top: fragmentHeight(data.operands.slice(0, i + 1)) }}
        >
          <span aria-hidden className="block border-t border-dashed border-mark-quiet" />
          {o.guard && (
            <span className="absolute top-1 left-2 bg-card/90 px-1 font-mono text-xs text-muted-foreground">
              [{o.guard}]
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
