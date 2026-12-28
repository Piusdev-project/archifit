// Fails when public text is not in English. AGENTS.md lists the rule and its exceptions.
//
//   node scripts/check-english.mjs                  tracked files
//   node scripts/check-english.mjs --commits A..B   commit messages in a range
//   node scripts/check-english.mjs --env NAME...    text in environment variables

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const OTHER_SCRIPT = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

// Built from src, which is checked.
const GENERATED = new Set(['plugins/archifit/skills/archifit/scripts/archifit.mjs']);
const KOREAN_README = /(^|\/)README\.ko\.md$/;

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/;
// The product's Korean UI text: the string right after a `ko:` key.
const KO_VALUE = /\bko:\s*('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)/g;

const blank = (text) => text.replace(/[^\n]/g, ' ');

/** Returns the 1-based line numbers that break the rule. */
export function violations(path, text) {
  if (GENERATED.has(path) || KOREAN_README.test(path)) return [];
  let rest = text;
  if (/\.mdx?$/.test(path)) {
    const front = text.match(FRONTMATTER)?.[0] ?? '';
    if (/^lang:\s*["']?ko["']?\s*$/m.test(front)) return [];
    rest = blank(front) + text.slice(front.length);
  } else if (/\.(ts|tsx|js|mjs)$/.test(path)) {
    rest = text.replace(KO_VALUE, blank);
  }
  return rest.split('\n').flatMap((line, i) => (OTHER_SCRIPT.test(line) ? [i + 1] : []));
}

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function checkFiles() {
  return git('ls-files', '-z')
    .split('\0')
    .filter(Boolean)
    .flatMap((path) => {
      const names = OTHER_SCRIPT.test(path) ? [`${path}: file name`] : [];
      const text = readFileSync(path, 'utf8');
      if (text.includes('\0')) return names;
      return [...names, ...violations(path, text).map((line) => `${path}:${line}`)];
    });
}

function checkCommits(range) {
  return git('log', '--format=%h%x00%B%x01', range)
    .split('\x01')
    .map((entry) => entry.trim().split('\0'))
    .flatMap(([hash, body]) => (body && OTHER_SCRIPT.test(body) ? [`commit ${hash}`] : []));
}

const checkEnv = (names) => names.filter((name) => OTHER_SCRIPT.test(process.env[name] ?? ''));

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [mode, ...args] = process.argv.slice(2);
  const found =
    mode === '--commits' ? checkCommits(args[0]) : mode === '--env' ? checkEnv(args) : checkFiles();
  if (found.length > 0) {
    console.error(`Write this in English (see AGENTS.md):\n${found.join('\n')}`);
    process.exitCode = 1;
  }
}
