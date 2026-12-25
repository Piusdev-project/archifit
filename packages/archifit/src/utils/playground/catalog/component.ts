import type { CatalogItem } from '@/types/playground';

// UML Component diagram parts: Component (replaceable unit) and interfaces it provides and uses.
// A Port sits on the Component boundary, so it is turned on per side in Component properties.
export const componentCatalog: CatalogItem[] = [
  {
    id: 'component:component',
    domain: 'component',
    label: 'Component',
    description: {
      en: 'A replaceable unit exposed only through interfaces. Add ports per side in properties',
      ko: 'interface 로만 드러나는 교체 가능한 단위. port 는 속성에서 면마다 추가',
    },
    icon: 'Component',
    shape: 'component',
    defaultTags: ['component'],
  },
  {
    id: 'component:provided-interface',
    domain: 'component',
    label: 'Provided interface',
    description: {
      en: 'An interface the Component provides. Ball shape (lollipop)',
      ko: 'Component 가 내놓는 interface. 공 모양(lollipop)',
    },
    icon: 'Lollipop',
    shape: 'provided-interface',
    defaultTags: ['interface'],
  },
  {
    id: 'component:required-interface',
    domain: 'component',
    label: 'Required interface',
    description: {
      en: 'An interface the Component requires. Half-circle shape (socket)',
      ko: 'Component 가 쓰려고 기대는 interface. 반원 모양(socket)',
    },
    icon: 'Plug',
    shape: 'required-interface',
    defaultTags: ['interface'],
  },
];
