// 게시할 진입점이 모두 Node 에서 열리는지 확인한다.
import { readFileSync } from 'node:fs';

const { exports } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));
for (const entry of Object.keys(exports)) await import(`archifit${entry.slice(1)}`);
