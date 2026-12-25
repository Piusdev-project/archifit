// 배포되는 번들을 그대로 실행해 본다. 먼저 pnpm build 가 필요하다.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { decodeDiagram } from '@/utils/playground/shareLink';

const CLI = resolve(import.meta.dirname, '../../../../../skills/archifit/scripts/archifit.mjs');
const dir = mkdtempSync(join(tmpdir(), 'archifit-'));

const run = (args: string[], input?: object) =>
  JSON.parse(
    execFileSync('node', [CLI, ...args], {
      input: JSON.stringify(input ?? {}),
      encoding: 'utf8',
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

describe('archifit 명령', () => {
  it('그림을 HTML 로 쓰고 같은 그림의 링크를 낸다', async () => {
    const { result, html } = draw('small', SMALL, '--lang', 'ko');
    expect(result.link).toMatch(/^https:\/\/archifit\.io\/ko\/open\?src=reply#v=1&d=/);
    expect(html).toContain('ArchiFit에서 편집');
    expect(html).toContain('/ko/open?src=html#');
    expect(html).toContain('/ko/open?src=footer#');
    const drawn = await decodeDiagram(new URL(result.link).hash);
    expect(drawn.nodes).toHaveLength(SMALL.nodes.length);
    expect(html.match(/<g [^>]*class="react-flow__edge /g)).toHaveLength(SMALL.edges.length);
  });

  it('그림 속 글자를 HTML 로 해석하지 않는다', () => {
    const { html } = draw('escape', SMALL);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>title');
  });

  it('준비되지 않은 언어는 고정 문구만 영어로 쓴다', () => {
    const { result, html } = draw('ja', SMALL, '--lang', 'ja', '--no-footer');
    expect(html).toContain('<html lang="ja"');
    expect(html).toContain('Edit in ArchiFit');
    expect(html).not.toContain('Made with ArchiFit');
    expect(result.link).toContain('archifit.io/open?');
  });

  it('링크를 다시 HTML 로 그린다', () => {
    const { result } = draw('origin', SMALL);
    const again = run(['draw', result.link, '-o', join(dir, 'again.html')]);
    expect(again.link).toBe(result.link);
  });

  it('링크에 담지 못하는 그림은 JSON 파일을 남기고 편집 버튼을 뺀다', () => {
    const nodes = Array.from({ length: 400 }, (_, i) => ({
      id: `n${i}`,
      part: 'langgraph:llm-call',
      label: String(Math.sin(i)),
      description: [1, 2, 3, 4].map((k) => Math.cos(i * k + k)).join(' '),
    }));
    const { result, html } = draw('large', { nodes });
    expect(result.link).toBeUndefined();
    expect(existsSync(result.json)).toBe(true);
    expect(html).not.toContain('Edit in ArchiFit');
  });

  it.each([
    ['모르는 부품', { nodes: [{ id: 'a', part: 'nope' }] }, /nope/],
    ['빈 그림', { nodes: [] }, /nodes is empty/],
  ])('잘못된 입력의 이유를 알린다: %s', (_, input, message) => {
    expect(() => draw('bad', input)).toThrow(message);
  });
});
