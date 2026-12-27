import type { CatalogItem } from '@/types/playground';

// ERD (Crow's foot notation) parts. Edges carry the relationships and their end cardinality.
export const erdCatalog: CatalogItem[] = [
  {
    id: 'erd:entity',
    domain: 'erd',
    label: 'Entity',
    description: {
      en: 'One table. Each column has a name, a type, and PK or FK. For a database schema, add UNIQUE, NOT NULL, and indexes',
      ko: '테이블 하나. 컬럼마다 이름, 타입, PK·FK 를 적는다. 데이터베이스 스키마에는 UNIQUE, NOT NULL, 인덱스를 더한다',
    },
    icon: 'Table',
    shape: 'entity',
    defaultTags: ['entity'],
  },
];
