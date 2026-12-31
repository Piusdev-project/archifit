import { READABLE_ZOOM } from '@/utils/playground/layout';

import { rectContains, rectsIntersect, type Rect } from '@/utils/playground/geometry';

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
  const box = { x: 300, y: 200, width: 400, height: 200 };
  const place = (around: Rect, parts: Rect[] = []) => ({
    ...badgeSpot(badge, around, free, parts),
    ...badge,
  });

  it('sits below the middle of the box', () => {
    const { x, y } = place(box);
    expect(x + badge.width / 2).toBe(500);
    expect(y).toBeGreaterThan(400);
  });

  it('sits above the box when there is no room below', () => {
    const { y, height } = place({ ...box, height: 390 });
    expect(y + height).toBeLessThan(200);
  });

  it('sits above the box when parts fill the row below', () => {
    const { y, height } = place(box, [{ x: 0, y: 410, width: 1000, height: 50 }]);
    expect(y + height).toBeLessThan(200);
  });

  it('sits beside the box when parts fill the rows below and above', () => {
    const { x } = place(box, [
      { x: 0, y: 410, width: 1000, height: 50 },
      { x: 0, y: 150, width: 1000, height: 45 },
    ]);
    expect(x).toBeGreaterThan(700);
  });

  it('covers as little as it can when every spot has a part', () => {
    const spot = place(box, [
      { x: 0, y: 0, width: 1000, height: 400 },
      { x: 0, y: 420, width: 1000, height: 180 },
    ]);
    expect(spot.y).toBeGreaterThan(390);
    expect(spot.y).toBeLessThan(420);
  });

  it('keeps its spot beside the box while the view moves, until it would leave the canvas', () => {
    const moved = (dy: number, kept?: number) =>
      badgeSpot(badge, { ...box, y: box.y + dy }, free, [], kept);
    const start = moved(0);
    expect(moved(100, start.spot)).toMatchObject({ spot: start.spot, y: start.y + 100 });
    const next = moved(180, start.spot);
    expect(next.spot).not.toBe(start.spot);
    // Room for the old spot is back, and the badge does not jump back.
    expect(moved(100, next.spot).spot).toBe(next.spot);
  });

  it.each([
    ['reaches past the top and the bottom', { x: 300, y: -50, width: 400, height: 900 }],
    ['is past the left side', { ...box, x: -600 }],
    ['is past the right side', { ...box, x: 1200 }],
    ['is below the canvas', { ...box, y: 900 }],
    ['is above the canvas', { ...box, y: -500 }],
  ])('is all in view when the box %s', (_, around) => {
    expect(rectContains({ x: 0, y: 0, ...free }, place(around))).toBe(true);
  });
});
