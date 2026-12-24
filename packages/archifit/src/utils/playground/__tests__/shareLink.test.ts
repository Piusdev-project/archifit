import { deflateRawSync } from 'node:zlib';

import { listByDomain, VISIBLE_DOMAINS } from '../catalog';
import { buildDrawing } from '../mcp/diagram';
import { MAX_DATA_LENGTH, decodeDiagram, encodeDiagram, shareUrl } from '../shareLink';

const node = (over: object = {}) => ({
  id: 'a',
  position: { x: 0, y: 0 },
  data: { catalogId: 'langgraph:llm-call', domain: 'langgraph', label: 'A', tags: [] },
  ...over,
});

const pack = (value: unknown) =>
  `#v=1&d=${deflateRawSync(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')}`;

describe('shareLink', () => {
  const plain = VISIBLE_DOMAINS.map((d) => d.id).filter((id) => id !== 'sequence');

  it.each(plain)('도메인의 모든 부품을 링크로 그대로 되살린다: %s', async (domain) => {
    const parts = listByDomain(domain);
    const { snapshot } = await buildDrawing(
      {
        nodes: parts.map((p) => ({ id: p.id, part: p.id })),
        edges: parts.slice(1).map((p) => ({ from: parts[0]!.id, to: p.id })),
      },
      'RIGHT'
    );
    const before = { nodes: snapshot.nodes, edges: snapshot.edges, frames: snapshot.frames ?? [] };
    const after = await decodeDiagram(`#${await encodeDiagram(before)}`);

    const at = (list: { position: { x: number; y: number } }[]) =>
      list.map((n) => [Math.round(n.position.x), Math.round(n.position.y)]);
    expect(at(after.nodes)).toEqual(at(before.nodes));
    expect(at(after.frames)).toEqual(at(before.frames));
    expect(after.nodes.map((n) => [n.type ?? 'domain', n.data.label, n.data.reason])).toEqual(
      before.nodes.map((n) => [n.type ?? 'domain', n.data.label, n.data.reason])
    );
    const indexOf = (d: typeof before, nodeId: string) => d.nodes.findIndex((n) => n.id === nodeId);
    const wires = (d: typeof before) =>
      d.edges.map((e) => [
        indexOf(d, e.source),
        indexOf(d, e.target),
        e.sourceHandle,
        e.targetHandle,
        e.data.kind,
        e.data.label,
      ]);
    expect(wires(after)).toEqual(wires(before));
  });

  it('변형과 모델 크기는 링크에 남고 도구 이름은 빠진다', async () => {
    const data = {
      ...node().data,
      variant: 'planner',
      llm: { modelTier: 'small', boundTools: ['search'] },
    };
    const hash = await encodeDiagram({ nodes: [node({ data }) as never], edges: [], frames: [] });
    const out = (await decodeDiagram(`#${hash}`)).nodes[0]!.data;
    expect(out.variant).toBe('planner');
    expect(out.llm).toEqual({ modelTier: 'small' });

    // 도구 이름을 담아 만든 옛 링크
    const old = await decodeDiagram(pack({ version: 2, nodes: [node({ data })], edges: [] }));
    expect(old.nodes[0]!.data.llm).toEqual({ modelTier: 'small' });
  });

  it('그림을 # 앞에 두지 않는다', async () => {
    const url = new URL(
      await shareUrl(
        { nodes: [node() as never], edges: [], frames: [] },
        'https://archifit.io',
        'ko'
      )
    );
    expect(url.pathname + url.search).toBe('/ko/open?src=canvas');
    expect(url.hash).toMatch(/^#v=1&d=/);
  });

  it.each([
    ['빈 주소', '', 'missing'],
    ['d 가 없음', '#v=1', 'missing'],
    ['모르는 버전', '#v=9&d=abc', 'version'],
    ['base64 가 아님', '#v=1&d=%%%', 'broken'],
    ['JSON 이 아님', pack('hello'), 'broken'],
    ['노드가 없음', pack({ version: 2, nodes: [], edges: [] }), 'broken'],
    [
      '화면을 멈출 만큼 큰 좌표',
      pack({ version: 2, nodes: [node({ position: { x: 1e12, y: 0 } })], edges: [] }),
      'broken',
    ],
    [
      '화면을 멈출 만큼 많은 구역',
      pack({
        version: 2,
        nodes: [
          node({
            type: 'sm-composite',
            data: { ...node().data, domain: 'state-machine', width: 9, height: 9, regions: 1e6 },
          }),
        ],
        edges: [],
      }),
      'broken',
    ],
    ['너무 긴 링크', `#v=1&d=${'A'.repeat(MAX_DATA_LENGTH + 1)}`, 'too-large'],
    ['풀면 커지는 링크', pack(' '.repeat(5_000_000)), 'too-large'],
  ])('열 수 없는 링크의 이유를 알린다: %s', async (_, hash, problem) => {
    await expect(decodeDiagram(hash)).rejects.toMatchObject({ problem });
  });

  it('중간에 잘린 링크를 거른다', async () => {
    const hash = await encodeDiagram({ nodes: [node() as never], edges: [], frames: [] });
    await expect(decodeDiagram(hash.slice(0, -10))).rejects.toMatchObject({ problem: 'broken' });
  });

  it('한도를 넘는 그림은 링크로 만들지 않는다', async () => {
    const nodes = Array.from({ length: 3000 }, (_, i) =>
      node({ id: `x${i}`, data: { ...node().data, label: String(Math.sin(i)) } })
    );
    await expect(
      encodeDiagram({ nodes: nodes as never, edges: [], frames: [] })
    ).rejects.toMatchObject({ problem: 'too-large' });
  });
});
