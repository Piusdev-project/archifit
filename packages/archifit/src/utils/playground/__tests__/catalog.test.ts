import type { EdgeKind } from '@/types/playground';

import { CATALOG, DOMAIN_META, defaultProviderFor, getCatalogItem, listByDomain } from '../catalog';

import { DEFAULT_EDGE_KIND_BY_DOMAIN, EDGE_KINDS_BY_DOMAIN, EDGE_META } from '../edges';

const domains = DOMAIN_META.map((m) => m.id);

describe('카탈로그와 연결 종류 등록', () => {
  it('모든 부품은 등록된 도메인에 속한다', () => {
    for (const item of CATALOG) expect(domains).toContain(item.domain);
  });

  it('뺀 부품은 목록에 없지만 옛 그림에서는 찾는다', () => {
    const retired = CATALOG.filter((i) => i.retired);
    expect(retired.length).toBeGreaterThan(0);
    for (const item of retired) {
      expect(getCatalogItem(item.id)).toBe(item);
      expect(listByDomain(item.domain)).not.toContain(item);
    }
  });

  it('클라우드마다 NAT, 로드 밸런서, VPC 밖 서비스로 가는 사설 경로 부품이 있다', () => {
    const clouds = domains.filter((d) => defaultProviderFor(d));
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

  it('특정 클라우드에 묶이지 않은 메시지 브로커 부품이 있다', () => {
    const neutral = CATALOG.filter(
      (i) => !defaultProviderFor(i.domain) && i.defaultTags?.includes('messaging')
    );
    expect(neutral.length).toBeGreaterThan(0);
  });

  it('모든 도메인의 기본 연결 종류는 그 도메인이 고를 수 있는 종류다', () => {
    expect(new Set(Object.keys(EDGE_KINDS_BY_DOMAIN))).toEqual(new Set(domains));
    for (const d of domains) {
      expect(EDGE_KINDS_BY_DOMAIN[d]).toContain(DEFAULT_EDGE_KIND_BY_DOMAIN[d]);
    }
  });

  it('모든 연결 종류는 자기 도메인의 선택지에 있다', () => {
    for (const meta of Object.values(EDGE_META)) {
      expect(EDGE_KINDS_BY_DOMAIN[meta.domain]).toContain(meta.kind);
    }
  });

  it('같은 도메인의 두 연결 종류는 색을 빼도 점선, 끝 모양, keyword 중 하나로 갈린다', () => {
    // 메시지 몇 가지는 선이 아니라 Lifeline 에 닿는 모양으로 갈린다. self 는 같은 Lifeline 으로
    // 돌아오고, create 는 새 머리 상자에 닿고, destroy 는 받는 Lifeline 이 X 로 끝난다.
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
