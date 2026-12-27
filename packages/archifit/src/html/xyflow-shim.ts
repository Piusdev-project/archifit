import type { ReactNode } from 'react';

// Replaces '@xyflow/react' at build time. 'xyflow-original' is the real package.
export * from 'xyflow-original';

// Server rendering has no portal target, so edge labels and holder backgrounds vanish. Collect and
// render them separately.
const labels: ReactNode[] = [];

export function EdgeLabelRenderer({ children }: { children: ReactNode }) {
  labels.push(children);
  return null;
}

export const ViewportPortal = EdgeLabelRenderer;

export const takeLabels = () => labels.splice(0);
