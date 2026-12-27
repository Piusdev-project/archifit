import type { CatalogItem } from '@/types/playground';

export const treeCatalog: CatalogItem[] = [
  {
    id: 'tree:item',
    domain: 'tree',
    label: 'Item',
    description: {
      en: 'One item with one parent: a team, a category, a folder, or a module',
      ko: '부모가 하나인 항목. 팀, 분류, 폴더, 모듈',
    },
    icon: 'Network',
    shape: 'tree-item',
    defaultTags: ['item'],
  },
];
