import type { CatalogItem } from '@/types/playground';

// UML Activity diagram parts: actions, control nodes (start, end, branch), concurrency bars, lanes.
export const activityCatalog: CatalogItem[] = [
  {
    id: 'activity:action',
    domain: 'activity',
    label: 'Action',
    description: {
      en: 'One step of work. Runs once every incoming flow has arrived',
      ko: '한 단계의 일. 들어온 흐름이 모두 오면 실행',
    },
    icon: 'RectangleHorizontal',
    shape: 'action',
    defaultTags: ['action'],
  },
  {
    id: 'activity:initial',
    domain: 'activity',
    label: 'Initial',
    description: { en: 'Where the flow starts', ko: '흐름이 시작되는 점' },
    icon: 'Circle',
    shape: 'initial-node',
    defaultTags: ['control-node'],
  },
  {
    id: 'activity:activity-final',
    domain: 'activity',
    label: 'Activity Final',
    description: {
      en: 'Ends the activity along with every flow still running',
      ko: '닿으면 진행 중인 모든 흐름과 함께 activity 가 끝남',
    },
    icon: 'CircleDot',
    shape: 'activity-final',
    defaultTags: ['control-node'],
  },
  {
    id: 'activity:flow-final',
    domain: 'activity',
    label: 'Flow Final',
    description: {
      en: 'Ends this flow only. The others keep going',
      ko: '이 흐름 하나만 끝내고 다른 흐름은 계속',
    },
    icon: 'CircleX',
    shape: 'flow-final',
    defaultTags: ['control-node'],
  },
  {
    id: 'activity:decision',
    domain: 'activity',
    label: 'Decision / Merge',
    description: {
      en: 'Picks one branch by guard, or merges branches without waiting',
      ko: 'guard 로 한 갈래를 고르거나, 갈래를 기다리지 않고 하나로 모음',
    },
    icon: 'Diamond',
    shape: 'decision',
    defaultTags: ['control-node'],
  },
  {
    id: 'activity:fork-join',
    domain: 'activity',
    label: 'Fork / Join',
    description: {
      en: 'Splits a flow in parallel, or waits for every parallel flow to finish',
      ko: '흐름을 동시에 나누거나, 동시 흐름이 모두 끝나길 기다림',
    },
    icon: 'Minus',
    shape: 'fork-join',
    defaultTags: ['control-node', 'concurrency'],
  },
  {
    id: 'activity:swimlane',
    domain: 'activity',
    label: 'Swimlane',
    description: {
      en: 'A partition showing who performs the actions inside it',
      ko: '안에 놓인 동작을 누가 하는지 나누는 구획(partition)',
    },
    icon: 'Columns3',
    shape: 'partition',
    defaultTags: ['partition'],
    contains: true,
  },
];
