import { existsSync, mkdtempSync, readFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { PRIVACY, REQUESTS } from '@/about';
import { INSTALL, NODE_VERSION } from '@/install';
import { findUpdate } from '@/update';
import { VISIBLE_DOMAINS } from '@/utils/playground/catalog';

const DAY = 86_400_000;
const answer = (version: string) => vi.fn(async () => Response.json({ version }));

describe('update check', () => {
  let stamp: string;
  beforeEach(() => {
    stamp = join(mkdtempSync(join(tmpdir(), 'archifit-')), 'cache/checked');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([
    ['0.2.9', '0.2.10', true],
    ['0.2.9', '1.0.0', true],
    ['0.2.9', '0.2.9', false],
    ['0.2.10', '0.2.9', false],
  ])('installed %s, published %s: reports an update = %s', async (installed, latest, expected) => {
    vi.stubGlobal('fetch', answer(latest));
    expect(await findUpdate(installed, stamp)).toEqual(
      expected ? { installed, latest } : undefined
    );
  });

  it('asks at most once a day', async () => {
    const fetch = answer('9.0.0');
    vi.stubGlobal('fetch', fetch);
    await findUpdate('0.1.0', stamp);
    expect(await findUpdate('0.1.0', stamp)).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);

    const yesterday = new Date(Date.now() - DAY - 1000);
    utimesSync(stamp, yesterday, yesterday);
    expect(await findUpdate('0.1.0', stamp)).toBeDefined();
  });

  it('stays silent when the check fails, and waits a day before the next one', async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    vi.stubGlobal('fetch', fetch);
    expect(await findUpdate('0.1.0', stamp)).toBeUndefined();
    expect(await findUpdate('0.1.0', stamp)).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('makes no request and writes no file when turned off', async () => {
    const fetch = answer('9.0.0');
    vi.stubGlobal('fetch', fetch);
    vi.stubEnv('ARCHIFIT_NO_UPDATE_CHECK', '1');
    expect(await findUpdate('0.1.0', stamp)).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    expect(existsSync(stamp)).toBe(false);
  });
});

const root = resolve(import.meta.dirname, '../../../..');
const read = (file: string) => readFileSync(join(root, file), 'utf8');

// Installed copies compare their own version with the one in the root plugin.json.
it('gives the package, both plugins, and the update check the same version', () => {
  const [npm, claude, codex, updateCheck] = [
    'packages/archifit/package.json',
    'plugins/archifit/.claude-plugin/plugin.json',
    'plugins/archifit/.codex-plugin/plugin.json',
    '.claude-plugin/plugin.json',
  ].map((file) => JSON.parse(read(file)).version);
  expect([claude, codex, updateCheck]).toEqual([npm, npm, npm]);
});

it.each(['README.md', 'README.ko.md'])('%s shows the install commands of install.ts', (file) => {
  for (const { commands } of INSTALL) expect(read(file)).toContain(commands.join('\n'));
});

it.each([
  ['README.md', 'en', [...REQUESTS, ...PRIVACY]],
  ['README.ko.md', 'ko', [...REQUESTS, ...PRIVACY]],
  ['plugins/archifit/README.md', 'en', [...REQUESTS, ...PRIVACY]],
  ['packages/archifit/README.md', 'en', PRIVACY],
] as const)('%s says what about.ts says', (file, locale, facts) => {
  const text = read(file).replaceAll('`', '');
  for (const fact of facts) expect(text).toContain(fact[locale]);
});

it('gives Codex the example requests of about.ts', () => {
  const { defaultPrompt } = JSON.parse(
    read('plugins/archifit/.codex-plugin/plugin.json')
  ).interface;
  expect(defaultPrompt).toEqual(REQUESTS.map((request) => request.en));
});

it.each(['README.md', 'README.ko.md', 'plugins/archifit/README.md'])(
  '%s names every kind of diagram',
  (file) => {
    const text = read(file).toLowerCase();
    for (const { label } of VISIBLE_DOMAINS) {
      expect(text).toContain(label.replace(/^UML |^.* [/·] /, '').toLowerCase());
    }
  }
);

it.each([
  'README.md',
  'README.ko.md',
  'packages/archifit/README.md',
  'plugins/archifit/README.md',
  'plugins/archifit/skills/archifit/SKILL.md',
])('%s asks for the Node.js version that the package needs', (file) => {
  expect(JSON.parse(read('packages/archifit/package.json')).engines.node).toBe(`>=${NODE_VERSION}`);
  expect(read(file)).toContain(`Node.js ${NODE_VERSION}`);
});
