import type { Node, NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import type { FrameColor } from '@/types/playground';
import { FRAME_TITLE_HEIGHT } from '@/utils/playground/geometry';

import { HolderFill, NAME_HALO } from './HolderFill';

export interface FrameNodeData {
  label: string;
  titleX?: number;
  color: FrameColor;
  // True while a dragged node is fully inside this frame: highlight previewing containment on drop.
  isDropTarget?: boolean;
  [key: string]: unknown;
}

// Color token → static Tailwind class (literals, since Tailwind cannot extract dynamic strings).
// The right property panel (FrameProperties) reuses it too.
export const FRAME_COLOR: Record<FrameColor, { border: string; title: string; swatch: string }> = {
  neutral: {
    border: 'border-frame-neutral',
    title: 'text-frame-neutral',
    swatch: 'bg-frame-neutral',
  },
  blue: {
    border: 'border-frame-blue',
    title: 'text-frame-blue',
    swatch: 'bg-frame-blue',
  },
  green: {
    border: 'border-frame-green',
    title: 'text-frame-green',
    swatch: 'bg-frame-green',
  },
  amber: {
    border: 'border-frame-amber',
    title: 'text-frame-amber',
    swatch: 'bg-frame-amber',
  },
  purple: {
    border: 'border-frame-purple',
    title: 'text-frame-purple',
    swatch: 'bg-frame-purple',
  },
  red: {
    border: 'border-frame-red',
    title: 'text-frame-red',
    swatch: 'bg-frame-red',
  },
};

// The canvas FrameNode has rename and color buttons, so only the shape is drawn here separately.
export function StaticFrame({ data, ...node }: NodeProps<Node<FrameNodeData, 'frame'>>) {
  const colors = FRAME_COLOR[data.color];
  const titleX = data.titleX ?? 0;
  return (
    <div className={cn('h-full w-full border', colors.border)}>
      <HolderFill node={node} width={node.width!} height={node.height!} className="bg-card/70" />
      <div
        style={{ top: -FRAME_TITLE_HEIGHT, left: titleX, maxWidth: `calc(100% - ${titleX}px)` }}
        className="pointer-events-auto absolute flex items-center gap-1.5"
      >
        <span aria-hidden className={cn('size-3.5 shrink-0 border border-border', colors.swatch)} />
        <span className={cn('truncate text-xs font-medium', NAME_HALO, colors.title)}>
          {data.label}
        </span>
      </div>
    </div>
  );
}
