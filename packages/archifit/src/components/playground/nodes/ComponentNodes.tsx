'use client';

import { Handle, Position, useStore, type Node, type NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import {
  COMPONENT_HEIGHT,
  COMPONENT_WIDTH,
  INTERFACE_SIZE,
  PORT_SIZE,
} from '@/utils/playground/component';
import type { ComponentNodeData, GraphEdge, InterfaceNodeData, NodeSide } from '@/types/playground';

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

const PORT_AT: Record<NodeSide, string> = {
  top: 'left-1/2 top-0',
  right: 'left-full top-1/2',
  bottom: 'left-1/2 top-full',
  left: 'left-0 top-1/2',
};

function ComponentGlyph() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 18 18"
      className="absolute top-2 right-2 size-[18px] fill-card stroke-foreground"
      strokeWidth={1.5}
    >
      <rect x={4} y={1} width={13} height={16} />
      <rect x={1} y={4} width={6} height={3} />
      <rect x={1} y={11} width={6} height={3} />
    </svg>
  );
}

export function ComponentNode({
  data,
  selected,
}: NodeProps<Node<ComponentNodeData, 'cmp-component'>>) {
  return (
    <div
      style={{ width: COMPONENT_WIDTH, height: COMPONENT_HEIGHT }}
      className={cn(
        'relative flex flex-col items-center justify-center border bg-card px-8 text-foreground',
        rule,
        selected && selectedRing
      )}
    >
      <SideHandles />
      <ComponentGlyph />
      <span className="text-xs text-muted-foreground">«component»</span>
      <span data-node-label className="max-w-full truncate text-sm font-semibold">
        {data.label}
      </span>
      {data.ports.map((side) => (
        <span
          key={side}
          aria-label={`${side} port`}
          style={{ width: PORT_SIZE, height: PORT_SIZE }}
          className={cn(
            'absolute -translate-x-1/2 -translate-y-1/2 border bg-card',
            rule,
            PORT_AT[side]
          )}
        />
      ))}
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

// Rotates the socket, based on a half circle bulging left, so the bulge faces the connected side.
const SOCKET_ROTATION: Record<NodeSide, number> = { left: 0, top: 90, right: 180, bottom: 270 };

// Reads the handle side of this node's interface edge, so the socket opens away from the Component.
function useAttachedSide(id: string): NodeSide {
  const handle = useStore((s) => {
    const edge = (s.edges as GraphEdge[]).find(
      (e) => e.data.kind === 'cmp-interface' && (e.source === id || e.target === id)
    );
    if (!edge) return undefined;
    return edge.source === id ? edge.sourceHandle : edge.targetHandle;
  });
  return handle === 'top' || handle === 'right' || handle === 'bottom' ? handle : 'left';
}

// Provided is a ball (lollipop), required a half circle (socket). Edge is the stick; name below.
export function InterfaceNode({
  id,
  data,
  selected,
}: NodeProps<Node<InterfaceNodeData, 'cmp-interface'>>) {
  const attached = useAttachedSide(id);
  const provided = data.interfaceKind === 'provided-interface';
  return (
    <div
      role="img"
      aria-label={`${provided ? 'provided' : 'required'} interface ${data.label}`}
      style={{ width: INTERFACE_SIZE, height: INTERFACE_SIZE }}
      className={cn('relative', selected && selectedRing)}
    >
      <SideHandles />
      <svg viewBox="0 0 24 24" className="block size-full overflow-visible">
        {provided ? (
          <circle cx={12} cy={12} r={10} strokeWidth={2} className="fill-card stroke-foreground" />
        ) : (
          <path
            d="M14 1A11 11 0 0 0 14 23"
            strokeWidth={2}
            fill="none"
            transform={`rotate(${SOCKET_ROTATION[attached]} 12 12)`}
            className="stroke-foreground"
          />
        )}
      </svg>
      <span
        data-node-label
        className={cn(
          'absolute left-1/2 -translate-x-1/2 text-xs font-semibold whitespace-nowrap text-foreground',
          attached === 'bottom' ? 'bottom-full mb-1' : 'top-full mt-1'
        )}
      >
        {data.label}
      </span>
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
