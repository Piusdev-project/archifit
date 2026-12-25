import type { CatalogItem } from '@/types/playground';

// UML Class diagram: v1 has only the 5 Class diagram parts.
export const umlCatalog: CatalogItem[] = [
  {
    id: 'uml:class',
    domain: 'uml',
    label: 'Class',
    description: { en: 'Class', ko: '클래스' },
    icon: 'Square',
    shape: 'class-box',
    defaultTags: ['class'],
  },
  {
    id: 'uml:interface',
    domain: 'uml',
    label: 'Interface',
    description: { en: 'Interface', ko: '인터페이스' },
    icon: 'CircleDashed',
    shape: 'class-box',
    defaultTags: ['interface'],
  },
  {
    id: 'uml:abstract-class',
    domain: 'uml',
    label: 'Abstract Class',
    description: { en: 'Abstract class', ko: '추상 클래스' },
    icon: 'Hexagon',
    shape: 'class-box',
    defaultTags: ['abstract'],
  },
  {
    id: 'uml:enum',
    domain: 'uml',
    label: 'Enum',
    description: { en: 'Enumeration', ko: '열거형' },
    icon: 'List',
    shape: 'class-box',
    defaultTags: ['enum'],
  },
  {
    id: 'uml:note',
    domain: 'uml',
    label: 'Note',
    description: { en: 'Note', ko: '주석 노트' },
    icon: 'StickyNote',
    shape: 'rect',
    defaultTags: ['note'],
  },
];
