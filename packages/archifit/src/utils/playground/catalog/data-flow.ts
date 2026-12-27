import type { CatalogItem } from '@/types/playground';

// Data flow diagram parts: where data starts, what changes it, where it rests, and who receives it.
export const dataFlowCatalog: CatalogItem[] = [
  {
    id: 'data-flow:source',
    domain: 'data-flow',
    label: 'Source',
    description: {
      en: 'A person or system outside that sends data in',
      ko: '밖에서 데이터를 보내는 사람이나 시스템',
    },
    icon: 'LogOut',
    shape: 'data-source',
    defaultTags: ['external-entity', 'source'],
  },
  {
    id: 'data-flow:process',
    domain: 'data-flow',
    label: 'Process',
    description: {
      en: 'Changes data: cleans, joins, masks, or aggregates it',
      ko: '데이터를 바꾸는 일. 정제, 결합, 가림, 집계',
    },
    icon: 'Cog',
    shape: 'data-process',
    defaultTags: ['transform'],
  },
  {
    id: 'data-flow:store',
    domain: 'data-flow',
    label: 'Data store',
    description: {
      en: 'Where data rests: a table, file, bucket, or queue',
      ko: '데이터가 머무는 곳. 테이블, 파일, 버킷, 큐',
    },
    icon: 'Database',
    shape: 'data-store',
    defaultTags: ['store'],
  },
  {
    id: 'data-flow:consumer',
    domain: 'data-flow',
    label: 'Consumer',
    description: {
      en: 'A person or system outside that receives the result',
      ko: '밖에서 결과를 받는 사람이나 시스템',
    },
    icon: 'Inbox',
    shape: 'data-consumer',
    defaultTags: ['external-entity', 'consumer'],
  },
  {
    id: 'data-flow:trust-boundary',
    domain: 'data-flow',
    label: 'Trust boundary',
    description: {
      en: 'The parts inside share one level of trust. Check the data on every line that crosses it',
      ko: '안에 놓인 부품은 같은 수준으로 믿는다. 경계를 넘는 선마다 데이터를 검사한다',
    },
    icon: 'ShieldCheck',
    shape: 'trust-boundary',
    defaultTags: ['boundary', 'security'],
    contains: true,
  },
];
