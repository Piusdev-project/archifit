// Checks that every published entry point opens in Node, and that the stylesheet is there.
import { readFileSync } from 'node:fs';

const { exports } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
for (const entry of Object.keys(exports)) {
  const name = `archifit${entry.slice(1)}`;
  if (name.endsWith('.css')) readFileSync(new URL(import.meta.resolve(name)));
  else await import(name);
}
