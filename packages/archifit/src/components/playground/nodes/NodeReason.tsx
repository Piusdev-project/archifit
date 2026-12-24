import type { ReasonSide } from '@/types/playground';
import {
  REASON_DROP,
  REASON_LEFT,
  REASON_TITLE_MID,
  REASON_WIDTH,
} from '@/utils/playground/layout';

// 노드에서 뻗는 지시선과 이유 글. 노드에 붙어 함께 움직인다.
// 노드 크기 계산에 들어가지 않도록 절대 위치로 띄우고, 클릭은 캔버스로 통과시킨다.
// 크기는 layout.reasonFootprint 가 자동 정렬에 넘기는 자리와 같아야 한다.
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
    // 지시선이 제목 첫 줄 가운데를 가리킨다. 노드가 낮으면 노드 가운데에서 뻗는다.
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
