import type { ReactNode } from 'react';

// 빌드에서 '@xyflow/react' 대신 들어간다. 'xyflow-original' 이 진짜 패키지다.
export * from 'xyflow-original';

// 서버 렌더링에는 portal 을 붙일 곳이 없어 선 라벨이 사라진다. 모아 두었다가 따로 렌더한다.
const labels: ReactNode[] = [];

export function EdgeLabelRenderer({ children }: { children: ReactNode }) {
  labels.push(children);
  return null;
}

export const takeLabels = () => labels.splice(0);
