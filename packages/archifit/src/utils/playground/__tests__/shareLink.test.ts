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

  it.each(plain)('restores every part of a domain from a link: %s', async (domain) => {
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
    const shown = (d: typeof before) =>
      d.nodes.map((n) => [
        n.type ?? 'domain',
        n.data.catalogId,
        n.data.domain,
        n.data.provider,
        n.data.label,
        n.data.reason,
      ]);
    expect(shown(after)).toEqual(shown(before));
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

  it.each([
    ['infra-cloudflare:workers', 'cloudflare'],
    ['infra-oci:oke', 'oci'],
  ])('keeps the provider of %s in a link', async (part, provider) => {
    const { snapshot } = await buildDrawing({ nodes: [{ id: 'a', part }], edges: [] }, 'RIGHT');
    const hash = await encodeDiagram({ nodes: snapshot.nodes, edges: [], frames: [] });
    expect((await decodeDiagram(`#${hash}`)).nodes[0]!.data.provider).toBe(provider);
  });

  it('keeps variant and model size in the link, drops tool names', async () => {
    const data = {
      ...node().data,
      variant: 'planner',
      llm: { modelTier: 'small', boundTools: ['search'] },
    };
    const hash = await encodeDiagram({ nodes: [node({ data }) as never], edges: [], frames: [] });
    const out = (await decodeDiagram(`#${hash}`)).nodes[0]!.data;
    expect(out.variant).toBe('planner');
    expect(out.llm).toEqual({ modelTier: 'small' });

    // An old link made with tool names in it
    const old = await decodeDiagram(pack({ version: 2, nodes: [node({ data })], edges: [] }));
    expect(old.nodes[0]!.data.llm).toEqual({ modelTier: 'small' });
  });

  it('puts no part of the drawing before the #', async () => {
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
    ['empty address', '', 'missing'],
    ['no d', '#v=1', 'missing'],
    ['unknown version', '#v=9&d=abc', 'version'],
    ['not base64', '#v=1&d=%%%', 'broken'],
    ['not JSON', pack('hello'), 'broken'],
    ['no nodes', pack({ version: 2, nodes: [], edges: [] }), 'broken'],
    [
      'coordinate large enough to freeze the screen',
      pack({ version: 2, nodes: [node({ position: { x: 1e12, y: 0 } })], edges: [] }),
      'broken',
    ],
    [
      'enough regions to freeze the screen',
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
    ['link too long', `#v=1&d=${'A'.repeat(MAX_DATA_LENGTH + 1)}`, 'too-large'],
    ['link that inflates too large', pack(' '.repeat(5_000_000)), 'too-large'],
  ])('reports why a link cannot be opened: %s', async (_, hash, problem) => {
    await expect(decodeDiagram(hash)).rejects.toMatchObject({ problem });
  });

  it('rejects a truncated link', async () => {
    const hash = await encodeDiagram({ nodes: [node() as never], edges: [], frames: [] });
    await expect(decodeDiagram(hash.slice(0, -10))).rejects.toMatchObject({ problem: 'broken' });
  });

  it('makes no link for a drawing over the limit', async () => {
    const nodes = Array.from({ length: 3000 }, (_, i) =>
      node({ id: `x${i}`, data: { ...node().data, label: String(Math.sin(i)) } })
    );
    await expect(
      encodeDiagram({ nodes: nodes as never, edges: [], frames: [] })
    ).rejects.toMatchObject({ problem: 'too-large' });
  });
});
