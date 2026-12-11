// Keyboard mapping tests. src/input.js only needs an EventTarget, which Node
// provides, so these run without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../../src/input.js';

/** Minimal stand-in for a KeyboardEvent (Node has Event but not KeyboardEvent). */
function key(type, code, repeat = false) {
  return Object.assign(new Event(type, { cancelable: true }), { code, repeat });
}

function setup() {
  const target = new EventTarget();
  const input = createInput(target);
  const down = (code, repeat) => { const e = key('keydown', code, repeat); target.dispatchEvent(e); return e; };
  const up = (code) => { const e = key('keyup', code); target.dispatchEvent(e); return e; };
  return { target, input, down, up };
}

test('arrows and WASD map to directions', () => {
  const pairs = [['ArrowUp', 'up'], ['KeyW', 'up'], ['ArrowDown', 'down'], ['KeyS', 'down'],
    ['ArrowLeft', 'left'], ['KeyA', 'left'], ['ArrowRight', 'right'], ['KeyD', 'right']];
  for (const [code, dir] of pairs) {
    const { input, down, up } = setup();
    down(code);
    assert.equal(input.read()[dir], true, code);
    up(code);
    assert.equal(input.read()[dir], false, code);
  }
});

test('F1: releasing one of two keys for the same direction keeps that direction held', () => {
  const { input, down, up } = setup();
  down('KeyA');
  down('ArrowLeft');
  up('KeyA');
  assert.equal(input.read().left, true);
  up('ArrowLeft');
  assert.equal(input.read().left, false);
});

test('Enter and Space give an edge-triggered start that is consumed by read()', () => {
  for (const code of ['Enter', 'Space', 'NumpadEnter']) {
    const { input, down } = setup();
    down(code);
    assert.equal(input.read().start, true, code);
    assert.equal(input.read().start, false, `${code} must fire once per press`);
  }
});

test('auto-repeated start keys are ignored', () => {
  const { input, down } = setup();
  down('Enter', true);
  assert.equal(input.read().start, false);
});

test('arrow keys and Space prevent the default page scroll; letters do not', () => {
  const { down } = setup();
  for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']) {
    assert.equal(down(code).defaultPrevented, true, code);
  }
  assert.equal(down('KeyW').defaultPrevented, false);
});

test('window blur releases every held key', () => {
  const { target, input, down } = setup();
  down('KeyD');
  down('ArrowUp');
  target.dispatchEvent(new Event('blur'));
  const state = input.read();
  assert.equal(state.right, false);
  assert.equal(state.up, false);
});

test('dispose() stops listening', () => {
  const { input, down } = setup();
  input.dispose();
  down('KeyD');
  assert.equal(input.read().right, false);
});

test('(v2) M gives an edge-triggered mute and calls onMute once per press', () => {
  const target = new EventTarget();
  let calls = 0;
  const input = createInput(target, { onMute: () => calls++ });
  target.dispatchEvent(key('keydown', 'KeyM'));
  assert.equal(calls, 1);
  assert.equal(input.read().mute, true);
  assert.equal(input.read().mute, false);
  target.dispatchEvent(key('keydown', 'KeyM', true)); // auto-repeat
  assert.equal(calls, 1);
  target.dispatchEvent(key('keyup', 'KeyM'));
  target.dispatchEvent(key('keydown', 'KeyM'));
  assert.equal(calls, 2);
});
