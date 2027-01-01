// Runs the shipped bundle as is. Needs pnpm build first.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { version } from '../../../package.json';

import { LEGEND, OPEN_EXPLANATION, SWITCH_THEME } from '@/components/playground/preview/viewText';
import { supportAgent } from '@/examples';
import { LOCALES } from '@/i18n/localized';
import { VISIBLE_DOMAINS, listByDomain } from '@/utils/playground/catalog';
import { KEEP_IT_READABLE } from '@/utils/playground/mcp/guide';
import { parseSnapshot } from '@/utils/playground/persistence';
import { pickedSnapshot } from '@/utils/playground/selection';
import { decodeDiagram } from '@/utils/playground/shareLink';

import { DATA_ID, type PageData } from '../pageData';

const CLI = resolve(
  import.meta.dirname,
  '../../../../../plugins/archifit/skills/archifit/scripts/archifit.mjs'
);
const dir = mkdtempSync(join(tmpdir(), 'archifit-'));
const OFFLINE = { ARCHIFIT_NO_UPDATE_CHECK: '1' };

const run = (args: string[], input?: object, node: string[] = [], env: object = OFFLINE) =>
  JSON.parse(
    execFileSync('node', [...node, CLI, ...args], {
      input: JSON.stringify(input ?? {}),
      encoding: 'utf8',
      env: { ...process.env, ...env },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
  );
const draw = (name: string, input: object, ...flags: string[]) => {
  const out = join(dir, `${name}.html`);
  const result = run(['draw', '-', '-o', out, ...flags], input);
  return { result, html: readFileSync(out, 'utf8') };
};

const SMALL = {
  title: 'A </script><b>title</b>',
  nodes: [
    { id: 'a', part: 'langgraph:start' },
    { id: 'b', part: 'langgraph:llm-call', label: '</script><img src=x onerror=alert(1)>' },
  ],
  edges: [{ from: 'a', to: 'b', label: 'go' }],
};

const EDIT = { en: 'Edit in ArchiFit', ko: 'ArchiFit에서 편집' };

describe('archifit command', () => {
  it('writes the drawing as HTML and returns a link to the same drawing', async () => {
    const { result, html } = draw('small', SMALL, '--lang', 'ko');
    expect(result.link).toMatch(/^https:\/\/archifit\.io\/ko\/open\?src=reply#v=1&d=/);
    expect(html).toContain(EDIT.ko);
    expect(html).toContain('/ko/open?src=html#');
    expect(html).toContain('/ko/open?src=footer#');
    const drawn = await decodeDiagram(new URL(result.link).hash);
    expect(drawn.nodes).toHaveLength(SMALL.nodes.length);
    expect(html.match(/<g [^>]*class="react-flow__edge /g)).toHaveLength(SMALL.edges.length);
  });

  it.each([
    ['a frame', undefined],
    ['a composite state', 'state-machine:composite'],
    ['a swimlane', 'activity:swimlane'],
    ['a deployment node', 'deployment:node'],
    ['a C4 boundary', 'c4:system-boundary'],
    ['a trust boundary', 'data-flow:trust-boundary'],
    ['a layer', 'layer-stack:layer'],
  ])('paints the name of %s over the lines and under the parts inside', (_, part) => {
    const { html } = draw('holder', {
      frames: part ? [] : [{ id: 'holder', label: 'Holder' }],
      nodes: [
        { id: 'out', part: 'backend:component', label: 'Outside' },
        ...(part ? [{ id: 'holder', part, label: 'Holder' }] : []),
        { id: 'in', part: 'backend:component', label: 'Inside', parent: 'holder' },
      ],
      edges: [{ from: 'out', to: 'in' }],
    });
    const nodes = [...html.matchAll(/<div class="react-flow__node [^>]*?z-index:(-?\d+)[^>]*/g)];
    const layer = (name: string) =>
      Number(nodes.find(([tag]) => tag.includes(`aria-label="${name}"`))?.[1]);
    const line = Number(html.match(/<svg style="z-index:(-?\d+)"><g [^>]*react-flow__edge/)?.[1]);
    // React Flow writes nodes after lines, so a node on the same layer is painted over them.
    expect(layer('Holder')).toBeGreaterThanOrEqual(line);
    expect(layer('Holder')).toBeLessThan(layer('Inside'));
  });

  it.each([
    ['a label', 'backend:component', { label: 'reads' }],
    [
      'the ends of an association',
      'uml:class',
      { kind: 'uml-association', data: { sourceEnd: { multiplicity: '1' } } },
    ],
    ['a message', 'sequence:lifeline', { label: 'reads' }],
  ])('paints %s over the border of a frame', (_, part, edge) => {
    const { html } = draw('label', {
      frames: [{ id: 'frame', label: 'Frame' }],
      nodes: [
        { id: 'a', part, label: 'A', parent: 'frame' },
        { id: 'b', part, label: 'B' },
      ],
      edges: [{ from: 'a', to: 'b', ...edge }],
    });
    const layer = (tag: RegExp) => Number(html.match(tag)?.[0].match(/z-index:(-?\d+)/)?.[1]);
    expect(layer(/<div [^>]*data-edge-id[^>]*>/)).toBeGreaterThan(
      layer(/<div class="react-flow__node [^>]*aria-label="Frame"[^>]*>/)
    );
  });

  it('shows the text of a flowchart decision and its branches', () => {
    const { html } = draw('flowchart', {
      nodes: [
        { id: 'ask', part: 'flowchart:decision', label: 'Token valid?' },
        { id: 'ok', part: 'flowchart:process', label: 'Load profile' },
        { id: 'no', part: 'flowchart:terminator', label: 'Rejected' },
      ],
      edges: [
        { from: 'ask', to: 'ok', label: 'Yes' },
        { from: 'ask', to: 'no', label: 'No' },
      ],
    });
    const body = html.slice(html.indexOf('<body'));
    for (const text of ['Token valid?', 'Yes', 'No']) expect(body).toContain(`>${text}<`);
  });

  // One part of each shape. Sequence parts other than a Lifeline need one as their parent.
  const parts = VISIBLE_DOMAINS.flatMap(({ id }) => listByDomain(id));
  const shapes = new Map(parts.map((c) => [c.shape, c.id]));
  shapes.delete('activation');
  shapes.delete('fragment');
  it.each([...shapes.values()])(
    'draws the description of %s, or warns and names it in the drawing rules',
    (part) => {
      const description = 'Reads orders';
      const { result, html } = draw('description', {
        nodes: [{ id: 'a', part, label: 'Part', description }],
      });
      const drawn = html.slice(html.indexOf('<body'), html.indexOf('<template'));
      const warned = (result.warnings ?? []).some((w: string) => /not draw.*Part/.test(w));
      expect(drawn.includes(`>${description}<`)).toBe(!warned);
      const rule = KEEP_IT_READABLE.find((r) => r.includes('do not draw `description`'));
      expect(rule?.includes(`\`${part}\``)).toBe(warned);
    }
  );

  it('puts the warnings before the link, which can be thousands of characters long', () => {
    const { result } = draw('order', {
      nodes: [{ id: 'a', part: 'flowchart:decision', label: 'Paid?', description: 'By noon' }],
    });
    const keys = Object.keys(result);
    expect(keys).toContain('warnings');
    expect(keys.indexOf('warnings')).toBeLessThan(keys.indexOf('link'));
  });

  it('warns when the whole drawing is too small to read on one screen', () => {
    // Messages stack downward and are never wrapped.
    const talk = (count: number) => ({
      nodes: ['a', 'b'].map((id) => ({ id, part: 'sequence:lifeline' })),
      edges: Array.from({ length: count }, () => ({ from: 'a', to: 'b', kind: 'seq-sync' })),
    });
    expect(draw('short', talk(3)).result.warnings).toBeUndefined();
    expect(draw('long', talk(40)).result.warnings?.join()).toMatch(/too small to read/);
  });

  it('colors parts by frame and lines by where they go, and says so in the legend', () => {
    const input = {
      frames: [
        { id: 'app', label: 'App', color: 'blue' },
        { id: 'store', label: 'Store', color: 'green' },
      ],
      nodes: [
        { id: 'a', part: 'backend:service', label: 'A', parent: 'app' },
        {
          id: 'b',
          part: 'backend:component',
          label: 'B',
          parent: 'store',
          data: { variant: 'data' },
        },
      ],
      edges: [{ from: 'a', to: 'b', kind: 'be-writes' }],
    };
    const { html } = draw('tones', input, '--lang', 'ko');
    const line = html.match(/<path[^>]*react-flow__edge-path[^>]*>/)![0];
    expect(line).toContain('stroke:var(--frame-green)');
    expect(line).toContain('stroke-dasharray');
    const cards = html.slice(html.indexOf('data-card-for='));
    expect(cards).toContain('text-frame-green');
    const legend = html.slice(html.indexOf('data-legend='), html.indexOf('data-card='));
    expect(legend).toContain('data-legend-tone');
    expect(legend).not.toContain('var(--xyflow-accent)');
    for (const english of ['>writes<', '>Data<']) expect(legend).not.toContain(english);
  });

  it('paints deployment parts and their lines in the color of the frame', () => {
    const { html } = draw('deployment-tones', {
      frames: [
        { id: 'app', label: 'App', color: 'blue' },
        { id: 'data', label: 'Data', color: 'green' },
      ],
      nodes: [
        { id: 'api', part: 'deployment:artifact', label: 'api', parent: 'app' },
        { id: 'db', part: 'deployment:node', label: 'orders', parent: 'data' },
      ],
      edges: [{ from: 'api', to: 'db' }],
    });
    const styleOf = (label: string) =>
      html.match(new RegExp(`style="([^"]*)" data-id="[^"]*"[^>]*aria-label="${label}"`))![1];
    expect(styleOf('api')).toContain('--field-class:var(--frame-blue)');
    expect(styleOf('orders')).toContain('--field-class:var(--frame-green)');
    expect(html.match(/<path[^>]*react-flow__edge-path[^>]*>/)![0]).toContain('var(--frame-green)');
    // The side faces of a deployment node are painted outside the node.
    expect(html.match(/<svg[^>]*stroke-rule[^>]*>/)![0]).toContain('var(--frame-green)');
  });

  it('draws a picked color on any shape, keeps it in the link, and rejects an unknown one', async () => {
    const input = (color: string) => ({
      nodes: [
        { id: 'a', part: 'flowchart:process', label: 'A', data: { color } },
        { id: 'b', part: 'flowchart:process', label: 'B' },
      ],
      edges: [{ from: 'a', to: 'b', data: { color: 'red' } }],
    });
    const { html, result } = draw('picked', input('green'));
    const styleOf = (label: string) =>
      html.match(new RegExp(`style="([^"]*)" data-id="[^"]*"[^>]*aria-label="${label}"`))![1];
    expect(styleOf('A')).toContain('--field-class:var(--frame-green)');
    expect(styleOf('B')).not.toContain('--field-class');
    expect(html.match(/<path[^>]*react-flow__edge-path[^>]*>/)![0]).toContain('var(--frame-red)');
    const { nodes, edges } = await decodeDiagram(new URL(result.link).hash);
    expect([nodes[0]!.data.color, edges[0]!.data.color]).toEqual(['green', 'red']);
    expect(() => draw('unknown', input('pink'))).toThrow(/pink/);

    // The side faces of a deployment node are painted outside the node.
    const box = draw('picked-box', {
      nodes: [{ id: 'n', part: 'deployment:node', label: 'N', data: { color: 'red' } }],
      edges: [],
    }).html;
    expect(box.match(/<svg[^>]*stroke-rule[^>]*>/)![0]).toContain('var(--frame-red)');
  });

  it('shows the constraints of a database schema', () => {
    const { html } = draw('schema', {
      nodes: [
        {
          id: 'users',
          part: 'erd:entity',
          data: { columns: [{ name: 'id', type: 'uuid', pk: true }] },
        },
        {
          id: 'orders',
          part: 'erd:entity',
          data: {
            columns: [
              { name: 'user_id', type: 'uuid', fk: true, notNull: true },
              { name: 'code', type: 'text', unique: true },
            ],
            indexes: [{ columns: ['user_id', 'code'] }, { columns: ['code', 'id'], unique: true }],
          },
        },
      ],
      edges: [{ from: 'users', to: 'orders', data: { onDelete: 'cascade' } }],
    });
    const rows = [...html.matchAll(/data-table-row[^>]*>(.*?)<\/div>/g)].map((m) =>
      m[1]!
        .replace(/<[^>]+>/g, ' ')
        .trim()
        .split(/\s{2,}/)
    );
    expect(rows).toEqual([
      ['PK', 'id', 'uuid'],
      ['FK', 'user_id', 'uuid', 'NN'],
      ['UQ', 'code', 'text'],
      ['IDX', 'user_id, code'],
      ['UQ', 'code, id'],
    ]);
    expect(html).toContain('ON DELETE CASCADE');
  });

  it('carries its own tab icon, so the tab has one offline too', () => {
    const { html } = draw('icon', SMALL);
    const icons = [...html.matchAll(/<link rel="icon" href="data:image\/svg\+xml,([^"]+)"/g)];
    expect(icons).toHaveLength(1);
    expect(decodeURIComponent(icons[0]![1]!)).toMatch(/^<svg [^>]*>.*<\/svg>$/);
  });

  it('gives screen readers the fixed text in the language of the page', () => {
    const { html } = draw('spoken', SMALL, '--lang', 'ko');
    for (const { ko } of [OPEN_EXPLANATION, SWITCH_THEME.dark, LEGEND])
      expect(html.includes(ko)).toBe(true);
    expect(html.includes('Press delete')).toBe(false);
  });

  it.each(LOCALES)('draws the example of the plugin page without a warning (%s)', (locale) => {
    const input = supportAgent(locale);
    const { result, html } = draw(`example-${locale}`, input, '--lang', locale);
    expect(result.warnings).toBeUndefined();
    for (const { label } of input.nodes) expect(html).toContain(label);
  });

  it('does not treat text in the drawing as HTML', () => {
    const { html } = draw('escape', SMALL);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>title');
  });

  it('carries the diagram, so parts copied from the page can be edited', () => {
    const { html } = draw('copy', SMALL);
    const json = html.split(`id="${DATA_ID}">`)[1].split('</script>')[0];
    const { diagram, parts } = JSON.parse(json) as PageData;
    const { nodes, edges } = parseSnapshot(pickedSnapshot(new Set(), diagram, parts));
    expect(nodes.map((n) => n.data.label)).toContain(SMALL.nodes[1].label);
    expect(edges.map((e) => e.data?.label)).toEqual(['go']);
  });

  it('uses English for fixed text in an unsupported language', () => {
    const { result, html } = draw('ja', SMALL, '--lang', 'ja', '--no-footer');
    expect(html).toContain('<html lang="ja"');
    expect(html).toContain(EDIT.en);
    expect(html).not.toContain('Made with ArchiFit');
    expect(result.link).toContain('archifit.io/open?');
  });

  it('draws HTML again from a link', () => {
    const { result } = draw('origin', SMALL);
    const again = run(['draw', result.link, '-o', join(dir, 'again.html')]);
    expect(again.link).toBe(result.link);
  });

  it('keeps a JSON file and no edit button when a link cannot hold it', () => {
    const nodes = Array.from({ length: 400 }, (_, i) => ({
      id: `n${i}`,
      part: 'langgraph:llm-call',
      label: String(Math.sin(i)),
      description: [1, 2, 3, 4].map((k) => Math.cos(i * k + k)).join(' '),
    }));
    const { result, html } = draw('large', { nodes });
    expect(result.link).toBeUndefined();
    expect(existsSync(result.json)).toBe(true);
    expect(html).not.toContain(EDIT.en);
  });

  it('adds the newer version to the result', () => {
    const fake = `globalThis.fetch = async () => Response.json({ version: '999.0.0' })`;
    const { update, link } = run(
      ['draw', '-', '-o', join(dir, 'update.html')],
      SMALL,
      ['--import', `data:text/javascript,${encodeURIComponent(fake)}`],
      { ARCHIFIT_NO_UPDATE_CHECK: '', HOME: dir, USERPROFILE: dir }
    );
    expect(update).toEqual({ installed: version, latest: '999.0.0' });
    expect(link).toBeDefined();
  });

  it.each([
    ['unknown part', { nodes: [{ id: 'a', part: 'nope' }] }, /nope/],
    ['empty drawing', { nodes: [] }, /nodes is empty/],
  ])('reports why the input is invalid: %s', (_, input, message) => {
    expect(() => draw('bad', input)).toThrow(message);
  });
});
