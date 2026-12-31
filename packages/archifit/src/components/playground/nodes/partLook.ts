// Icon and color of a part. Shared by the node and the explanation card.

import { AlertTriangle, Box, type LucideIcon } from 'lucide-react';

import type { Domain, FrameColor, NodeData } from '@/types/playground';
import { defaultProviderFor, getCatalogItem } from '@/utils/playground/catalog';

import { CATALOG_ICONS } from './catalogIcons';

// The outline of a selected part.
export const SELECTED_RING = 'outline outline-2 outline-offset-4 outline-ring';

// Per-domain style sets. Plate and ink lines are shared; the top band and icon show the field.
export interface DomainStyleSpec {
  container: string;
  band: string;
  icon: string;
  // Where decisions happen: filled with ink in light, the field color in dark.
  fill: string;
}

// Literal class names, since Tailwind cannot extract dynamic strings.
const TONE_STYLE: Record<FrameColor, DomainStyleSpec> = {
  neutral: {
    container: 'border-rule dark:border-frame-neutral',
    band: 'bg-frame-neutral',
    icon: 'text-frame-neutral',
    fill: 'bg-mark dark:bg-frame-neutral',
  },
  blue: {
    container: 'border-rule dark:border-frame-blue',
    band: 'bg-frame-blue',
    icon: 'text-frame-blue',
    fill: 'bg-mark dark:bg-frame-blue',
  },
  green: {
    container: 'border-rule dark:border-frame-green',
    band: 'bg-frame-green',
    icon: 'text-frame-green',
    fill: 'bg-mark dark:bg-frame-green',
  },
  amber: {
    container: 'border-rule dark:border-frame-amber',
    band: 'bg-frame-amber',
    icon: 'text-frame-amber',
    fill: 'bg-mark dark:bg-frame-amber',
  },
  purple: {
    container: 'border-rule dark:border-frame-purple',
    band: 'bg-frame-purple',
    icon: 'text-frame-purple',
    fill: 'bg-mark dark:bg-frame-purple',
  },
  red: {
    container: 'border-rule dark:border-frame-red',
    band: 'bg-frame-red',
    icon: 'text-frame-red',
    fill: 'bg-mark dark:bg-frame-red',
  },
};

function getDomainStyle(domain: Domain): DomainStyleSpec {
  if (defaultProviderFor(domain)) {
    return {
      container: 'border-rule dark:border-field-cloud',
      band: 'bg-field-cloud',
      icon: 'text-field-cloud',
      fill: 'bg-mark dark:bg-field-cloud',
    };
  }
  switch (domain) {
    case 'langgraph':
      return {
        container: 'border-rule dark:border-field-llm',
        band: 'bg-field-llm',
        icon: 'text-field-llm',
        fill: 'bg-mark dark:bg-field-llm',
      };
    case 'backend':
      return {
        container: 'border-rule dark:border-field-service',
        band: 'bg-field-service',
        icon: 'text-field-service',
        fill: 'bg-mark dark:bg-field-service',
      };
    case 'uml':
    case 'design-pattern':
    default:
      return {
        container: 'border-rule dark:border-field-class',
        band: 'bg-field-class',
        icon: 'text-field-class',
        fill: 'bg-mark dark:bg-field-class',
      };
  }
}

export function partStyle(domain: Domain, tone?: FrameColor): DomainStyleSpec {
  return tone ? TONE_STYLE[tone] : getDomainStyle(domain);
}

/** A warning icon when the part is gone from the catalog */
export function partIcon({
  catalogId,
  variant,
}: Pick<NodeData, 'catalogId' | 'variant'>): LucideIcon {
  const item = getCatalogItem(catalogId);
  if (!item) return AlertTriangle;
  const icon = item.variants?.find((v) => v.value === variant)?.icon ?? item.icon;
  return CATALOG_ICONS[icon] ?? Box;
}
