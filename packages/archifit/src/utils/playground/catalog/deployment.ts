import type { CatalogItem } from '@/types/playground';

// UML Deployment diagram parts: Node (runtime resource), its Execution environment, and Artifact.
export const deploymentCatalog: CatalogItem[] = [
  {
    id: 'deployment:node',
    domain: 'deployment',
    label: 'Node',
    description: {
      en: 'A resource where artifacts run, such as a server or device. 3D box',
      ko: '서버, 기기처럼 artifact 가 올라가 실행되는 자원. 3D 상자',
    },
    icon: 'Box',
    shape: 'deployment-node',
    defaultTags: ['node'],
    contains: true,
  },
  {
    id: 'deployment:execution-environment',
    domain: 'deployment',
    label: 'Execution environment',
    description: {
      en: 'Software inside a Node that runs artifacts (JVM, container, DBMS)',
      ko: 'Node 안에서 artifact 를 실행하는 소프트웨어 환경(JVM, container, DBMS)',
    },
    icon: 'Container',
    shape: 'execution-environment',
    defaultTags: ['node', 'execution-environment'],
    contains: true,
  },
  {
    id: 'deployment:artifact',
    domain: 'deployment',
    label: 'Artifact',
    description: {
      en: 'A physical file you deploy, such as a jar, image, or script',
      ko: 'jar, 이미지, 스크립트처럼 배포되는 물리 파일',
    },
    icon: 'FileCode',
    shape: 'artifact',
    defaultTags: ['artifact'],
  },
];
