#!/usr/bin/env node
// The command the skill calls. Prints results to stdout as JSON, errors to stderr as one line.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/localized';
import { SNAPSHOT_VERSION } from '@/types/playground';
import {
  buildDrawing,
  drawingWarnings,
  listParts,
  readDirection,
} from '@/utils/playground/mcp/diagram';
import {
  CANVAS_PATH,
  ShareLinkError,
  decodeDiagram,
  shareUrl,
  type Diagram,
  type LinkSource,
} from '@/utils/playground/shareLink';

import { renderPage } from './html/render';
import { findUpdate } from './update';

const SITE = 'https://archifit.io';
declare const VERSION: string;

const USAGE = `Usage:
  archifit parts [domain]              List domains, or the parts and edge kinds of one domain
  archifit draw <input> -o <file.html> [--lang <code>] [--no-footer]
                                       Draw a diagram and print its file path and link
                                       <input> is a JSON file, - for stdin, or an archifit.io link`;

async function read(
  input: string
): Promise<{ title: string; diagram: Diagram; warnings?: string[] }> {
  if (/^https?:/.test(input)) {
    return { title: 'Diagram', diagram: await decodeDiagram(new URL(input).hash) };
  }
  const args = JSON.parse(readFileSync(input === '-' ? 0 : input, 'utf8'));
  const { snapshot } = await buildDrawing(args, readDirection(args, 'RIGHT'));
  const { nodes, edges, frames = [] } = snapshot;
  return {
    title: String(args.title || 'Diagram'),
    diagram: { nodes, edges, frames },
    warnings: drawingWarnings(snapshot),
  };
}

async function draw(input: string, out: string, lang: string, footer: boolean) {
  const { title, diagram, warnings = [] } = await read(input);
  const notes = warnings.length > 0 ? { warnings } : {};
  const locale = LOCALES.find((l) => l === lang.split('-')[0]) ?? DEFAULT_LOCALE;
  const link = (src: LinkSource) => linkOrNothing(diagram, locale, src);
  const reply = await link('reply');

  const html = renderPage(diagram, {
    title,
    lang,
    locale,
    editUrl: await link('html'),
    footerUrl: footer ? ((await link('footer')) ?? SITE) : undefined,
  });
  const file = resolve(out);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  if (reply) return { html: file, ...notes, link: reply };

  const json = `${file.replace(/\.html?$/i, '')}.json`;
  writeFileSync(json, JSON.stringify({ version: SNAPSHOT_VERSION, ...diagram }, null, 2));
  return {
    html: file,
    json,
    note: `Too large for a link. Import the JSON file at ${SITE}${CANVAS_PATH} to edit it.`,
    ...notes,
  };
}

async function linkOrNothing(
  diagram: Diagram,
  locale: Locale,
  src: LinkSource
): Promise<string | undefined> {
  try {
    return await shareUrl(diagram, SITE, locale, src);
  } catch (err) {
    if (err instanceof ShareLinkError && err.problem === 'too-large') return undefined;
    throw err;
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', short: 'o' },
      lang: { type: 'string', default: 'en' },
      'no-footer': { type: 'boolean', default: false },
    },
  });
  const [command, target] = positionals;
  if (command === 'parts') return listParts(target ? { domain: target } : {});
  if (command === 'draw' && target && values.out) {
    const result = await draw(target, values.out, values.lang, !values['no-footer']);
    const update = await findUpdate(VERSION);
    return update ? { ...result, update } : result;
  }
  throw new Error(USAGE);
}

main().then(
  (result) => console.log(JSON.stringify(result)),
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
);
