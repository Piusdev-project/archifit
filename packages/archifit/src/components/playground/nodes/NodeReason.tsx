import type { ReasonSide } from '@/types/playground';
import {
  REASON_DROP,
  REASON_LEFT,
  REASON_TITLE_MID,
  REASON_WIDTH,
} from '@/utils/playground/layout';

// Leader line and reason text extending from a node. Attached to the node and moves with it.
// Absolutely positioned to stay out of the node size, and clicks pass through to the canvas.
// The size must match the room layout.reasonFootprint gives to auto layout.
export function NodeReason({
  text,
  drop = REASON_DROP,
  side = 'bottom',
}: {
  text: string;
  drop?: number;
  side?: ReasonSide;
}) {
  const [title, ...body] = text.split('\n');
  const dot = 'absolute size-2 rounded-full bg-foreground ring-2 ring-card';
  const content = (
    <>
      <p className="text-[15px] leading-snug font-bold text-foreground">{title}</p>
      {body.length > 0 && (
        <p className="mt-0.5 text-sm leading-normal text-muted-foreground">{body.join(' ')}</p>
      )}
    </>
  );

  if (side === 'right') {
    // Leader points at the middle of the title's first line, or of the node if the node is short.
    return (
      <div
        className="pointer-events-none absolute left-full flex"
        style={{
          top: `min(50%, ${REASON_TITLE_MID}px)`,
          transform: `translateY(-${REASON_TITLE_MID}px)`,
          width: drop + REASON_WIDTH,
        }}
      >
        <span
          aria-hidden
          className="h-px shrink-0 bg-input"
          style={{ width: drop, marginTop: REASON_TITLE_MID }}
        />
        <span aria-hidden className={`${dot} -left-1`} style={{ top: REASON_TITLE_MID - 4 }} />
        <div style={{ width: REASON_WIDTH }}>{content}</div>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none absolute top-full"
      style={{ left: REASON_LEFT, width: REASON_WIDTH }}
    >
      <span aria-hidden className="block w-px bg-input" style={{ height: drop }} />
      <span aria-hidden className={`${dot} -top-1 -left-[3.5px]`} />
      <div className="mt-1.5">{content}</div>
    </div>
  );
}
