import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../src/rng.js';

function take(rng, n) {
  return Array.from({ length: n }, () => rng.next());
}

test('same seed gives the same sequence', () => {
  assert.deepEqual(take(createRng(42), 100), take(createRng(42), 100));
});

test('different seeds give different sequences', () => {
  assert.notDeepEqual(take(createRng(1), 20), take(createRng(2), 20));
});

test('seed is normalised to an unsigned 32-bit integer', () => {
  assert.equal(createRng(42).seed, 42);
  assert.equal(createRng(-1).seed, 4294967295);
  assert.equal(createRng(undefined).seed, 0);
});

test('next() stays in [0, 1)', () => {
  const rng = createRng(7);
  for (let i = 0; i < 10000; i++) {
    const v = rng.next();
    assert.ok(v >= 0 && v < 1, `value out of range: ${v}`);
  }
});

test('range(a, b) stays in [a, b)', () => {
  const rng = createRng(123);
  for (let i = 0; i < 10000; i++) {
    const v = rng.range(-5, 5);
    assert.ok(v >= -5 && v < 5, `value out of range: ${v}`);
  }
});

test('int(a, b) is an integer in [a, b] and hits both ends', () => {
  const rng = createRng(99);
  const seen = new Set();
  for (let i = 0; i < 10000; i++) {
    const v = rng.int(1, 6);
    assert.ok(Number.isInteger(v) && v >= 1 && v <= 6, `value out of range: ${v}`);
    seen.add(v);
  }
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6]);
});

test('next() is roughly uniform', () => {
  const rng = createRng(2024);
  const buckets = new Array(10).fill(0);
  const n = 100000;
  for (let i = 0; i < n; i++) buckets[Math.floor(rng.next() * 10)]++;
  for (const count of buckets) {
    assert.ok(Math.abs(count - n / 10) < n / 100, `bucket count ${count} too far from ${n / 10}`);
  }
});
