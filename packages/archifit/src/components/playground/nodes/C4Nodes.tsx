'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import {
  C4_DB_RY,
  C4_ELEMENT_HEIGHT,
  C4_HEAD_SIZE,
  c4CylinderPaths,
  c4ElementSize,
  c4TypeLine,
} from '@/utils/playground/c4';
import type { C4BoundaryNodeData, C4ElementKind, C4ElementNodeData } from '@/types/playground';

import { NAME_HALO } from './HolderFill';
import { NodeReason } from './NodeReason';

const selectedRing = 'outline outline-2 outline-dashed outline-offset-4 outline-ring';
const rule = 'border-rule dark:border-field-class';

// Read by border, not color. The system in scope is bold solid; external ones are dashed and faded.
const ELEMENT_BOX: Record<C4ElementKind, string> = {
  'c4-person': 'rounded-t-[40px] rounded-b-md border bg-card',
  'c4-software-system': 'rounded-md border-2 bg-card',
  'c4-external-system': 'rounded-md border border-dashed bg-muted',
  'c4-container': 'rounded-md border bg-card',
  // A cylinder SVG behind draws the shape instead of a border. Text starts below the top ellipse.
  'c4-database': 'pt-7',
  'c4-component': 'rounded-sm border bg-card',
};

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

// Three lines: name, [type: technology], description. Follows the order inside a C4 notation box.
export function C4ElementNode({
  data,
  selected,
}: NodeProps<Node<C4ElementNodeData, 'c4-element'>>) {
  const { width, height } = c4ElementSize(data.c4Kind);
  const external = data.c4Kind === 'c4-external-system';
  const cylinder =
    data.c4Kind === 'c4-database' && c4CylinderPaths(width, C4_ELEMENT_HEIGHT, C4_DB_RY, 0.5);
  return (
    <div style={{ width, height }} className={cn('relative', selected && selectedRing)}>
      <SideHandles />
      {data.c4Kind === 'c4-person' && (
        <div
          style={{ width: C4_HEAD_SIZE, height: C4_HEAD_SIZE }}
          className={cn(
            'absolute top-0 left-1/2 z-10 -translate-x-1/2 rounded-full border bg-card',
            rule
          )}
        />
      )}
      {cylinder && (
        <svg
          width={width}
          height={C4_ELEMENT_HEIGHT}
          aria-hidden
          className="absolute bottom-0 left-0 stroke-rule dark:stroke-field-class"
        >
          <path d={cylinder.outline} className="fill-card" />
          <path d={cylinder.rim} className="fill-none" />
        </svg>
      )}
      <div
        style={{ height: C4_ELEMENT_HEIGHT }}
        className={cn(
          'absolute bottom-0 left-0 flex w-full flex-col items-center justify-center gap-0.5 px-3 text-center',
          ELEMENT_BOX[data.c4Kind],
          rule,
          data.c4Kind === 'c4-person' && 'pt-3'
        )}
      >
        <span data-node-label className="max-w-full truncate text-sm font-semibold text-foreground">
          {data.label}
        </span>
        <span className="max-w-full truncate text-[11px] text-muted-foreground">
          {c4TypeLine(data.c4Kind, data.technology)}
        </span>
        {data.description && (
          <span
            className={cn(
              'line-clamp-3 text-xs leading-snug',
              external ? 'text-muted-foreground' : 'text-foreground'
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

// Only the name box is hit; inside passes through (useFlowGraph pointerEvents). Inner ones belong.
export function C4BoundaryNode({
  data,
  selected,
}: NodeProps<Node<C4BoundaryNodeData, 'c4-boundary'>>) {
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className={cn('relative rounded-md border-2 border-dashed', rule, selected && selectedRing)}
    >
      <SideHandles />
      <div className={cn('pointer-events-auto flex items-baseline gap-2 px-3 pt-2', NAME_HALO)}>
        <span data-node-label className="truncate text-sm font-semibold text-foreground">
          {data.label}
        </span>
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {c4TypeLine(data.boundary)}
        </span>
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
