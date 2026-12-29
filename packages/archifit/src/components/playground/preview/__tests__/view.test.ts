import { READABLE_ZOOM } from '@/utils/playground/layout';

import { openingView, roomiestCorner } from '../view';

const SCREEN = { width: 1400, height: 800 };

describe('openingView', () => {
  it('shows a drawing that is readable as a whole in the middle', () => {
    const bounds = { x: 0, y: 0, width: 1400, height: 400 };
    const { x, zoom } = openingView(bounds, SCREEN);
    expect(zoom).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(x).toBeGreaterThan(0);
    expect(x + bounds.width * zoom).toBeLessThan(SCREEN.width);
  });

  it.each([
    ['tall', { x: 40, y: 90, width: 500, height: 4000 }],
    ['wide', { x: 40, y: 90, width: 9000, height: 500 }],
    ['large', { x: 40, y: 90, width: 9000, height: 4000 }],
  ])('starts at the beginning of a %s drawing at a readable size', (_, bounds) => {
    const { x, y, zoom } = openingView(bounds, SCREEN);
    expect(zoom).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(zoom).toBeLessThanOrEqual(1);
    // The start corner is on screen.
    expect(x + bounds.x * zoom).toBeGreaterThanOrEqual(0);
    expect(y + bounds.y * zoom).toBeGreaterThanOrEqual(0);
    expect(x + bounds.x * zoom).toBeLessThan(SCREEN.width / 2);
    expect(y + bounds.y * zoom).toBeLessThan(SCREEN.height / 2);
  });
});

describe('roomiestCorner', () => {
  const card = { width: 320, height: 500 };
  const at = (x: number, y: number) => ({ x, y, width: 120, height: 50 });

  it('stays at the top right when nothing is covered', () => {
    expect(roomiestCorner(card, SCREEN, [at(100, 100)])).toEqual(['top', 'right']);
  });

  it('moves away from the parts it would cover', () => {
    expect(roomiestCorner(card, SCREEN, [at(1200, 100), at(1200, 700), at(100, 60)])).toEqual([
      'bottom',
      'left',
    ]);
  });
});
