import type { CatalogItem, Domain, DomainMeta, Provider } from '@/types/playground';

import { langgraphCatalog } from './langgraph';
import { backendCatalog } from './backend';
import { infraAwsCatalog } from './infra-aws';
import { infraGcpCatalog } from './infra-gcp';
import { infraAzureCatalog } from './infra-azure';
import { infraCloudflareCatalog } from './infra-cloudflare';
import { infraOciCatalog } from './infra-oci';
import { umlCatalog } from './uml';
import { designPatternCatalog } from './design-pattern';
import { sequenceCatalog } from './sequence';
import { stateMachineCatalog } from './state-machine';
import { activityCatalog } from './activity';
import { flowchartCatalog } from './flowchart';
import { layerStackCatalog } from './layer-stack';
import { treeCatalog } from './tree';
import { dataFlowCatalog } from './data-flow';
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
  ...infraCloudflareCatalog,
  ...infraOciCatalog,
  ...umlCatalog,
  ...designPatternCatalog,
  ...sequenceCatalog,
  ...stateMachineCatalog,
  ...activityCatalog,
  ...flowchartCatalog,
  ...layerStackCatalog,
  ...treeCatalog,
  ...componentCatalog,
  ...deploymentCatalog,
  ...dataFlowCatalog,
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
    case 'infra-cloudflare':
      return 'cloudflare';
    case 'infra-oci':
      return 'oci';
    default:
      return undefined;
  }
}

const INFRA_QUESTION = 'What runs in the cloud and how does traffic reach it?';

// Domain metadata. Display order = array order.
export const DOMAIN_META: readonly DomainMeta[] = Object.freeze([
  {
    id: 'langgraph',
    label: 'LangGraph / Agent',
    question: 'How does an agent or RAG pipeline decide and loop?',
    tone: 'primary',
  },
  {
    id: 'backend',
    label: 'Backend / Layered',
    question:
      'How do handlers, services, and stores depend on each other, or which commands, events, and read models make up a feature?',
    tone: 'accent',
  },
  { id: 'infra-aws', label: 'Infra · AWS', question: INFRA_QUESTION, tone: 'creative' },
  { id: 'infra-gcp', label: 'Infra · GCP', question: INFRA_QUESTION, tone: 'creative' },
  { id: 'infra-azure', label: 'Infra · Azure', question: INFRA_QUESTION, tone: 'creative' },
  {
    id: 'infra-cloudflare',
    label: 'Infra · Cloudflare',
    question: INFRA_QUESTION,
    tone: 'creative',
  },
  { id: 'infra-oci', label: 'Infra · Oracle Cloud', question: INFRA_QUESTION, tone: 'creative' },
  {
    id: 'uml',
    label: 'UML Class',
    question: 'What are the types and their relationships?',
    tone: 'muted',
  },
  {
    id: 'design-pattern',
    label: 'Design Patterns',
    question: 'Which classic pattern structures this code?',
    tone: 'creative',
  },
  {
    id: 'sequence',
    label: 'UML Sequence',
    question: 'Who calls whom, in what order?',
    tone: 'muted',
  },
  {
    id: 'state-machine',
    label: 'UML State Machine',
    question: 'What states can one thing be in?',
    tone: 'muted',
  },
  {
    id: 'activity',
    label: 'UML Activity',
    question: 'Who does each step, and which steps run in parallel?',
    tone: 'muted',
  },
  {
    id: 'flowchart',
    label: 'Flowchart',
    question: 'What are the steps and yes/no decisions of one procedure?',
    tone: 'muted',
  },
  {
    id: 'layer-stack',
    label: 'Layer Stack',
    question: 'Which layers rest on each other, and what belongs to each one?',
    tone: 'muted',
  },
  {
    id: 'tree',
    label: 'Tree',
    question: 'How does one thing break down into parts, or who reports to whom?',
    tone: 'muted',
  },
  {
    id: 'component',
    label: 'UML Component',
    question: 'Which components provide and require which interfaces?',
    tone: 'muted',
  },
  {
    id: 'deployment',
    label: 'UML Deployment',
    question: 'Which artifact runs on which node?',
    tone: 'muted',
  },
  {
    id: 'data-flow',
    label: 'Data Flow',
    question:
      'Where does data come from, where does it go, and which trust boundaries does it cross?',
    tone: 'muted',
  },
  {
    id: 'erd',
    label: 'ERD',
    question: 'Which tables exist, how are they related, and which constraints do they carry?',
    tone: 'muted',
  },
  {
    id: 'c4',
    label: 'C4 Model',
    question: 'Who uses the system and what is it made of?',
    tone: 'muted',
  },
]);

export const DOMAIN_META_BY_ID: ReadonlyMap<Domain, DomainMeta> = new Map(
  DOMAIN_META.map((m) => [m.id, m])
);

// Domains with at least one visible part
export const VISIBLE_DOMAINS: readonly DomainMeta[] = DOMAIN_META.filter(
  (m) => listByDomain(m.id).length > 0
);
