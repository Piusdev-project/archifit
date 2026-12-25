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

// Icon set for the UML domain, kept narrow.
const UML_ICON_REGISTRY: Record<string, LucideIcon> = {
  Square,
  CircleDashed,
  Hexagon,
  List,
  StickyNote,
};

export function UmlClassNode({ data, selected }: NodeProps<UmlClassNodeType>) {
  // Looks up the catalog only when catalogId changes.
  const catalogItem = useMemo(() => getCatalogItem(data.catalogId), [data.catalogId]);

  // Icon: falls back to a warning icon when the catalog entry is missing.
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
        // Figma-style dashed marquee.
        selected && 'outline outline-2 outline-dashed outline-offset-4 outline-ring'
      )}
    >
      {/* 4 handles, one per side, all type='source'. connectionMode='loose' allows both ways. */}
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
            data-node-label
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
