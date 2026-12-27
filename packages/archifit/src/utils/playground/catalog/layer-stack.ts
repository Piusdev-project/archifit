import type { CatalogItem } from '@/types/playground';

export const layerStackCatalog: CatalogItem[] = [
  {
    id: 'layer-stack:layer',
    domain: 'layer-stack',
    label: 'Layer',
    description: {
      en: 'One layer that rests on the layer below it. It can hold the parts that belong to it',
      ko: '아래 계층 위에 놓이는 계층 하나. 그 계층에 속한 부품을 안에 둘 수 있음',
    },
    icon: 'Layers',
    shape: 'layer',
    defaultTags: ['layer'],
    contains: true,
  },
];
