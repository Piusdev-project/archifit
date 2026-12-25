// Checks that every published entry point opens in Node.
import { readFileSync } from 'node:fs';

const { exports } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
for (const entry of Object.keys(exports)) await import(`archifit${entry.slice(1)}`);
