import type { CatalogItem, Domain, DomainMeta, Provider } from '@/types/playground';

import { langgraphCatalog } from './langgraph';
import { backendCatalog } from './backend';
import { infraAwsCatalog } from './infra-aws';
import { infraGcpCatalog } from './infra-gcp';
import { infraAzureCatalog } from './infra-azure';
import { umlCatalog } from './uml';
import { designPatternCatalog } from './design-pattern';
import { sequenceCatalog } from './sequence';
import { stateMachineCatalog } from './state-machine';
import { activityCatalog } from './activity';
import { componentCatalog } from './component';
import { deploymentCatalog } from './deployment';
import { erdCatalog } from './erd';
import { c4Catalog } from './c4';

// 전체 palette 카탈로그 (frozen)
export const CATALOG: ReadonlyArray<CatalogItem> = Object.freeze([
  ...langgraphCatalog,
  ...backendCatalog,
  ...infraAwsCatalog,
  ...infraGcpCatalog,
  ...infraAzureCatalog,
  ...umlCatalog,
  ...designPatternCatalog,
  ...sequenceCatalog,
  ...stateMachineCatalog,
  ...activityCatalog,
  ...componentCatalog,
  ...deploymentCatalog,
  ...erdCatalog,
  ...c4Catalog,
]);

// id → item 빠른 조회용 인덱스
const CATALOG_INDEX: ReadonlyMap<string, CatalogItem> = new Map(
  CATALOG.map((item) => [item.id, item])
);

export function getCatalogItem(id: string): CatalogItem | undefined {
  return CATALOG_INDEX.get(id);
}

// 부품 목록에 보이는 부품만 담는다.
export function listByDomain(domain: Domain): CatalogItem[] {
  return CATALOG.filter((item) => item.domain === domain && !item.retired);
}

// 도메인 → provider 매핑 (Infra 도메인에서 사용). 'aws' 등 자동 부여.
export function defaultProviderFor(domain: Domain): Provider | undefined {
  switch (domain) {
    case 'infra-aws':
      return 'aws';
    case 'infra-gcp':
      return 'gcp';
    case 'infra-azure':
      return 'azure';
    default:
      return undefined;
  }
}

// 도메인 메타데이터. 표시 순서 = 배열 순서.
export const DOMAIN_META: readonly DomainMeta[] = Object.freeze([
  { id: 'langgraph', label: 'LangGraph / Agent', tone: 'primary' },
  { id: 'backend', label: 'Backend / Layered', tone: 'accent' },
  { id: 'infra-aws', label: 'Infra · AWS', tone: 'creative' },
  { id: 'infra-gcp', label: 'Infra · GCP', tone: 'creative' },
  { id: 'infra-azure', label: 'Infra · Azure', tone: 'creative' },
  { id: 'uml', label: 'UML Class', tone: 'muted' },
  { id: 'design-pattern', label: 'Design Patterns', tone: 'creative' },
  { id: 'sequence', label: 'UML Sequence', tone: 'muted' },
  { id: 'state-machine', label: 'UML State Machine', tone: 'muted' },
  { id: 'activity', label: 'UML Activity', tone: 'muted' },
  { id: 'component', label: 'UML Component', tone: 'muted' },
  { id: 'deployment', label: 'UML Deployment', tone: 'muted' },
  { id: 'erd', label: 'ERD', tone: 'muted' },
  { id: 'c4', label: 'C4 Model', tone: 'muted' },
]);

export const DOMAIN_META_BY_ID: ReadonlyMap<Domain, DomainMeta> = new Map(
  DOMAIN_META.map((m) => [m.id, m])
);

// 보이는 부품이 하나라도 있는 도메인
export const VISIBLE_DOMAINS: readonly DomainMeta[] = DOMAIN_META.filter(
  (m) => listByDomain(m.id).length > 0
);
