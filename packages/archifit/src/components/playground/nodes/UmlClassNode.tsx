'use client';

import { useMemo, type ReactNode } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import {
  AlertTriangle,
  Box,
  CircleDashed,
  Hexagon,
  List,
  Square,
  StickyNote,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { getCatalogItem } from '@/utils/playground/catalog';
import {
  CLASS_BOX_HEADER_HEIGHT,
  COMPARTMENT_PADDING_Y,
  MEMBER_ROW_HEIGHT,
  classBoxHeight,
} from '@/utils/playground/layout';
import { formatAttribute, formatOperation } from '@/utils/playground/uml';
import type { UmlClassNodeData } from '@/types/playground';

import { NodeReason } from './NodeReason';

type UmlClassNodeType = Node<UmlClassNodeData, 'uml-class'>;

// UML 도메인이 쓰는 아이콘 셋 — 좁게 유지.
const UML_ICON_REGISTRY: Record<string, LucideIcon> = {
  Square,
  CircleDashed,
  Hexagon,
  List,
  StickyNote,
};

export function UmlClassNode({ data, selected }: NodeProps<UmlClassNodeType>) {
  // 카탈로그 조회는 catalogId 가 바뀌지 않는 한 한 번만.
  const catalogItem = useMemo(() => getCatalogItem(data.catalogId), [data.catalogId]);

  // 아이콘 — 카탈로그 누락 시 경고 아이콘으로 fallback.
  const Icon = catalogItem ? (UML_ICON_REGISTRY[catalogItem.icon] ?? Box) : AlertTriangle;

  const isMissing = !catalogItem;
  const filled = data.emphasis === true && !isMissing;
  const { attributes, operations } = data.members;
  const rule = 'border-rule dark:border-field-class';

  return (
    <div
      style={{ height: classBoxHeight(data.members) }}
      className={cn(
        'relative flex w-[200px] flex-col rounded-[3px] border bg-card',
        isMissing ? 'border-destructive/50' : 'border-rule dark:border-field-class',
        // Figma 스타일 dashed marquee.
        selected && 'outline outline-2 outline-dashed outline-offset-4 outline-ring'
      )}
    >
      {/* 사방 4 핸들 — 모두 type='source'. connectionMode='loose' 가 양방향을 보장한다. */}
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />

      <div
        style={{ height: CLASS_BOX_HEADER_HEIGHT }}
        className={cn(
          'flex shrink-0 flex-col items-center justify-center rounded-t-[2px] border-b px-3',
          rule,
          filled ? 'bg-foreground dark:bg-field-class' : 'bg-muted'
        )}
      >
        {data.description && (
          <span
            className={cn(
              'text-[11px] leading-tight line-clamp-1',
              filled ? 'text-background/80' : 'text-muted-foreground'
            )}
          >
            {data.description}
          </span>
        )}
        <span className="flex max-w-full items-center gap-2">
          <Icon
            size={14}
            className={cn(
              'shrink-0',
              isMissing ? 'text-destructive' : filled ? 'text-background' : 'text-field-class'
            )}
          />
          <span
            className={cn(
              'text-sm font-semibold line-clamp-1',
              data.catalogId === 'uml:abstract-class' && 'italic',
              filled ? 'text-background' : 'text-foreground'
            )}
          >
            {data.label}
          </span>
        </span>
      </div>

      <Compartment className={cn('border-b', rule)}>
        {attributes.map((a, i) => (
          <MemberRow key={i} text={formatAttribute(a)} isStatic={a.isStatic} />
        ))}
      </Compartment>
      <Compartment className="flex-1">
        {operations.map((o, i) => (
          <MemberRow
            key={i}
            text={formatOperation(o)}
            isStatic={o.isStatic}
            isAbstract={o.isAbstract}
          />
        ))}
      </Compartment>

      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}

function Compartment({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('px-2', className)} style={{ paddingBlock: COMPARTMENT_PADDING_Y }}>
      {children}
    </div>
  );
}

function MemberRow({
  text,
  isStatic,
  isAbstract,
}: {
  text: string;
  isStatic: boolean;
  isAbstract?: boolean;
}) {
  return (
    <div
      style={{ height: MEMBER_ROW_HEIGHT, lineHeight: `${MEMBER_ROW_HEIGHT}px` }}
      className={cn(
        'truncate font-mono text-[11px] text-foreground',
        isStatic && 'underline underline-offset-2',
        isAbstract && 'italic'
      )}
    >
      {text}
    </div>
  );
}
