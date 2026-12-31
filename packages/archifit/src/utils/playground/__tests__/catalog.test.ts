import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import type { EdgeKind } from '@/types/playground';

import { CATALOG, DOMAIN_META, defaultProviderFor, getCatalogItem, listByDomain } from '../catalog';

import { CATALOG_ICONS } from '../../../components/playground/nodes/catalogIcons';
import { partIcon } from '../../../components/playground/nodes/partLook';
import { VENDOR_ICON_IDS } from '../../../components/playground/nodes/vendorIconIds';
import { VENDOR_ICON_CSS } from '../../../html/vendorIconCss';
import { DEFAULT_EDGE_KIND_BY_DOMAIN, EDGE_KINDS_BY_DOMAIN, EDGE_META } from '../edges';

const domains = DOMAIN_META.map((m) => m.id);

const VENDOR_DIR = join(import.meta.dirname, '../../../../vendor-icons');
const VENDOR_FILES: Record<string, string> = JSON.parse(
  readFileSync(join(VENDOR_DIR, 'icons.json'), 'utf8')
);

describe('catalog and edge kind registration', () => {
  it('every part belongs to a registered domain', () => {
    for (const item of CATALOG) expect(domains).toContain(item.domain);
  });

  it('hides retired parts from lists but finds them for old drawings', () => {
    const retired = CATALOG.filter((i) => i.retired);
    expect(retired.length).toBeGreaterThan(0);
    for (const item of retired) {
      expect(getCatalogItem(item.id)).toBe(item);
      expect(listByDomain(item.domain)).not.toContain(item);
    }
  });

  it('every part names an icon that is registered', () => {
    const icons = CATALOG.flatMap((i) => [i, ...(i.variants ?? [])].map((p) => [i.id, p.icon]));
    expect(icons.filter(([, icon]) => icon && !(icon in CATALOG_ICONS))).toEqual([]);
  });

  it('carries each vendor icon as the unmodified file its part is mapped to', () => {
    expect([...VENDOR_ICON_IDS]).toEqual(Object.keys(VENDOR_FILES));
    expect(Object.keys(VENDOR_ICON_CSS)).toEqual(Object.keys(VENDOR_FILES));
    for (const [id, file] of Object.entries(VENDOR_FILES)) {
      const rule = VENDOR_ICON_CSS[id];
      expect(rule.startsWith(`[data-vendor-icon="${id}"]`)).toBe(true);
      expect(rule).toContain(`base64,${readFileSync(join(VENDOR_DIR, file)).toString('base64')})`);
    }
  });

  it('maps every vendor icon file to a cloud part', () => {
    const files = readdirSync(VENDOR_DIR, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.svg'))
      .sort();
    expect(Object.values(VENDOR_FILES).sort()).toEqual(files);
    for (const id of Object.keys(VENDOR_FILES)) {
      const item = getCatalogItem(id);
      expect({ id, cloud: Boolean(item && defaultProviderFor(item.domain)) }).toEqual({
        id,
        cloud: true,
      });
    }
  });

  it('draws the vendor icon when a part has one and its lucide icon otherwise', () => {
    for (const item of CATALOG) {
      const usesLucide = partIcon({ catalogId: item.id }) === CATALOG_ICONS[item.icon];
      expect({ id: item.id, usesLucide }).toEqual({
        id: item.id,
        usesLucide: !VENDOR_ICON_IDS.has(item.id),
      });
    }
  });

  it('every infra domain sets the provider it is named after', () => {
    for (const d of domains.filter((d) => d.startsWith('infra-'))) {
      expect(defaultProviderFor(d)).toBe(d.slice('infra-'.length));
    }
  });

  it('every cloud has NAT, load balancer and private endpoint parts', () => {
    // The Cloudflare parts have no NAT or private endpoint.
    const clouds = domains.filter((d) => defaultProviderFor(d) && d !== 'infra-cloudflare');
    expect(clouds.length).toBeGreaterThan(0);
    for (const d of clouds) {
      const tags = new Set(listByDomain(d).flatMap((i) => i.defaultTags ?? []));
      expect({ domain: d, nat: tags.has('nat'), lb: tags.has('load-balancer') }).toEqual({
        domain: d,
        nat: true,
        lb: true,
      });
      expect({ domain: d, privateEndpoint: tags.has('private-endpoint') }).toEqual({
        domain: d,
        privateEndpoint: true,
      });
    }
  });

  it('has a message broker part not tied to a cloud', () => {
    const neutral = CATALOG.filter(
      (i) => !defaultProviderFor(i.domain) && i.defaultTags?.includes('messaging')
    );
    expect(neutral.length).toBeGreaterThan(0);
  });

  it('each domain can pick its own default edge kind', () => {
    expect(new Set(Object.keys(EDGE_KINDS_BY_DOMAIN))).toEqual(new Set(domains));
    for (const d of domains) {
      expect(EDGE_KINDS_BY_DOMAIN[d]).toContain(DEFAULT_EDGE_KIND_BY_DOMAIN[d]);
    }
  });

  it('every edge kind is among the choices of its domain', () => {
    for (const meta of Object.values(EDGE_META)) {
      expect(EDGE_KINDS_BY_DOMAIN[meta.domain]).toContain(meta.kind);
    }
  });

  it('edge kinds in a domain differ by dash, marker or keyword without color', () => {
    // Some messages differ by how they meet the Lifeline, not by the line. self returns to the
    // same Lifeline, create hits a new head box, and destroy ends the target Lifeline with an X.
    const BY_LIFELINE: ReadonlyArray<EdgeKind> = ['seq-self', 'seq-create', 'seq-destroy'];
    const look = (kind: EdgeKind) => {
      const m = EDGE_META[kind];
      return BY_LIFELINE.includes(kind)
        ? kind
        : [m.dash ?? '', m.marker, m.keyword ?? ''].join('|');
    };
    for (const d of domains) {
      const kinds = EDGE_KINDS_BY_DOMAIN[d];
      const same = kinds.filter((k, i) => kinds.findIndex((o) => look(o) === look(k)) !== i);
      expect({ domain: d, same }).toEqual({ domain: d, same: [] });
    }
  });
});
