// HTML 파일 안에서 도는 스크립트. 확대와 이동, 강조, 설명 카드를 맡는다.

import { getViewportForBounds } from '@xyflow/system';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type D3ZoomEvent } from 'd3-zoom';
import 'd3-transition';

import type { HighlightTarget } from '@/utils/playground/highlight';

import { DATA_ID, type PageData } from './pageData';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T & HTMLElement>(selector)!;

const data = JSON.parse(document.getElementById(DATA_ID)!.textContent!) as PageData;
const canvas = $('[data-canvas]');
const viewport = $('.react-flow__viewport');
const cardHost = $('[data-card]').firstElementChild as HTMLElement;
const dimming = document.head.appendChild(document.createElement('style'));

// ---- 확대와 이동 ----

const still = matchMedia('(prefers-reduced-motion: reduce)');
// 사용자가 움직인 뒤에는 창 크기가 바뀌어도 보던 자리를 지킨다.
let moved = false;
const surface = select(canvas);
const zoomer = zoom<HTMLElement, unknown>()
  .scaleExtent([MIN_ZOOM, MAX_ZOOM])
  .on('zoom', ({ transform, sourceEvent }: D3ZoomEvent<HTMLElement, unknown>) => {
    if (sourceEvent) moved = true;
    viewport.style.transform = `translate(${transform.x}px,${transform.y}px) scale(${transform.k})`;
  });
surface.call(zoomer);

const moving = () => surface.transition().duration(still.matches ? 0 : 300);

function fit() {
  const {
    x,
    y,
    zoom: k,
  } = getViewportForBounds(data.bounds, canvas.clientWidth, canvas.clientHeight, MIN_ZOOM, 1, 0.06);
  surface.call(zoomer.transform, zoomIdentity.translate(x, y).scale(k));
}
fit();
new ResizeObserver(() => moved || fit()).observe(canvas);

document.addEventListener('click', (e) => {
  const action = (e.target as Element).closest<HTMLElement>('[data-zoom]')?.dataset.zoom;
  if (!action) return;
  moved = action !== 'fit';
  if (action === 'fit') fit();
  else moving().call(zoomer.scaleBy, action === 'in' ? 1.2 : 1 / 1.2);
});

// 초점을 받은 요소를 보이려고 브라우저가 스스로 스크롤하면 좌표가 어긋난다.
canvas.addEventListener('scroll', (e) => (e.target as Element).scrollTo(0, 0), true);

// ---- 강조 ----

const BACKDROP = '.react-flow__node-frame,.react-flow__node-seq-fragment';

let hovered: HighlightTarget | null = null;
let pinned: HighlightTarget | null = null;

const same = (a: HighlightTarget | null, b: HighlightTarget | null) =>
  a?.type === b?.type && a?.id === b?.id;

function targetOf(el: EventTarget | null): HighlightTarget | null {
  if (!(el instanceof Element)) return null;
  const legend = el.closest<HTMLElement>('[data-legend-edge],[data-legend-node]');
  if (legend) {
    const { legendEdge, legendNode } = legend.dataset;
    return (
      legendEdge ? { type: 'edge-kind', id: legendEdge } : { type: 'node-kind', id: legendNode }
    ) as HighlightTarget;
  }
  const label = el.closest<HTMLElement>('[data-edge-id]');
  if (label) return { type: 'edge', id: label.dataset.edgeId! };
  const item = el.closest('.react-flow__node,.react-flow__edge');
  if (!item || item.matches(BACKDROP)) return null;
  return {
    type: item.matches('.react-flow__edge') ? 'edge' : 'node',
    id: item.getAttribute('data-id')!,
  };
}

const attr = (name: string, ids: string[]) =>
  ids.map((id) => `[${name}="${CSS.escape(id)}"]`).join(',');

function paint() {
  const target = pinned ?? hovered;
  const lit = target && data.lit[target.type][target.id];
  if (!lit) {
    dimming.textContent = '';
    return;
  }
  const [nodeIds, edgeIds] = lit;
  const off = (name: string) => (edgeIds.length > 0 ? `:not(${attr(name, edgeIds)})` : '');
  dimming.textContent =
    `.react-flow__node:not(${BACKDROP},${attr('data-id', nodeIds)}),` +
    `.react-flow__edge${off('data-id')},[data-edge-id]${off('data-edge-id')}` +
    '{opacity:.18;transition-delay:80ms}' +
    edgeIds
      .map((id) => `.react-flow__edge[data-id="${CSS.escape(id)}"] .react-flow__edge-path`)
      .join(',') +
    (edgeIds.length > 0 ? '{stroke-width:3px!important}' : '');
}

function hover(target: HighlightTarget | null) {
  if (same(target, hovered)) return;
  hovered = target;
  paint();
}

function pin(target: HighlightTarget | null) {
  pinned = target;
  paint();
  for (const el of document.querySelectorAll('[aria-pressed]')) {
    el.setAttribute('aria-pressed', String(!!target && same(targetOf(el), target)));
  }
  const card =
    target &&
    document.querySelector<HTMLTemplateElement>(
      `template[data-card-for="${CSS.escape(`${target.type}:${target.id}`)}"]`
    );
  cardHost.replaceChildren(
    ...(card ? (card.content.cloneNode(true) as DocumentFragment).firstElementChild!.children : [])
  );
}

const toggle = (target: HighlightTarget | null) => pin(same(target, pinned) ? null : target);

for (const area of [canvas, $('[data-legend]')]) {
  area.addEventListener('mouseover', (e) => hover(targetOf(e.target)));
  area.addEventListener('mouseleave', () => hover(null));
  // 마우스로 눌러 생긴 초점은 보지 않는다. 손을 떼고 나가도 강조가 남기 때문이다.
  area.addEventListener('focusin', (e) => {
    if ((e.target as Element).matches(':focus-visible')) hover(targetOf(e.target));
  });
  area.addEventListener('focusout', () => hover(null));
  area.addEventListener('click', (e) => toggle(targetOf(e.target)));
}

canvas.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (!(e.target as Element).matches('.react-flow__node,.react-flow__edge')) return;
  e.preventDefault();
  toggle(targetOf(e.target));
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') pin(null);
});

// ---- 설명 카드와 테마 ----

function center(id: string) {
  moved = true;
  moving().call(zoomer.translateTo, ...data.centers[id]);
}

// 키보드로 옮겨 간 노드가 화면 밖이면 데려온다.
canvas.addEventListener('focusin', (e) => {
  const el = e.target as HTMLElement;
  if (!el.matches('.react-flow__node:focus-visible')) return;
  const box = el.getBoundingClientRect();
  const area = canvas.getBoundingClientRect();
  if (
    box.left < area.left ||
    box.right > area.right ||
    box.top < area.top ||
    box.bottom > area.bottom
  ) {
    center(el.dataset.id!);
  }
});

cardHost.addEventListener('click', (e) => {
  const el = e.target as Element;
  if (el.closest('[data-close-card]')) pin(null);
  const id = el.closest<HTMLElement>('[data-pick-node]')?.dataset.pickNode;
  if (!id) return;
  center(id);
  pin({ type: 'node', id });
});

// React Flow 도 자기 요소에 테마 class 를 따로 갖는다.
function setTheme(theme: string) {
  document.documentElement.className = theme;
  $('.react-flow').classList.remove('light', 'dark');
  $('.react-flow').classList.add(theme);
}
setTheme(document.documentElement.className);

$('[data-theme-toggle]').addEventListener('click', () =>
  setTheme(document.documentElement.className === 'dark' ? 'light' : 'dark')
);
