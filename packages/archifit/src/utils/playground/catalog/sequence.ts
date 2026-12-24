import type { CatalogItem } from '@/types/playground';

// UML Sequence diagram 부품: 참여자, 실행 구간, 조합 조각.
export const sequenceCatalog: CatalogItem[] = [
  {
    id: 'sequence:lifeline',
    domain: 'sequence',
    label: 'Lifeline',
    description: { en: 'A participant and its vertical timeline', ko: '참여자와 세로 시간축' },
    icon: 'User',
    shape: 'lifeline',
    defaultTags: ['lifeline'],
  },
  {
    id: 'sequence:activation',
    domain: 'sequence',
    label: 'Activation',
    description: { en: 'The period when a participant is active', ko: '참여자가 일하는 구간' },
    icon: 'RectangleVertical',
    shape: 'activation',
    defaultTags: ['activation'],
  },
  {
    id: 'sequence:fragment',
    domain: 'sequence',
    label: 'Combined Fragment',
    description: {
      en: 'Groups several messages under an operator',
      ko: 'operator 로 메시지 몇 줄을 묶는 구획',
    },
    icon: 'SquareDashed',
    shape: 'fragment',
    defaultTags: ['fragment'],
  },
];
