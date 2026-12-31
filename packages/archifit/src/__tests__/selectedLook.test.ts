// The selected outline is written once, so every part shows the same one.

import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { SELECTED_RING } from '@/components/playground/nodes/partLook';

const NODES = resolve(import.meta.dirname, '../components/playground/nodes');
const sources = readdirSync(NODES, { recursive: true, encoding: 'utf8' })
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => ({ name, text: readFileSync(join(NODES, name), 'utf8') }));
const offenders = (breaks: (text: string) => boolean) =>
  sources.filter(({ text }) => breaks(text)).map(({ name }) => name);

describe('selected look', () => {
  it('is a solid outline', () => {
    expect(SELECTED_RING).not.toMatch(/outline-(dashed|dotted|double|none)/);
    expect(offenders((text) => /outline-(dashed|dotted)/.test(text))).toEqual([]);
  });

  it('comes from SELECTED_RING in every part that reads `selected`', () => {
    const imports = /import \{[^}]*\bSELECTED_RING\b[^}]*\} from '\.\/partLook'/;
    const missing = offenders((text) => /\bselected\b/.test(text) && !imports.test(text));
    expect(missing.filter((name) => name.endsWith('.tsx'))).toEqual([]);
  });

  it('is not copied into another file', () => {
    expect(offenders((text) => text.includes('outline-ring'))).toEqual(['partLook.ts']);
  });
});
