import type { CatalogItem } from '@/types/playground';

// UML State Machine diagram parts: states, pseudostates, final state, states holding substates.
export const stateMachineCatalog: CatalogItem[] = [
  {
    id: 'state-machine:state',
    domain: 'state-machine',
    label: 'State',
    description: {
      en: 'Name with entry, do, and exit behavior plus internal transitions',
      ko: '이름과 entry · do · exit 동작, internal transition',
    },
    icon: 'Square',
    shape: 'state',
    defaultTags: ['state'],
  },
  {
    id: 'state-machine:initial',
    domain: 'state-machine',
    label: 'Initial',
    description: {
      en: 'Points to the state entered first',
      ko: '처음 들어가는 상태를 가리키는 점',
    },
    icon: 'Circle',
    shape: 'initial',
    defaultTags: ['pseudostate'],
  },
  {
    id: 'state-machine:final',
    domain: 'state-machine',
    label: 'Final',
    description: { en: 'Where the enclosing region ends', ko: '둘러싼 영역(region)이 끝나는 자리' },
    icon: 'CircleDot',
    shape: 'final',
    defaultTags: ['final-state'],
  },
  {
    id: 'state-machine:choice',
    domain: 'state-machine',
    label: 'Choice',
    description: {
      en: 'Branch that picks the next state by guard',
      ko: 'guard 로 다음 상태를 고르는 분기점',
    },
    icon: 'Diamond',
    shape: 'choice',
    defaultTags: ['pseudostate'],
  },
  {
    id: 'state-machine:shallow-history',
    domain: 'state-machine',
    label: 'Shallow History',
    description: {
      en: 'Returns to the last direct substate on re-entry',
      ko: '다시 들어올 때 마지막에 있던 바로 아래 substate 로 돌아가는 점',
    },
    icon: 'CircleDashed',
    shape: 'shallow-history',
    defaultTags: ['pseudostate'],
  },
  {
    id: 'state-machine:deep-history',
    domain: 'state-machine',
    label: 'Deep History',
    description: {
      en: 'Returns to the last substate at the deepest level on re-entry',
      ko: '다시 들어올 때 가장 안쪽까지 마지막 substate 로 돌아가는 점',
    },
    icon: 'Layers',
    shape: 'deep-history',
    defaultTags: ['pseudostate'],
  },
  {
    id: 'state-machine:fork-join',
    domain: 'state-machine',
    label: 'Fork / Join',
    description: {
      en: 'Splits into regions in parallel, or waits for every region to finish',
      ko: '서로 다른 region 으로 동시에 나누거나, 모든 region 을 기다려 모음',
    },
    icon: 'Minus',
    shape: 'fork-join',
    defaultTags: ['pseudostate', 'concurrency'],
  },
  {
    id: 'state-machine:composite',
    domain: 'state-machine',
    label: 'Composite State',
    description: {
      en: 'A state that holds substates. Divide it into regions to run them in parallel',
      ko: '안에 substate 를 품는 상태. region 을 나누면 동시에 진행',
    },
    icon: 'SquareDashed',
    shape: 'composite-state',
    defaultTags: ['composite-state'],
    contains: true,
  },
];
