import type { CatalogItem } from '@/types/playground';

// C4 model parts. Draws one system zoomed in at Context, Container, and Component levels.
export const c4Catalog: CatalogItem[] = [
  {
    id: 'c4:person',
    domain: 'c4',
    label: 'Person',
    description: {
      en: 'A person or role that uses the system. A box with a head on top',
      ko: '시스템을 쓰는 사람이나 역할. 머리가 얹힌 상자',
    },
    icon: 'User',
    shape: 'c4-person',
    defaultTags: ['person'],
  },
  {
    id: 'c4:software-system',
    domain: 'c4',
    label: 'Software System',
    description: {
      en: 'The system being designed. Center of the Context level',
      ko: '지금 설계하는 시스템. Context 수준의 중심',
    },
    icon: 'Box',
    shape: 'c4-software-system',
    defaultTags: ['software-system'],
  },
  {
    id: 'c4:external-system',
    domain: 'c4',
    label: 'External System',
    description: {
      en: "A system your team integrates with but doesn't build. Dashed border",
      ko: '우리 팀이 만들지 않고 연동만 하는 시스템. 점선 테두리',
    },
    icon: 'Globe',
    shape: 'c4-external-system',
    defaultTags: ['software-system', 'external'],
  },
  {
    id: 'c4:container',
    domain: 'c4',
    label: 'Container',
    description: {
      en: 'A unit that deploys and runs on its own (web app, API). Labeled [Container: technology]',
      ko: '따로 배포되고 실행되는 단위(웹 앱, API). [Container: 기술] 을 적는다',
    },
    icon: 'Container',
    shape: 'c4-container',
    defaultTags: ['container'],
  },
  {
    id: 'c4:database',
    domain: 'c4',
    label: 'Database',
    description: {
      en: 'A Container that stores data. Drawn as a cylinder, labeled [Container: technology]',
      ko: '데이터를 저장하는 Container. 원통으로 그리고 [Container: 기술] 을 적는다',
    },
    icon: 'Database',
    shape: 'c4-database',
    defaultTags: ['container', 'database'],
  },
  {
    id: 'c4:component',
    domain: 'c4',
    label: 'Component',
    description: {
      en: 'A group of code with one responsibility inside a Container',
      ko: 'Container 안에서 한 가지 책임을 맡은 코드 묶음',
    },
    icon: 'Component',
    shape: 'c4-component',
    defaultTags: ['component'],
  },
  {
    id: 'c4:system-boundary',
    domain: 'c4',
    label: 'System boundary',
    description: {
      en: 'The Containers inside make up this Software System. Dashed boundary',
      ko: '안에 놓인 Container 가 이 Software System 을 이룬다. 점선 경계',
    },
    icon: 'SquareDashed',
    shape: 'c4-system-boundary',
    defaultTags: ['boundary'],
    contains: true,
  },
  {
    id: 'c4:container-boundary',
    domain: 'c4',
    label: 'Container boundary',
    description: {
      en: 'The Components inside make up this Container. Dashed boundary',
      ko: '안에 놓인 Component 가 이 Container 를 이룬다. 점선 경계',
    },
    icon: 'SquareDashed',
    shape: 'c4-container-boundary',
    defaultTags: ['boundary'],
    contains: true,
  },
];
