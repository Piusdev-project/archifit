// UML symbols in the corner of a part, and the socket of a required interface. Stroke and fill come
// from the svg around them.

import type { NodeSide } from '@/types/playground';

// On an 18 x 18 grid
export const COMPONENT_SYMBOL = (
  <>
    <rect x={4} y={1} width={13} height={16} />
    <rect x={1} y={4} width={6} height={3} />
    <rect x={1} y={11} width={6} height={3} />
  </>
);

// On a 16 x 20 grid
export const ARTIFACT_SYMBOL = (
  <>
    <path d="M1 1H10L15 6V19H1Z" />
    <path d="M10 1V6H15" fill="none" />
  </>
);

// Rotates the socket, based on a half circle bulging left, so the bulge faces the connected side.
export const SOCKET_ROTATION: Record<NodeSide, number> = {
  left: 0,
  top: 90,
  right: 180,
  bottom: 270,
};
