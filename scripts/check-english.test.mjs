import assert from 'node:assert/strict';
import { test } from 'node:test';

import { violations } from './check-english.mjs';

// Written as an escape so that this file passes its own check.
const KO = '\uD55C\uAE00';

test('flags comments, strings, and prose', () => {
  assert.deepEqual(violations('a.ts', `const a = 1;\n// ${KO}`), [2]);
  assert.deepEqual(violations('a.ts', `const label = '${KO}';`), [1]);
  assert.deepEqual(violations('docs/guide.md', `# Guide\n\n${KO}`), [3]);
  assert.deepEqual(violations('.github/workflows/ci.yml', `# ${KO}`), [1]);
});

test('allows only the value of a ko key in code', () => {
  assert.deepEqual(violations('a.ts', `const l = { en: 'It', ko: '${KO}' };`), []);
  assert.deepEqual(violations('a.ts', `const l = {\n  ko:\n    '${KO}',\n};`), []);
  assert.deepEqual(violations('a.ts', `const l = { ko: '${KO}' }; // ${KO}`), [1]);
});

test('allows Korean Markdown that says so', () => {
  assert.deepEqual(violations('README.ko.md', KO), []);
  assert.deepEqual(violations('docs/guide.md', `---\nlang: ko\n---\n\n${KO}`), []);
  assert.deepEqual(violations('SKILL.md', `---\ndescription: ${KO}\n---\n\n${KO}`), [5]);
});
