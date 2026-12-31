// How the read-only views open, zoom, and highlight. The HTML file and the archifit.io shared page
// both use it, and the canvas uses the highlight part.

import type { HighlightTarget, Highlighted } from '@/utils/playground/highlight';
import { FRAME_TITLE_HEIGHT, rectsIntersect, type Rect } from '@/utils/playground/geometry';
import { READABLE_ZOOM } from '@/utils/playground/layout';
import { diagramBounds, type Diagram } from '@/utils/playground/shareLink';

export interface Size {
  width: number;
  height: number;
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 2;
// Room around the drawing when "Fit to screen" shows all of it, as a share of the screen
export const FIT_PADDING = 0.06;

const PADDING = 32;
const CARD_MARGIN = 16;

// ---- Zoom ----

// The part of the canvas a view shows, including the name above the topmost frame
export function viewBounds(diagram: Diagram): Rect {
  const { x, y, width, height } = diagramBounds(diagram);
  return { x, y: y - FRAME_TITLE_HEIGHT, width, height: height + FRAME_TITLE_HEIGHT };
}

// Shows the whole drawing when that is readable, otherwise its start at a readable size.
export function openingView(bounds: Rect, screen: Size): { x: number; y: number; zoom: number } {
  const fitX = (screen.width - PADDING * 2) / bounds.width;
  const fitY = (screen.height - PADDING * 2) / bounds.height;
  const whole = Math.min(fitX, fitY, 1);
  const zoom =
    whole >= READABLE_ZOOM ? whole : Math.min(1, Math.max(READABLE_ZOOM, Math.max(fitX, fitY)));
  const place = (start: number, length: number, room: number) =>
    (length * zoom > room - PADDING * 2 + 0.5 ? PADDING : (room - length * zoom) / 2) -
    start * zoom;
  return {
    x: place(bounds.x, bounds.width, screen.width),
    y: place(bounds.y, bounds.height, screen.height),
    zoom,
  };
}

// ---- Highlight ----

// Parts and lines, the elements that take keyboard focus
export const PART_SELECTOR = '.react-flow__node,.react-flow__edge';

// They lie behind other parts, so pointing at them highlights nothing and they never dim.
const BACKDROP = ['frame', 'legend', 'seq-fragment']
  .map((type) => `.react-flow__node-${type}`)
  .join(',');

export function targetOf(el: EventTarget | null): HighlightTarget | null {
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
  const item = el.closest(PART_SELECTOR);
  const id = item?.getAttribute('data-id');
  if (!item || !id || item.matches(BACKDROP)) return null;
  return { type: item.matches('.react-flow__edge') ? 'edge' : 'node', id };
}

const attr = (name: string, ids: Iterable<string>) =>
  [...ids].map((id) => `[${name}="${CSS.escape(id)}"]`).join(',');

/** Style sheet that dims everything but the given parts */
export function dimmingCss({ nodeIds, edgeIds }: Highlighted): string {
  const off = (name: string) => (edgeIds.size > 0 ? `:not(${attr(name, edgeIds)})` : '');
  const dimmed =
    `.react-flow__node:not(${BACKDROP},${attr('data-id', nodeIds)}),` +
    `.react-flow__edge${off('data-id')},[data-edge-id]${off('data-edge-id')}` +
    '{opacity:.18;transition-delay:80ms}';
  const bold = [...edgeIds].map(
    (id) => `.react-flow__edge[data-id="${CSS.escape(id)}"] .react-flow__edge-path`
  );
  return dimmed + (bold.length > 0 ? `${bold.join(',')}{stroke-width:3px!important}` : '');
}

// ---- Badge of the box around picked parts ----

const BADGE_GAP = 5;
const BADGE_MARGIN = 8;
// Keeps the badge off the zoom buttons in the bottom left corner.
const ZOOM_BUTTONS = 56;

// Below the box, or above when there is no room below. When neither has room it moves over the box,
// so all of the badge stays in the free part of the canvas.
export function badgeSpot(badge: Size, box: Rect, free: Size): { x: number; y: number } {
  const within = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
  const lowest = free.height - BADGE_MARGIN - badge.height;
  const below = box.y + box.height + BADGE_GAP;
  const above = box.y - BADGE_GAP - badge.height;
  return {
    x: within(
      box.x + (box.width - badge.width) / 2,
      ZOOM_BUTTONS,
      free.width - BADGE_MARGIN - badge.width
    ),
    y: within(below > lowest && above >= BADGE_MARGIN ? above : below, BADGE_MARGIN, lowest),
  };
}

// ---- Explanation card ----

export type Corner = ['top' | 'bottom', 'right' | 'left'];

const CORNERS: Corner[] = [
  ['top', 'right'],
  ['bottom', 'right'],
  ['top', 'left'],
  ['bottom', 'left'],
];

// The corner where the card covers the fewest boxes. Boxes are relative to the screen.
export function roomiestCorner(card: Size, screen: Size, boxes: ReadonlyArray<Rect>): Corner {
  const covered = ([v, h]: Corner) => {
    const spot = {
      x: h === 'left' ? CARD_MARGIN : screen.width - card.width - CARD_MARGIN,
      y: v === 'top' ? CARD_MARGIN : screen.height - card.height - CARD_MARGIN,
      ...card,
    };
    return boxes.filter((box) => rectsIntersect(spot, box)).length;
  };
  return CORNERS.reduce((best, corner) => (covered(corner) < covered(best) ? corner : best));
}

/**
 * Moves the explanation card to the corner where it hides the fewest of the given nodes. On a phone
 * it stays below. `place` is the outer element of ExplanationCard.
 */
export function placeCard(canvas: HTMLElement, place: HTMLElement, nodeIds: Iterable<string>) {
  place.removeAttribute('style');
  const card = place.firstElementChild;
  if (!card || !matchMedia('(min-width: 48rem)').matches) return;
  const area = canvas.getBoundingClientRect();
  const boxes = [...nodeIds].map((id) => {
    const { left, top, width, height } = canvas
      .querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)!
      .getBoundingClientRect();
    return { x: left - area.left, y: top - area.top, width, height };
  });
  const { width, height } = card.getBoundingClientRect();
  const [v, h] = roomiestCorner({ width, height }, area, boxes);
  // Measured from the canvas, since the place also spans the legend.
  if (v === 'bottom') place.style.top = `${area.height - height - CARD_MARGIN}px`;
  if (h === 'left') Object.assign(place.style, { left: `${CARD_MARGIN}px`, right: 'auto' });
}
