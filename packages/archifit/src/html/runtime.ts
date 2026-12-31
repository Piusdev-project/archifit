// Script that runs inside the HTML file: zoom and pan, highlight, selection, and explanation cards.

import { getViewportForBounds, isMacOs } from '@xyflow/system';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, zoomTransform, type D3ZoomEvent } from 'd3-zoom';
import 'd3-transition';

import { attachPicker } from '@/components/playground/preview/picker';
import {
  FIT_PADDING,
  MAX_ZOOM,
  MIN_ZOOM,
  PART_SELECTOR,
  dimmingCss,
  openingView,
  placeCard,
  targetOf,
} from '@/components/playground/preview/view';
import { SWITCH_THEME } from '@/components/playground/preview/viewText';
import { translator } from '@/i18n/localized';
import { sameTarget, type HighlightTarget } from '@/utils/playground/highlight';

import { DATA_ID, type PageData } from './pageData';

// The React Flow default for panOnScrollSpeed.
const PAN_SPEED = 0.5;

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T & HTMLElement>(selector)!;

const data = JSON.parse(document.getElementById(DATA_ID)!.textContent!) as PageData;
const canvas = $('[data-canvas]');
const viewport = $('.react-flow__viewport');
const cardHost = $('[data-card]').firstElementChild as HTMLElement;
const dimming = document.head.appendChild(document.createElement('style'));

// ---- Selection ----

const picker = attachPicker({
  canvas,
  diagram: data.diagram,
  parts: data.parts,
  locale: data.locale,
  onPick: (busy) => {
    selecting = busy;
    if (pinned) showPinned(null);
    hover(null);
  },
});

// ---- Zoom and pan ----

const still = matchMedia('(prefers-reduced-motion: reduce)');
// What a window resize shows again. After the user moves the view, resizes keep that view.
let shown: 'start' | 'whole' | 'moved' = 'start';
const surface = select(canvas);
const zoomer = zoom<HTMLElement, unknown>()
  .scaleExtent([MIN_ZOOM, MAX_ZOOM])
  // Same as React Flow. d3-zoom speeds up every Ctrl + wheel tenfold for pinching, but a mouse wheel
  // outside macOS sends the same key.
  .wheelDelta(({ deltaY, deltaMode, ctrlKey }: WheelEvent) => {
    const step = deltaMode === 1 ? 0.05 : deltaMode ? 1 : 0.002;
    return -deltaY * step * (ctrlKey && isMacOs() ? 10 : 1);
  })
  // Same as the ArchiFit canvas: dragging selects, and the other buttons or Space move the view.
  .filter((e: MouseEvent) => {
    if (e.type === 'wheel') return e.ctrlKey || e.metaKey;
    return e.type !== 'mousedown' || e.button > 0 || picker.panning;
  })
  .on('zoom', ({ transform, sourceEvent }: D3ZoomEvent<HTMLElement, unknown>) => {
    if (sourceEvent) shown = 'moved';
    viewport.style.transform = `translate(${transform.x}px,${transform.y}px) scale(${transform.k})`;
  });
surface.call(zoomer);

// Same as the ArchiFit canvas: scrolling pans, pinching (sent with ctrlKey) and Cmd/Ctrl + scrolling zoom.
canvas.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const speed = (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 20 : 1) * PAN_SPEED;
    // Shift + wheel can arrive as deltaY outside macOS.
    const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY];
    const { k } = zoomTransform(canvas);
    shown = 'moved';
    surface.call(zoomer.translateBy, (-dx * speed) / k, (-dy * speed) / k);
  },
  { passive: false }
);

const screen = () => ({ width: canvas.clientWidth, height: canvas.clientHeight });
const moving = () => surface.transition().duration(still.matches ? 0 : 300);

function fit() {
  const {
    x,
    y,
    zoom: k,
  } = getViewportForBounds(
    data.bounds,
    canvas.clientWidth,
    canvas.clientHeight,
    MIN_ZOOM,
    1,
    FIT_PADDING
  );
  surface.call(zoomer.transform, zoomIdentity.translate(x, y).scale(k));
}

function open() {
  const { x, y, zoom: k } = openingView(data.bounds, screen());
  surface.call(zoomer.transform, zoomIdentity.translate(x, y).scale(k));
}
open();
new ResizeObserver(() => {
  if (shown === 'start') open();
  else if (shown === 'whole') fit();
}).observe(canvas);

