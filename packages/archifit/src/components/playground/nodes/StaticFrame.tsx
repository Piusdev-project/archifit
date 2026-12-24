import type { Node, NodeProps } from '@xyflow/react';

import { cn } from '@/lib/utils';
import type { FrameColor } from '@/types/playground';

export interface FrameNodeData {
  label: string;
  color: FrameColor;
  // 일반 노드를 드래그해 이 프레임에 완전히 포함될 때 true — 드롭 시 포함을 예고하는 하이라이트.
  isDropTarget?: boolean;
  [key: string]: unknown;
}

// 색 토큰 → 정적 Tailwind 클래스 매핑(동적 문자열은 Tailwind 가 추출 못 하므로 리터럴로 둔다).
// 우측 속성 패널(FrameProperties)에서도 재사용한다.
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

// 캔버스의 FrameNode 는 이름과 색을 바꾸는 버튼이 있어 모양만 따로 그린다.
export function StaticFrame({ data }: NodeProps<Node<FrameNodeData, 'frame'>>) {
  const colors = FRAME_COLOR[data.color];
  return (
    <div className={cn('h-full w-full border bg-card/70', colors.border)}>
      <div className="absolute -top-7 left-0 flex max-w-full items-center gap-1.5">
        <span aria-hidden className={cn('size-3.5 shrink-0 border border-border', colors.swatch)} />
        <span className={cn('truncate text-xs font-medium', colors.title)}>{data.label}</span>
      </div>
    </div>
  );
}
