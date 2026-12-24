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

import { NodeReason } from './NodeReason';

const selectedRing = 'outline outline-2 outline-dashed outline-offset-4 outline-ring';
const rule = 'border-rule dark:border-field-class';

// 색 대신 테두리로 읽는다. 설계 대상은 굵은 실선, 바깥 시스템은 점선에 바랜 바탕이다.
const ELEMENT_BOX: Record<C4ElementKind, string> = {
  'c4-person': 'rounded-t-[40px] rounded-b-md border bg-card',
  'c4-software-system': 'rounded-md border-2 bg-card',
  'c4-external-system': 'rounded-md border border-dashed bg-muted',
  'c4-container': 'rounded-md border bg-card',
  // 테두리 대신 뒤에 깐 원통 SVG 가 모양을 그린다. 글은 윗면 타원 아래부터 놓는다.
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

// 이름, [유형: 기술], 설명 세 줄. C4 표기의 상자 안 순서를 따른다.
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
        <span className="max-w-full truncate text-sm font-semibold text-foreground">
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

// 이름 칸만 잡히고 안쪽은 통과시킨다(useFlowGraph 의 pointerEvents). 안에 놓인 element 가 이 경계에 속한다.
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
      <div className="pointer-events-auto flex items-baseline gap-2 px-3 pt-2">
        <span className="truncate text-sm font-semibold text-foreground">{data.label}</span>
        <span className="shrink-0 text-[11px] text-muted-foreground">
          {c4TypeLine(data.boundary)}
        </span>
      </div>
      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
