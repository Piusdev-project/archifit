import type { CatalogItem } from '@/types/playground';

// Flowchart parts. Shapes follow ISO 5807.
export const flowchartCatalog: CatalogItem[] = [
  {
    id: 'flowchart:terminator',
    domain: 'flowchart',
    label: 'Start / End',
    ko: '시작 / 끝',
    description: { en: 'Where the procedure starts or ends', ko: '절차가 시작되거나 끝나는 곳' },
    icon: 'Play',
    shape: 'flow-terminator',
    defaultTags: ['terminator'],
  },
  {
    id: 'flowchart:process',
    domain: 'flowchart',
    label: 'Process',
    ko: '처리',
    description: { en: 'One step of work', ko: '한 단계의 일' },
    icon: 'RectangleHorizontal',
    shape: 'flow-process',
    defaultTags: ['process'],
  },
  {
    id: 'flowchart:decision',
    domain: 'flowchart',
    label: 'Decision',
    ko: '판단',
    description: {
      en: 'A question written inside. Each line going out carries one answer',
      ko: '안에 질문을 적고, 나가는 선마다 답을 하나씩 적음',
    },
    icon: 'Diamond',
    shape: 'flow-decision',
    defaultTags: ['decision'],
  },
  {
    id: 'flowchart:data',
    domain: 'flowchart',
    label: 'Input / Output',
    ko: '입력 / 출력',
    description: {
      en: 'Data the procedure receives or produces',
      ko: '절차가 받거나 내보내는 데이터',
    },
    icon: 'ArrowRightLeft',
    shape: 'flow-data',
    defaultTags: ['input-output'],
  },
];
