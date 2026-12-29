'use client';

import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import {
  ARTIFACT_HEIGHT,
  ARTIFACT_WIDTH,
  NODE_DEPTH,
  NODE_HEADER,
} from '@/utils/playground/deployment';
import { pickedStyle, type Toned } from '@/utils/playground/flow';
import type { DeploymentNodeData, NodeData } from '@/types/playground';

import { HolderFill, NAME_HALO } from './HolderFill';
import { NodeReason } from './NodeReason';
import { ARTIFACT_SYMBOL } from './umlSymbols';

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

// The front face is the node size; the top and side faces extend NODE_DEPTH outside it.
// They are painted outside the node, so the color has to be set on them again.
function BoxFaces({ data }: { data: DeploymentNodeData & Toned }) {
  const { width, height } = data;
  const d = NODE_DEPTH;
  return (
    <svg
      aria-hidden
      width={width + d}
      height={height + d}
      style={{ ...pickedStyle({ color: data.color ?? data.tone }), top: -d }}
      className="pointer-events-none absolute left-0 overflow-visible fill-muted stroke-rule dark:stroke-field-class"
    >
      <path d={`M0 ${d}L${d} 0H${width + d}L${width} ${d}Z`} />
      <path d={`M${width} ${d}L${width + d} 0V${height}L${width} ${height + d}Z`} />
    </svg>
  );
}

// Only the name box is hit; inside passes through (useFlowGraph pointerEvents). Inner parts deploy.
export function DeploymentNode({
  data,
  selected,
  ...node
}: NodeProps<Node<DeploymentNodeData, 'dep-node'>>) {
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className={cn('relative border', rule, selected && selectedRing)}
    >
      <HolderFill node={node} width={data.width} height={data.height} className="bg-card/60">
        <BoxFaces data={data} />
      </HolderFill>
      <SideHandles />
      <div
        style={{ height: NODE_HEADER }}
        className={cn(
          'pointer-events-auto flex flex-col justify-center px-3 text-foreground',
          NAME_HALO,
          '[--halo:var(--card)]'
        )}
      >
        {data.nodeKind === 'execution-environment' && (
          <span className="text-xs text-muted-foreground">«executionEnvironment»</span>
        )}
        <div className="flex max-w-full items-baseline gap-2">
          <span data-node-label className="truncate text-sm font-semibold">
            {data.label}
          </span>
          {data.description && (
            <span className="min-w-0 shrink-[999] truncate text-xs text-muted-foreground">
              {data.description}
            </span>
          )}
        </div>
      </div>
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

function ArtifactGlyph() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 20"
      className="absolute top-2 right-2 h-5 w-4 fill-card stroke-mark"
      strokeWidth={1.5}
      strokeLinejoin="round"
    >
      {ARTIFACT_SYMBOL}
    </svg>
  );
}

export function ArtifactNode({ data, selected }: NodeProps<Node<NodeData, 'dep-artifact'>>) {
  return (
    <div
      style={{ width: ARTIFACT_WIDTH, height: ARTIFACT_HEIGHT }}
      className={cn(
        'relative flex flex-col items-center justify-center border bg-card px-7 text-foreground',
        rule,
        selected && selectedRing
      )}
    >
      <SideHandles />
      <ArtifactGlyph />
      <span className="text-xs text-muted-foreground">«artifact»</span>
      <span data-node-label className="max-w-full truncate text-sm font-semibold">
        {data.label}
      </span>
      {data.description && (
        <span className="max-w-full truncate text-xs text-muted-foreground">
          {data.description}
        </span>
      )}
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
