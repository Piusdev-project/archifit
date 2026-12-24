// HTML 안에 심어 두고 화면 스크립트가 읽는 값

import type { HighlightTarget } from '@/utils/playground/highlight';
import type { Rect } from '@/utils/playground/geometry';

export const DATA_ID = 'archifit-data';

// 남길 노드와 선
export type Lit = [nodeIds: string[], edgeIds: string[]];

export interface PageData {
  bounds: Rect;
  // 노드마다 화면 가운데로 옮길 자리
  centers: Record<string, [x: number, y: number]>;
  lit: Record<HighlightTarget['type'], Record<string, Lit>>;
}
