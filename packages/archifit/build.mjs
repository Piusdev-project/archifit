// Builds the single-file generator the skill uses. It bundles everything, so node alone runs it.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

import { build } from 'esbuild';

process.chdir(import.meta.dirname);
await import('./vendor-icons/generate.mjs');
const OUT = resolve(
  process.argv[2] ?? '../../plugins/archifit/skills/archifit/scripts/archifit.mjs'
);
const require = createRequire(import.meta.url);

execFileSync(
  'node_modules/.bin/tailwindcss',
  ['-i', 'src/html/page.css', '-o', 'dist/page.css', '--minify'],
  { stdio: ['ignore', 'ignore', 'inherit'] }
);
const common = { bundle: true, minify: true, legalComments: 'none', metafile: true };
const runtime = await build({
  ...common,
  entryPoints: ['src/html/runtime.ts'],
  outfile: 'dist/runtime.js',
  format: 'iife',
  target: 'es2022',
});
const cli = await build({
  ...common,
  entryPoints: ['src/cli.ts'],
  outfile: OUT,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  jsx: 'automatic',
  define: {
    'process.env.NODE_ENV': '"production"',
    VERSION: JSON.stringify(require('./package.json').version),
  },
  banner: {
    js: "import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);",
  },
  plugins: [
    {
      name: 'archifit',
      setup(b) {
        const original = join(
          dirname(require.resolve('@xyflow/react/package.json')),
          'dist/esm/index.mjs'
        );
        b.onResolve({ filter: /^xyflow-original$/ }, () => ({ path: original }));
        b.onResolve({ filter: /^@xyflow\/react$/ }, () => ({
          path: resolve('src/html/xyflow-shim.ts'),
        }));
        b.onLoad({ filter: /\/dist\/(page\.css|runtime\.js)$/ }, ({ path }) => ({
          contents: readFileSync(path, 'utf8'),
          loader: 'text',
        }));
      },
    },
  ],
});

// Collects the licenses of the bundled packages.
const roots = new Set(
  [...Object.keys(runtime.metafile.inputs), ...Object.keys(cli.metafile.inputs)].flatMap(
    (file) => file.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/) ?? []
  )
);
roots.add(dirname(require.resolve('tailwindcss/package.json')));
writeNotices([...roots]);
if (process.argv[2] === undefined)
  await writeSkillGuide('../../plugins/archifit/skills/archifit/SKILL.md');

// Rewrites the marked regions of SKILL.md from the same data that listParts returns.
async function writeSkillGuide(file) {
  const { outputFiles } = await build({
    stdin: {
      contents: `export * from './mcp/guide'; export * from './mcp/inputSchema'; export { VISIBLE_DOMAINS } from './catalog';`,
      resolveDir: 'src/utils/playground',
    },
    bundle: true,
    format: 'esm',
    write: false,
  });
  const source = `data:text/javascript,${encodeURIComponent(outputFiles[0].text)}`;
  const { VISIBLE_DOMAINS, WHEN_NOTHING_FITS, KEEP_IT_READABLE, DIRECTIONS, FRAMES } = await import(
    source
  );
  const oneOf = (values) =>
    new Intl.ListFormat('en', { type: 'disjunction' }).format(values.map((v) => `\`${v}\``));
  const rows = new Map();
  for (const { id, question } of VISIBLE_DOMAINS) {
    rows.set(question, [...(rows.get(question) ?? []), `\`${id}\``]);
  }
  const bullets = (rules) => rules.map((rule) => `- ${rule}`);
  const regions = {
    domains: [
      '| Question | Domain |',
      '|---|---|',
      ...[...rows].map(([question, ids]) => `| ${question} | ${ids.join(', ')} |`),
    ],
    'input-values': bullets([
      `\`direction\` is ${oneOf(DIRECTIONS)}. It defaults to \`RIGHT\`.`,
      `Frame \`color\` is ${oneOf(FRAMES.items.properties.color.enum)}.`,
    ]),
    'when-nothing-fits': bullets(WHEN_NOTHING_FITS),
    'keep-it-readable': bullets(KEEP_IT_READABLE),
  };
  let text = readFileSync(file, 'utf8');
  for (const [name, lines] of Object.entries(regions)) {
    const region = new RegExp(`(<!-- begin:${name} [^\n]*-->\n)[^]*?(<!-- end:${name} -->)`);
    if (!region.test(text)) throw new Error(`SKILL.md has no ${name} markers`);
    text = text.replace(region, (_, begin, end) => `${begin}${lines.join('\n')}\n${end}`);
  }
  writeFileSync(file, text);
}

function writeNotices(dirs) {
  const entries = new Map();
  for (const dir of dirs) {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const text = ['LICENSE', 'LICENSE.md', 'license', 'LICENSE.txt', 'license.md']
      .map((name) => {
        try {
          return readFileSync(join(dir, name), 'utf8').trim();
        } catch {
          return undefined;
        }
      })
      .find(Boolean);
    if (!text) throw new Error(`No license file: ${pkg.name}`);
    const repo = typeof pkg.repository === 'string' ? pkg.repository : (pkg.repository?.url ?? '');
    entries.set(pkg.name, `## ${pkg.name} ${pkg.version} (${pkg.license})\n\n${repo}\n\n${text}`);
  }
  const body = [...entries].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, text]) => text);
  writeFileSync(
    join(dirname(OUT), 'THIRD_PARTY_NOTICES.md'),
    [
      '# Third-party notices\n\n`archifit.mjs` bundles the packages below, unmodified. Their source code is at the repository listed under each name.',
      ...body,
      readFileSync('vendor-icons/NOTICE.md', 'utf8').trim().replace(/^#/gm, '##'),
    ].join('\n\n') + '\n'
  );
}
