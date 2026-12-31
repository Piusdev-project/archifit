// Turns a diagram into one HTML file. Nodes and edges use the same components as the canvas.

import { ConnectionMode, ReactFlow, type Node, type Position } from '@xyflow/react';
import { Maximize, Minus, Moon, Plus, SquarePen, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { ExplanationCard } from '@/components/playground/preview/ExplanationCard';
import { ViewerLegend } from '@/components/playground/preview/ViewerLegend';
import { viewBounds } from '@/components/playground/preview/view';
import {
  FIT_TO_SCREEN,
  OPEN_EXPLANATION,
  SWITCH_THEME,
  ZOOM_IN,
  ZOOM_OUT,
} from '@/components/playground/preview/viewText';
import { EDGE_TYPES, STATIC_NODE_TYPES } from '@/components/playground/staticFlowTypes';
import { translator, type Locale } from '@/i18n/localized';
import { LocaleContext } from '@/i18n/useT';
import type { GraphEdge, GraphNode } from '@/types/playground';
import { usedEdgeKinds } from '@/utils/playground/edges';
import { toReadOnlyFlow } from '@/utils/playground/flow';
import { CAPSULE_HEIGHT, getNodeRect } from '@/utils/playground/geometry';
import { frameTones, type FrameTones } from '@/utils/playground/frameTones';
import { highlightOf, usedNodeKinds, type HighlightTarget } from '@/utils/playground/highlight';
import { pickParts } from '@/utils/playground/selection';
import type { Diagram } from '@/utils/playground/shareLink';

import css from '../../dist/page.css';
import runtime from '../../dist/runtime.js';
import { DATA_ID, type Lit, type PageData } from './pageData';
import { TAB_ICON } from './tabIcon';
import { VENDOR_ICON_CSS } from './vendorIconCss';
import { takeLabels } from './xyflow-shim';

const HANDLE = 9;

// Handles are placed from the inner border corner. Types not listed here have a 1px border.
const BORDER: Record<string, number> = {
  'act-bar': 0,
  'act-control': 0,
  'c4-element': 0,
  'cmp-interface': 0,
  'df-element': 0,
  'fc-step': 0,
  'sm-pseudo': 0,
  'c4-boundary': 2,
  'df-boundary': 2,
};

const NOTICE =
  '<!-- ArchiFit (MIT). Contains code from React Flow (MIT), Tailwind CSS (MIT), Lucide (ISC), D3 (ISC), and html-to-image (MIT). -->';

export interface PageOptions {
  title: string;
  // Language used in the diagram. Fixed text follows locale.
  lang: string;
  locale: Locale;
  // Absent when the diagram is too big to fit in a link.
  editUrl?: string;
  footerUrl?: string;
}

// Pre-fills the sizes and handle positions the browser measures, so edges draw on first render.
function measured(node: Node, source: GraphNode | undefined): Node {
  const { width, height } = source
    ? getNodeRect(source)
    : { width: node.width!, height: node.height! };
  const border =
    node.type === 'domain' && height === CAPSULE_HEIGHT ? 1 : (BORDER[node.type!] ?? 1);
  const half = HANDLE / 2;
  const spots: [string, number, number][] = [
    ['top', width / 2 - half, border - half],
    ['bottom', width / 2 - half, height - border - half],
    ['left', border - half, height / 2 - half],
    ['right', width - border - half, height / 2 - half],
  ];
  return {
    ...node,
    initialWidth: width,
    initialHeight: height,
    handles: spots.flatMap(([id, x, y]) =>
      (['source', 'target'] as const).map((type) => ({
        id,
        type,
        position: id as Position,
        x,
        y,
        width: HANDLE,
        height: HANDLE,
      }))
    ),
  };
}

function drawing(diagram: Diagram, tones: FrameTones, locale: Locale): string {
  const byId = new Map(diagram.nodes.map((n) => [n.id, n]));
  const flow = toReadOnlyFlow(diagram, tones, locale);
  const wrap = (children: ReactNode) =>
    renderToStaticMarkup(<LocaleContext value={locale}>{children}</LocaleContext>);
  takeLabels();
  const html = wrap(
    <ReactFlow
      nodes={flow.nodes.map((n) => measured(n, byId.get(n.id)))}
      edges={flow.edges}
      nodeTypes={STATIC_NODE_TYPES}
      edgeTypes={EDGE_TYPES}
      connectionMode={ConnectionMode.Loose}
      width={1200}
      height={800}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      panOnDrag={[1, 2]}
      proOptions={{ hideAttribution: true }}
    />
  );
  const labels = wrap(
    takeLabels().map((label, i) => (
      <div key={i} className="contents">
        {label}
      </div>
    ))
  );
  const slot = '<div class="react-flow__edgelabel-renderer">';
  if (!html.includes(slot)) throw new Error('No place for edge labels in the rendered diagram.');
  // Server rendering ignores ariaLabelConfig and leaves hints about editing.
  const hint = translator(locale)(OPEN_EXPLANATION);
  return html
    .replace(slot, () => slot + labels)
    .replace(/(<div id="react-flow__(?:node|edge)-desc-1"[^>]*>)[^<]*/g, `$1${hint}`);
}

function pageData(
  nodes: GraphNode[],
  edges: GraphEdge[],
  frames: Diagram['frames'],
  locale: Locale
): PageData {
  const lit = (type: HighlightTarget['type'], ids: string[]): Record<string, Lit> =>
    Object.fromEntries(
      ids.flatMap((id): [string, Lit][] => {
        const found = highlightOf({ type, id } as HighlightTarget, nodes, edges);
        return found ? [[id, [[...found.nodeIds], [...found.edgeIds]]]] : [];
      })
    );
  return {
    bounds: viewBounds({ nodes, edges, frames }),
    diagram: { nodes, edges, frames },
    parts: pickParts(nodes, edges, frames),
    locale,
    lit: {
      node: lit(
        'node',
        nodes.map((n) => n.id)
      ),
      edge: lit(
        'edge',
        edges.map((e) => e.id)
      ),
      'node-kind': lit('node-kind', usedNodeKinds(nodes)),
      'edge-kind': lit('edge-kind', usedEdgeKinds(edges)),
    },
  };
}

// Only the icons this drawing shows, so a page without cloud parts carries none.
const vendorIconCss = (nodes: GraphNode[]) =>
  [...new Set(nodes.map((n) => VENDOR_ICON_CSS[n.data.catalogId]))].join('');

const ICON_BUTTON =
  'inline-flex size-8 items-center justify-center rounded-sm text-muted-foreground hover:bg-muted';
export function renderPage(diagram: Diagram, options: PageOptions): string {
  const { title, lang, locale, editUrl, footerUrl } = options;
  const t = translator(locale);
  const { edges, frames } = diagram;
  // The legend below shows every type in use, so legends placed in the diagram are dropped.
  const nodes = diagram.nodes.filter((n) => n.type !== 'legend');
  const tones = frameTones(nodes, edges, frames);
  const card = (target: HighlightTarget | null) => (
    <ExplanationCard
      target={target}
      nodes={nodes}
      edges={edges}
      tones={tones}
      onPickNode={() => {}}
      onClose={() => {}}
    />
  );
  const targets: HighlightTarget[] = [
    ...nodes.map((n) => ({ type: 'node' as const, id: n.id })),
    ...edges.map((e) => ({ type: 'edge' as const, id: e.id })),
  ];
  // Keeps </script> from cutting it off.
  const data = JSON.stringify(pageData(nodes, edges, frames, locale)).replace(/</g, '\\u003c');

  const page = renderToStaticMarkup(
    <LocaleContext value={locale}>
      <html lang={lang} className="light">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1" />
          <meta
            httpEquiv="Content-Security-Policy"
            content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';img-src data:"
          />
          <meta name="referrer" content="no-referrer" />
          <title>{title}</title>
          <link rel="icon" href={TAB_ICON} />
          <style dangerouslySetInnerHTML={{ __html: css + vendorIconCss(nodes) }} />
          <script
            dangerouslySetInnerHTML={{
              __html:
                "document.documentElement.className=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'",
            }}
          />
        </head>
        <body className="flex h-dvh flex-col overflow-hidden font-sans">
          <header className="flex h-14 shrink-0 items-center gap-3 border-b border-rule bg-card px-4">
            <h1 className="truncate text-[17px] font-bold tracking-[-0.02em]">{title}</h1>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button
                type="button"
                data-theme-toggle
                aria-label={t(SWITCH_THEME.dark)}
                className={ICON_BUTTON}
              >
                <Moon size={16} className="dark:hidden" />
                <Sun size={16} className="hidden dark:block" />
              </button>
              {editUrl && (
                <a
                  href={editUrl}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <SquarePen size={14} aria-hidden />
                  {t({ en: 'Edit in ArchiFit', ko: 'ArchiFit에서 편집' })}
                </a>
              )}
            </div>
          </header>
          <main className="relative flex min-h-0 flex-1 flex-col">
            <div className="relative min-h-0 flex-1">
              <div
                data-canvas
                className="diagram-preview absolute inset-0 overflow-hidden"
                dangerouslySetInnerHTML={{
                  __html: drawing({ nodes, edges, frames }, tones, locale),
                }}
              />
              <div className="absolute bottom-3 left-3 z-10 flex flex-col rounded-sm border border-border bg-card max-md:hidden">
                {(
                  [
                    ['in', Plus, ZOOM_IN],
                    ['out', Minus, ZOOM_OUT],
                    ['fit', Maximize, FIT_TO_SCREEN],
                  ] as const
                ).map(([action, Icon, label]) => (
                  <button
                    key={action}
                    type="button"
                    data-zoom={action}
                    aria-label={t(label)}
                    className={ICON_BUTTON}
                  >
                    <Icon size={14} />
                  </button>
                ))}
              </div>
            </div>
            <ViewerLegend nodes={nodes} edges={edges} toned={tones.byTarget} locale={locale} />
            <div data-card className="contents">
              {card(null)}
            </div>
          </main>
          {footerUrl && (
            <footer className="shrink-0 border-t border-border bg-card px-4 py-1.5 text-right text-xs text-muted-foreground">
              <a href={footerUrl} target="_blank" rel="noopener" className="hover:underline">
                Made with ArchiFit
              </a>
            </footer>
          )}
          {targets.map((target) => (
            <template
              key={`${target.type}:${target.id}`}
              data-card-for={`${target.type}:${target.id}`}
            >
              {card(target)}
            </template>
          ))}
          <script type="application/json" id={DATA_ID} dangerouslySetInnerHTML={{ __html: data }} />
          <script dangerouslySetInnerHTML={{ __html: runtime }} />
        </body>
      </html>
    </LocaleContext>
  );
  return `<!doctype html>\n${NOTICE}\n${page}`;
}
