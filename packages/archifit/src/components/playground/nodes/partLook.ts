// Icon and color of a part. Shared by the node and the explanation card.

import { createElement, type ReactNode } from 'react';
import { AlertTriangle, Box } from 'lucide-react';

import { cn } from '@/lib/utils';
import type { Domain, FrameColor, NodeData } from '@/types/playground';
import { defaultProviderFor, getCatalogItem } from '@/utils/playground/catalog';

import { CATALOG_ICONS } from './catalogIcons';
import { VENDOR_ICON_IDS } from './vendorIconIds';

/** What a part's icon takes, whether it is a lucide icon or a vendor icon */
export type PartIcon = (props: {
  size?: number;
  className?: string;
  'aria-hidden'?: boolean;
}) => ReactNode;

// A vendor icon keeps its own colors. Its image comes from a CSS rule the page loads once.
const VENDOR_ICONS: Record<string, PartIcon> = Object.fromEntries(
  [...VENDOR_ICON_IDS].map((id) => [
    id,
    ({ size = 24, className }) =>
      createElement('span', {
        'data-vendor-icon': id,
        'aria-hidden': true,
        className: cn('inline-block bg-contain bg-center bg-no-repeat', className),
        style: { width: size, height: size },
      }),
  ])
);

// The lengths are in theme.css.
export const SELECTED_RING =
  'outline-(length:--selected-width) outline-offset-(--selected-offset) outline-ring';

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

/** The vendor's own icon when the part has one. A warning icon when the part is gone from the catalog. */
export function partIcon({
  catalogId,
  variant,
}: Pick<NodeData, 'catalogId' | 'variant'>): PartIcon {
  const item = getCatalogItem(catalogId);
  if (!item) return AlertTriangle;
  const icon = item.variants?.find((v) => v.value === variant)?.icon;
  if (icon) return CATALOG_ICONS[icon] ?? Box;
  return VENDOR_ICONS[item.id] ?? CATALOG_ICONS[item.icon] ?? Box;
}
