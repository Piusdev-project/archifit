'use client';

// Domain node shared by LangGraph, Backend, and Infra (AWS/GCP/Azure).
// Looks up the CatalogItem by catalogId for the icon and label, and
// picks border and accent colors by domain tone (primary/accent/creative/muted).

import { useMemo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { AlertTriangle, Box, Radio, Sparkles } from 'lucide-react';

import { cn } from '@/lib/utils';
import { getCatalogItem } from '@/utils/playground/catalog';
import { capsuleSize } from '@/utils/playground/geometry';
import type { Domain, NodeData } from '@/types/playground';

import { CATALOG_ICONS } from './catalogIcons';
import { NodeReason } from './NodeReason';

// React Flow Node type alias: a 'domain' node carries NodeData as data.
type DomainNodeType = Node<NodeData, 'domain'>;

// Per-domain style sets. Plate and ink lines are shared; the top band and icon show the field.
interface DomainStyleSpec {
  container: string;
  band: string;
  icon: string;
  // Where decisions happen: filled with ink in light, the field color in dark.
  fill: string;
}

function getDomainStyle(domain: Domain): DomainStyleSpec {
  switch (domain) {
    case 'langgraph':
      return {
        container: 'border-rule dark:border-field-llm',
        band: 'bg-field-llm',
        icon: 'text-field-llm',
        fill: 'bg-foreground dark:bg-field-llm',
      };
    case 'backend':
      return {
        container: 'border-rule dark:border-field-service',
        band: 'bg-field-service',
        icon: 'text-field-service',
        fill: 'bg-foreground dark:bg-field-service',
      };
    case 'infra-aws':
    case 'infra-gcp':
    case 'infra-azure':
      return {
        container: 'border-rule dark:border-field-cloud',
        band: 'bg-field-cloud',
        icon: 'text-field-cloud',
        fill: 'bg-foreground dark:bg-field-cloud',
      };
    case 'uml':
    case 'design-pattern':
    default:
      return {
        container: 'border-rule dark:border-field-class',
        band: 'bg-field-class',
        icon: 'text-field-class',
        fill: 'bg-foreground dark:bg-field-class',
      };
  }
}

// Common chip shape. The band carries color, so chips stay neutral.
const CHIP = 'rounded-sm border border-border px-1.5 text-xs leading-4 text-foreground';

export function DomainNode({ data, selected }: NodeProps<DomainNodeType>) {
  // Looks up the catalog only when catalogId changes.
  const catalogItem = useMemo(() => getCatalogItem(data.catalogId), [data.catalogId]);

  // domain is set on NodeData, so color selection is safe even without a catalog entry.
  const style = getDomainStyle(data.domain);

  // The icon comes from catalog metadata, falling back to a warning icon.
  const Icon = catalogItem ? (CATALOG_ICONS[catalogItem.icon] ?? Box) : AlertTriangle;

  // Fallback style (warning tone) when the catalog entry is missing.
  const isMissing = !catalogItem;
  const containerClass = isMissing ? 'border-destructive' : style.container;
  const filled = data.emphasis === true && !isMissing;
  const iconClass = isMissing ? 'text-destructive' : filled ? 'text-background' : style.icon;

  // Node form: a structural node is a capsule only without a description; all others are cards.
  const capsule = capsuleSize(data.catalogId, data.description);

  // A compiled subgraph has a dashed border.
  const isSubgraph = catalogItem?.id === 'langgraph:subgraph';

  // A structural node is a single-row capsule: render only the shared handles, no chips.
  if (capsule) {
    return (
      <div
        style={capsule}
        className={cn(
          'relative rounded-full border-[1.5px] px-4',
          filled ? style.fill : 'bg-card',
          'flex items-center gap-2',
          containerClass,
          isSubgraph && 'border-dashed',
          // Figma style: dashed outline + offset, like a selection marquee.
          selected && 'outline outline-dashed outline-offset-4 outline-ring'
        )}
      >
        {/* 4 handles, one per side: capsule nodes connect on all four sides too. */}
        <Handle id="top" type="source" position={Position.Top} />
        <Handle id="right" type="source" position={Position.Right} />
        <Handle id="bottom" type="source" position={Position.Bottom} />
        <Handle id="left" type="source" position={Position.Left} />

        <Icon size={16} className={cn('shrink-0', iconClass)} />
        <span
          data-node-label
          className={cn(
            'text-sm font-semibold line-clamp-1 flex-1',
            filled ? 'text-background' : 'text-foreground'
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

  // framework chip for the Backend domain (generic is hidden).
  const showFrameworkChip =
    data.domain === 'backend' && data.framework && data.framework !== 'generic';

  // provider chip for the Infra domain (generic is hidden).
  const isInfra =
    data.domain === 'infra-aws' || data.domain === 'infra-gcp' || data.domain === 'infra-azure';
  const showProviderChip = isInfra && data.provider && data.provider !== 'generic';

  // variant chip: shown only when the catalog defines variants and the node has one.
  const showVariantChip = Boolean(
    data.variant && catalogItem?.variants && catalogItem.variants.length > 0
  );
  // Maps variant value → label (shows the value if none).
  const variantLabel =
    catalogItem?.variants?.find((v) => v.value === data.variant)?.label ?? data.variant;

  // LLM model tier chip: small/medium/large → one letter S/M/L.
  const modelTier = data.llm?.modelTier;
  const tierLetter =
    modelTier === 'small' ? 'S' : modelTier === 'medium' ? 'M' : modelTier === 'large' ? 'L' : null;

  // Whether it uses an LLM: the node's explicit value wins, else the catalog default.
  const effectiveUsesLLM = data.usesLLM ?? catalogItem?.usesLLMByDefault ?? false;

  return (
    <div
      className={cn(
        'relative w-[200px] min-h-[80px] rounded-[3px] border px-3 pt-2.5 pb-1.5',
        'flex flex-col justify-center gap-1',
        filled ? style.fill : 'bg-card',
        containerClass,
        isSubgraph && 'border-dashed',
        // Figma style: dashed outline + offset, like a selection marquee. Set apart from
        // the node body more than a ring, so "this one is selected" reads at a glance.
        selected && 'outline outline-dashed outline-offset-4 outline-ring'
      )}
    >
      {/* 4 handles, one per side, all type='source'. connectionMode='loose' ignores type,
          so a drag can start from any handle and drop on any handle.
          With one handle per side, the closest-handle algorithm always picks the right spot. */}
      <Handle id="top" type="source" position={Position.Top} />
      <Handle id="right" type="source" position={Position.Right} />
      <Handle id="bottom" type="source" position={Position.Bottom} />
      <Handle id="left" type="source" position={Position.Left} />

      {/* LLM mark: a top-right sparkle shows at a glance that "this node calls an LLM".
          If streamable, a small Radio icon next to it shows "it streams its response". */}
      {effectiveUsesLLM && (
        <div className="absolute top-2 right-1.5 flex items-center gap-0.5">
          <Sparkles size={12} className={iconClass} />
          {data.llm?.streamable === true && <Radio size={10} className={iconClass} />}
        </div>
      )}

      <span
        aria-hidden
        className={cn('absolute inset-x-0 top-0 h-1', isMissing ? 'bg-destructive' : style.band)}
      />

      {/* Icon + label on one row. */}
      <div className="flex items-center gap-2">
        <Icon size={16} className={cn('shrink-0', iconClass)} />
        <span
          data-node-label
          className={cn(
            'text-sm font-semibold line-clamp-1 flex-1',
            filled ? 'text-background' : 'text-foreground'
          )}
        >
          {data.label}
        </span>
      </div>

      {/* With a description, line two is only that. Chip values are in the property panel. */}
      {data.description && (
        <span
          className={cn(
            'pl-6 text-[13px] line-clamp-1',
            filled ? 'text-background/85' : 'text-muted-foreground'
          )}
        >
          {data.description}
        </span>
      )}

      {/* framework / provider / variant / tier chips: shown conditionally per domain. */}
      {!data.description &&
        (showFrameworkChip || showProviderChip || showVariantChip || tierLetter) && (
          <div className="flex items-center gap-1 flex-wrap">
            {showFrameworkChip && <span className={CHIP}>{data.framework}</span>}
            {showProviderChip && <span className={cn(CHIP, 'uppercase')}>{data.provider}</span>}
            {showVariantChip && <span className={CHIP}>{variantLabel}</span>}
            {tierLetter && <span className={cn(CHIP, 'font-mono')}>{tierLetter}</span>}
          </div>
        )}

      {data.reason && (
        <NodeReason text={data.reason} drop={data.reasonDrop} side={data.reasonSide} />
      )}
    </div>
  );
}
