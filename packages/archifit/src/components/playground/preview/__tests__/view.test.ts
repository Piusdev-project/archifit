import { READABLE_ZOOM } from '@/utils/playground/layout';

import { rectContains } from '@/utils/playground/geometry';

import { badgeSpot, openingView, roomiestCorner } from '../view';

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

describe('badgeSpot', () => {
  const badge = { width: 120, height: 22 };
  const free = { width: 1000, height: 600 };
  const spot = (x: number, y: number, width: number, height: number) =>
    badgeSpot(badge, { x, y, width, height }, free);

  it('sits below the middle of the box', () => {
    const { x, y } = spot(300, 100, 400, 200);
    expect(x + badge.width / 2).toBe(500);
    expect(y).toBeGreaterThan(300);
  });

  it('sits above the box when there is no room below', () => {
    expect(spot(300, 100, 400, 490).y + badge.height).toBeLessThan(100);
  });

  it.each([
    ['reaches past the top and the bottom', [300, -50, 400, 900]],
    ['is past the left side', [-600, 100, 300, 200]],
    ['is past the right side', [1200, 100, 300, 200]],
    ['is below the canvas', [300, 900, 400, 200]],
    ['is above the canvas', [300, -500, 400, 200]],
  ] as const)('is all in view when the box %s', (_, [x, y, width, height]) => {
    const at = spot(x, y, width, height);
    expect(rectContains({ x: 0, y: 0, ...free }, { ...at, ...badge })).toBe(true);
  });
});
