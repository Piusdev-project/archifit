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

// The whole palette catalog (frozen)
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

// Index for fast id → item lookup
const CATALOG_INDEX: ReadonlyMap<string, CatalogItem> = new Map(
  CATALOG.map((item) => [item.id, item])
);

export function getCatalogItem(id: string): CatalogItem | undefined {
  return CATALOG_INDEX.get(id);
}

// Only parts shown in the parts list.
export function listByDomain(domain: Domain): CatalogItem[] {
  return CATALOG.filter((item) => item.domain === domain && !item.retired);
}

// Domain → provider mapping (used by Infra domains). Assigns 'aws' etc. automatically.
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

// Domain metadata. Display order = array order.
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

// Domains with at least one visible part
export const VISIBLE_DOMAINS: readonly DomainMeta[] = DOMAIN_META.filter(
  (m) => listByDomain(m.id).length > 0
);
