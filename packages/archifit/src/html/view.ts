// Where the page puts the drawing and the explanation card. No DOM, so it can be tested.

import { rectsIntersect, type Rect } from '@/utils/playground/geometry';
import { READABLE_ZOOM } from '@/utils/playground/layout';

export interface Size {
  width: number;
  height: number;
}

const PADDING = 32;
export const CARD_MARGIN = 16;

// Shows the whole drawing when that is readable, otherwise its start at a readable size.
export function openingView(bounds: Rect, screen: Size): { x: number; y: number; k: number } {
  const fitX = (screen.width - PADDING * 2) / bounds.width;
  const fitY = (screen.height - PADDING * 2) / bounds.height;
  const whole = Math.min(fitX, fitY, 1);
  const k =
    whole >= READABLE_ZOOM ? whole : Math.min(1, Math.max(READABLE_ZOOM, Math.max(fitX, fitY)));
  const place = (start: number, length: number, room: number) =>
    (length * k > room - PADDING * 2 + 0.5 ? PADDING : (room - length * k) / 2) - start * k;
  return {
    x: place(bounds.x, bounds.width, screen.width),
    y: place(bounds.y, bounds.height, screen.height),
    k,
  };
}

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
