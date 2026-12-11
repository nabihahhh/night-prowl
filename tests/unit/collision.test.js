import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clamp, rectsOverlap, rectInside, clampRectInside, expandRect } from '../../src/collision.js';

const r = (x, y, w, h) => ({ x, y, w, h });

test('clamp keeps values inside [min, max]', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(42, 0, 10), 10);
});

test('rectsOverlap detects overlap', () => {
  assert.equal(rectsOverlap(r(0, 0, 10, 10), r(5, 5, 10, 10)), true);
  assert.equal(rectsOverlap(r(5, 5, 10, 10), r(0, 0, 10, 10)), true);
  // One rect fully inside the other.
  assert.equal(rectsOverlap(r(0, 0, 20, 20), r(5, 5, 2, 2)), true);
});

test('rectsOverlap returns false for separate rects', () => {
  assert.equal(rectsOverlap(r(0, 0, 10, 10), r(20, 0, 10, 10)), false);
  assert.equal(rectsOverlap(r(0, 0, 10, 10), r(0, 20, 10, 10)), false);
});

test('rects that only touch along an edge do not overlap', () => {
  assert.equal(rectsOverlap(r(0, 0, 10, 10), r(10, 0, 10, 10)), false);
  assert.equal(rectsOverlap(r(0, 0, 10, 10), r(0, 10, 10, 10)), false);
});

test('rectInside checks full containment', () => {
  const bounds = r(0, 16, 320, 224);
  assert.equal(rectInside(r(0, 16, 16, 16), bounds), true);
  assert.equal(rectInside(r(304, 224, 16, 16), bounds), true);
  assert.equal(rectInside(r(-1, 20, 16, 16), bounds), false);
  assert.equal(rectInside(r(10, 15, 16, 16), bounds), false);
  assert.equal(rectInside(r(305, 20, 16, 16), bounds), false);
});

test('clampRectInside pulls a rect back inside the bounds', () => {
  const bounds = r(0, 16, 320, 224);
  assert.deepEqual(clampRectInside(r(-50, -50, 16, 16), bounds), { x: 0, y: 16 });
  assert.deepEqual(clampRectInside(r(400, 400, 16, 16), bounds), { x: 304, y: 224 });
  assert.deepEqual(clampRectInside(r(100, 100, 16, 16), bounds), { x: 100, y: 100 });
});

test('clampRectInside does not modify its input', () => {
  const rect = r(-5, -5, 16, 16);
  clampRectInside(rect, r(0, 0, 100, 100));
  assert.deepEqual(rect, r(-5, -5, 16, 16));
});

test('expandRect grows a rect on every side', () => {
  assert.deepEqual(expandRect(r(10, 10, 4, 4), 2), r(8, 8, 8, 8));
});
