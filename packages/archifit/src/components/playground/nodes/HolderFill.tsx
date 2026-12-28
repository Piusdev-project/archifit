import { ViewportPortal, type NodeProps } from '@xyflow/react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

// Outlines a name in the background color so that a line behind it does not show between letters.
export const NAME_HALO =
  '[--halo:var(--background)] [text-shadow:3px_0_1px_var(--halo),-3px_0_1px_var(--halo),0_3px_1px_var(--halo),0_-3px_1px_var(--halo),2px_2px_1px_var(--halo),-2px_2px_1px_var(--halo),2px_-2px_1px_var(--halo),-2px_-2px_1px_var(--halo),0_0_2px_var(--halo)]';

// Background of a part that holds others. The part itself is painted over the lines so that they do
// not cover its name, so its background has to be painted under them separately.
export function HolderFill({
  node,
  width,
  height,
  className,
  children,
}: {
  node: Pick<NodeProps, 'id' | 'positionAbsoluteX' | 'positionAbsoluteY'>;
  width: number;
  height: number;
  className: string;
  children?: ReactNode;
}) {
  return (
    <ViewportPortal>
      <div
        aria-hidden
        data-holder-id={node.id}
        className={cn('pointer-events-none absolute top-0 left-0 -z-1', className)}
        style={{
          width,
          height,
          transform: `translate(${node.positionAbsoluteX}px, ${node.positionAbsoluteY}px)`,
        }}
      >
        {children}
      </div>
    </ViewportPortal>
  );
}
