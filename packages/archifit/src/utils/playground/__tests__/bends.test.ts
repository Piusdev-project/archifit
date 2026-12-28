import { Position } from '@xyflow/system';

import type { EdgeRoute } from '@/types/playground';

import { canMoveSegment, cornersOf, followNodes, moveSegment, runsAlong } from '../bends';
import { edgePath } from '../edgePath';

type P = { x: number; y: number };
const pts = (...list: [number, number][]): P[] => list.map(([x, y]) => ({ x, y }));

const straight = pts([0, 0], [300, 0]);
const step = pts([0, 0], [150, 0], [150, 100], [300, 100]);
const corner = pts([0, 0], [200, 0], [200, 150]);
const around = pts([0, 0], [40, 0], [40, 200], [-400, 200], [-400, 80], [-300, 80]);

const squareAndAttached = (before: P[], after: P[]) => {
  expect(after[0]).toEqual(before[0]);
  expect(after.at(-1)).toEqual(before.at(-1));
  const axes = after.slice(1).map((p, i) => {
    expect(p.x === after[i]!.x || p.y === after[i]!.y).toBe(true);
    return runsAlong(after[i]!, p);
  });
  axes.slice(1).forEach((axis, i) => expect(axis).not.toBe(axes[i]));
};

describe('moveSegment', () => {
  it('turns a straight line into a U shape', () => {
    const bent = moveSegment(straight, 0, 80);
    expect(bent).toHaveLength(6);
    squareAndAttached(straight, bent);
    expect(bent[2]!.y).toBe(80);
    expect(bent[3]!.y).toBe(80);
  });

  it('moves only the dragged segment of a bent line', () => {
    expect(moveSegment(around, 2, 260)).toEqual(
      pts([0, 0], [40, 0], [40, 260], [-400, 260], [-400, 80], [-300, 80])
    );
    expect(moveSegment(step, 1, 90)).toEqual(pts([0, 0], [90, 0], [90, 100], [300, 100]));
  });

  it.each([
    ['straight', straight],
    ['step', step],
    ['corner', corner],
    ['around', around],
  ])('keeps the ends and right angles wherever a segment goes: %s', (_, points) => {
    for (let i = 0; i < points.length - 1; i++) {
      for (const at of [-500, -37, 10, 63, 500]) {
        squareAndAttached(points, moveSegment(points, i, at));
      }
    }
  });

  it('does not push a segment into the node it leaves', () => {
    const [, first] = moveSegment(step, 1, -200);
    expect(first!.x).toBeGreaterThan(0);
    const [, , last] = moveSegment(step, 1, 900);
    expect(last!.x).toBeLessThan(300);
  });

  it('becomes straight again when dragged back near the ends', () => {
    const bent = moveSegment(straight, 0, 80);
    expect(moveSegment(bent, 2, 4, 6)).toEqual(straight);
  });

  it('leaves a piece too short for two stubs alone', () => {
    expect(canMoveSegment(pts([0, 0], [30, 0]), 0)).toBe(false);
    expect(canMoveSegment(around, 2)).toBe(true);
  });
});

describe('followNodes', () => {
  const route = (points: P[]): EdgeRoute => ({
    points,
    source: { x: -100, y: -20 },
    target: { x: 300, y: -20 },
    bent: true,
  });
  const go = (points: P[], s: P, t: P) => {
    const r = route(points);
    return followNodes(
      r,
      { x: r.source.x + s.x, y: r.source.y + s.y },
      { x: r.target.x + t.x, y: r.target.y + t.y }
    );
  };
  const stay = { x: 0, y: 0 };

  it('moves as a whole when both nodes move together', () => {
    const by = { x: 70, y: -30 };
    for (const points of [step, corner, around]) {
      expect(go(points, by, by)).toEqual(points.map((p) => ({ x: p.x + by.x, y: p.y + by.y })));
    }
  });

  it('stretches a U shape and keeps its depth when one node moves', () => {
    const bent = moveSegment(straight, 0, 80);
    const moved = go(bent, stay, { x: -120, y: 0 })!;
    expect(moved.at(-1)).toEqual({ x: 180, y: 0 });
    expect(moved[2]!.y).toBe(80);
    expect(moved[4]!.x - moved[5]!.x).toBe(bent[4]!.x - bent[5]!.x);
  });

  it('keeps right angles and both ends attached', () => {
    const by = { x: 25, y: 35 };
    for (const points of [step, corner, around]) {
      const end = points.at(-1)!;
      const moved = go(points, stay, by)!;
      squareAndAttached([points[0]!, { x: end.x + by.x, y: end.y + by.y }], moved);
    }
  });

  it('gives up when the nodes swap sides', () => {
    expect(go(step, stay, { x: -400, y: 0 })).toBeNull();
  });

  it('refuses points that are not right angled', () => {
    expect(go(pts([0, 0], [10, 0], [20, 0]), stay, stay)).toBeNull();
  });
});

describe('cornersOf', () => {
  const ends = { sourceX: 0, sourceY: 0, targetX: 300, targetY: 100, self: false };
  const shape = (over: object) =>
    edgePath({
      ...ends,
      sourcePosition: Position.Right,
      targetPosition: Position.Left,
      route: null,
      ...over,
    });

  it('reads the corners of every kind of path', () => {
    expect(shape({}).points).toEqual(step);
    expect(shape({ targetY: 0 }).points).toEqual(straight);
    expect(shape({ route: { points: around }, targetX: -300, targetY: 80 }).points).toEqual(around);
    const detour = shape({ targetPosition: Position.Right }).points;
    expect(detour).toHaveLength(4);
    squareAndAttached(pts([0, 0], [300, 100]), detour);
  });

  it('keeps the label of a bent line off its corners', () => {
    const bent = pts([0, 0], [40, 0], [40, 200], [200, 200], [200, 100], [300, 100]);
    const { labelX, labelY } = shape({ route: { points: bent, bent: true } });
    expect({ x: labelX, y: labelY }).toEqual({ x: 40, y: 100 });
  });

  it('treats a step nobody can see as a straight line', () => {
    expect(shape({ targetY: 0.5 }).points).toEqual(pts([0, 0], [300, 0.5]));
  });

  it('finds nothing in an empty path', () => {
    expect(cornersOf('')).toEqual([]);
  });
});