document.addEventListener('click', (e) => {
  const action = (e.target as Element).closest<HTMLElement>('[data-zoom]')?.dataset.zoom;
  if (!action) return;
  shown = action === 'fit' ? 'whole' : 'moved';
  if (action === 'fit') fit();
  else moving().call(zoomer.scaleBy, action === 'in' ? 1.2 : 1 / 1.2);
});

// Keeps focus off the zoom buttons, so that a copy after zooming still takes the picked parts.
document.addEventListener('mousedown', (e) => {
  if ((e.target as Element).closest('[data-zoom]')) e.preventDefault();
});

// The browser scrolling on its own to show a focused element would skew coordinates.
canvas.addEventListener('scroll', (e) => (e.target as Element).scrollTo(0, 0), true);

// ---- Highlight ----

let hovered: HighlightTarget | null = null;
let pinned: HighlightTarget | null = null;
// Parts are being selected, so the pointer highlights nothing.
let selecting = false;

function paint() {
  const target = pinned ?? hovered;
  const lit = target && data.lit[target.type][target.id];
  if (!lit) {
    dimming.textContent = '';
    return;
  }
  const [nodeIds, edgeIds] = lit;
  dimming.textContent = dimmingCss({ nodeIds: new Set(nodeIds), edgeIds: new Set(edgeIds) });
}

function hover(next: HighlightTarget | null) {
  const target = selecting ? null : next;
  if (sameTarget(target, hovered)) return;
  hovered = target;
  paint();
}

function pin(target: HighlightTarget | null) {
  selecting = false;
  picker.select(target?.type === 'node' ? [target.id] : []);
  showPinned(target);
}

function showPinned(target: HighlightTarget | null) {
  pinned = target;
  paint();
  for (const el of document.querySelectorAll('[aria-pressed]')) {
    el.setAttribute('aria-pressed', String(!!target && sameTarget(targetOf(el), target)));
  }
  const card =
    target &&
    document.querySelector<HTMLTemplateElement>(
      `template[data-card-for="${CSS.escape(`${target.type}:${target.id}`)}"]`
    );
  cardHost.replaceChildren(
    ...(card ? (card.content.cloneNode(true) as DocumentFragment).firstElementChild!.children : [])
  );
  moveCard();
}

const toggle = (target: HighlightTarget | null) => pin(sameTarget(target, pinned) ? null : target);

for (const area of [canvas, $('[data-legend]')]) {
  area.addEventListener('mouseover', (e) => hover(targetOf(e.target)));
  area.addEventListener('mouseleave', () => hover(null));
  // Ignores focus from a mouse press. Otherwise the highlight stays after the pointer leaves.
  area.addEventListener('focusin', (e) => {
    if ((e.target as Element).matches(':focus-visible')) hover(targetOf(e.target));
  });
  area.addEventListener('focusout', () => hover(null));
  area.addEventListener('click', (e) => toggle(targetOf(e.target)));
}

canvas.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (!(e.target as Element).matches(PART_SELECTOR)) return;
  e.preventDefault();
  toggle(targetOf(e.target));
});

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') pin(null);
});

// ---- Explanation card and theme ----

function center(id: string) {
  shown = 'moved';
  const { x, y, width, height } = [...data.parts.nodes, ...data.parts.holders].find(
    (n) => n.id === id
  )!.rect;
  return moving().call(zoomer.translateTo, x + width / 2, y + height / 2);
}

// Keeps the parts of the pinned one in view.
function moveCard() {
  placeCard(canvas, cardHost, (pinned && data.lit[pinned.type][pinned.id]?.[0]) ?? []);
}

// Brings a keyboard-focused node into view when it is off screen.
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
  center(id).on('end', moveCard);
  pin({ type: 'node', id });
});

// React Flow also keeps its own theme class on its element.
function setTheme(theme: string) {
  document.documentElement.className = theme;
  $('.react-flow').classList.remove('light', 'dark');
  $('.react-flow').classList.add(theme);
  const next = theme === 'dark' ? 'light' : 'dark';
  $('[data-theme-toggle]').setAttribute('aria-label', translator(data.locale)(SWITCH_THEME[next]));
}
setTheme(document.documentElement.className);

$('[data-theme-toggle]').addEventListener('click', () =>
  setTheme(document.documentElement.className === 'dark' ? 'light' : 'dark')
);
