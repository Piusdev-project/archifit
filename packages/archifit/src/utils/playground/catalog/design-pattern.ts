import type { CatalogItem } from '@/types/playground';

// GoF design patterns in 3 families: creational, structural, behavioral.
// One node marks a pattern; UML edges link participating classes. All are off the parts list.
// Nodes render as ordinary domain cards (rect) and are grouped by the family in defaultTags.
const patterns: CatalogItem[] = [
  // ── Creational patterns ─────────────────────────────────
  {
    id: 'design-pattern:singleton',
    domain: 'design-pattern',
    label: 'Singleton',
    description: {
      en: 'Guarantees a single instance with global access',
      ko: '단일 인스턴스 보장·전역 접근',
    },
    icon: 'CircleDot',
    defaultTags: ['creational'],
  },
  {
    id: 'design-pattern:factory-method',
    domain: 'design-pattern',
    label: 'Factory Method',
    description: { en: 'Hands creation over to subclasses', ko: '생성 책임을 서브클래스로 위임' },
    icon: 'Factory',
    defaultTags: ['creational'],
  },
  {
    id: 'design-pattern:abstract-factory',
    domain: 'design-pattern',
    label: 'Abstract Factory',
    description: {
      en: 'Creates a family of related objects together',
      ko: '관련 객체 군(family) 일괄 생성',
    },
    icon: 'Boxes',
    defaultTags: ['creational'],
  },
  {
    id: 'design-pattern:builder',
    domain: 'design-pattern',
    label: 'Builder',
    description: { en: 'Builds a complex object step by step', ko: '복합 객체를 단계적으로 조립' },
    icon: 'Hammer',
    defaultTags: ['creational'],
  },
  {
    id: 'design-pattern:prototype',
    domain: 'design-pattern',
    label: 'Prototype',
    description: {
      en: 'Creates objects by cloning an existing one',
      ko: '기존 인스턴스 복제로 생성',
    },
    icon: 'Copy',
    defaultTags: ['creational'],
  },
  // ── Structural patterns ─────────────────────────────────
  {
    id: 'design-pattern:adapter',
    domain: 'design-pattern',
    label: 'Adapter',
    description: { en: 'Converts an incompatible interface', ko: '호환되지 않는 인터페이스 변환' },
    icon: 'Plug',
    defaultTags: ['structural'],
  },
  {
    id: 'design-pattern:decorator',
    domain: 'design-pattern',
    label: 'Decorator',
    description: { en: 'Adds responsibilities at runtime', ko: '동적으로 책임(기능)을 추가' },
    icon: 'Sparkles',
    defaultTags: ['structural'],
  },
  {
    id: 'design-pattern:facade',
    domain: 'design-pattern',
    label: 'Facade',
    description: {
      en: 'Gives a subsystem a single entry point',
      ko: '서브시스템 단일 진입점 제공',
    },
    icon: 'PanelTop',
    defaultTags: ['structural'],
  },
  {
    id: 'design-pattern:proxy',
    domain: 'design-pattern',
    label: 'Proxy',
    description: {
      en: 'Stand-in object for access control or lazy loading',
      ko: '접근 제어·지연 로딩 대리 객체',
    },
    icon: 'ShieldCheck',
    defaultTags: ['structural'],
  },
  {
    id: 'design-pattern:composite',
    domain: 'design-pattern',
    label: 'Composite',
    description: {
      en: 'Represents part-whole structures as a tree',
      ko: '트리 구조로 부분-전체 표현',
    },
    icon: 'Network',
    defaultTags: ['structural'],
  },
  // ── Behavioral patterns ─────────────────────────────────
  {
    id: 'design-pattern:strategy',
    domain: 'design-pattern',
    label: 'Strategy',
    description: {
      en: 'Encapsulates interchangeable algorithms',
      ko: '교체 가능한 알고리즘 캡슐화',
    },
    icon: 'GitBranch',
    defaultTags: ['behavioral'],
  },
  {
    id: 'design-pattern:observer',
    domain: 'design-pattern',
    label: 'Observer',
    description: {
      en: 'Subscribes to state changes and notifies automatically',
      ko: '상태 변화 구독·자동 통지',
    },
    icon: 'Eye',
    defaultTags: ['behavioral'],
  },
  {
    id: 'design-pattern:command',
    domain: 'design-pattern',
    label: 'Command',
    description: { en: 'Wraps a request as an object', ko: '요청을 객체로 캡슐화' },
    icon: 'Terminal',
    defaultTags: ['behavioral'],
  },
  {
    id: 'design-pattern:state',
    domain: 'design-pattern',
    label: 'State',
    description: { en: 'Switches behavior based on state', ko: '상태에 따라 행위를 전환' },
    icon: 'Workflow',
    defaultTags: ['behavioral'],
  },
  {
    id: 'design-pattern:template-method',
    domain: 'design-pattern',
    label: 'Template Method',
    description: {
      en: 'Defines the outline of an algorithm and leaves steps to subclasses',
      ko: '알고리즘 골격 정의·세부 단계 위임',
    },
    icon: 'ListOrdered',
    defaultTags: ['behavioral'],
  },
];

export const designPatternCatalog: CatalogItem[] = patterns.map((item) => ({
  ...item,
  retired: true,
}));
