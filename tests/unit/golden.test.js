// v2 (M7): darkness flag, vanishing items, the Golden Fish and the win.
// AC 40 (flag), 41 (logic side), 42, 43, 44, 45, 46, 47 (logic + glyphs), 48; amended 15, 16.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../src/config.js';
import { centerDistance, rectsOverlap, rectInside } from '../../src/collision.js';
import { FONT } from '../../src/sprites.js';
import {
  createGame, startGame, update, setLevel, scoreForLevel, spawnGoldenFish, itemCapFor, formatTime,
} from '../../src/game.js';

const DT = CONFIG.DT;
const NONE = {};
const G = CONFIG.GOLDEN;
const V = CONFIG.VANISH;
const S = CONFIG.ITEM_SIZE;
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const frames = (sec) => Math.round(sec / DT);
const centre = (r) => [r.x + r.w / 2, r.y + r.h / 2];
const speedOf = (o) => Math.hypot(o.vx, o.vy);

function playing(seed = 42, startLevel = 1) {
  return startGame(createGame(seed, { startLevel }));
}
function shield(s) {
  s.player.invuln = 1e9;
  return s;
}
function run(s, n, input = NONE) {
  for (let i = 0; i < n; i++) update(s, input, DT);
  return s;
}
function view(s) {
  const { rng, ...rest } = s; // eslint-disable-line no-unused-vars
  return JSON.parse(JSON.stringify(rest));
}
/** Park every dog in a far corner, heading into it, so it cannot reach the cat for a while. */
function parkDogs(s) {
  const A = CONFIG.PLAY_AREA;
  for (const d of s.dogs) Object.assign(d, { x: A.x, y: A.y + A.h - 16, vx: -1, vy: 1, turnTimer: 1e9 });
}
/** Level 10 game with the Golden Fish already on screen. */
function withGolden(seed = 42) {
  const s = shield(playing(seed, 10));
  run(s, frames(G.SPAWN_DELAY));
  assert.ok(s.goldenFish, 'golden fish should be on screen');
  return s;
}

/** Input that steers the cat's centre towards a point. */
function steer(s, [tx, ty]) {
  const [px, py] = centre(s.player);
  return { left: tx < px - 1, right: tx > px + 1, up: ty < py - 1, down: ty > py + 1 };
}
/** Greedy collector: the Golden Fish when there is one, else the nearest item. */
function greedy(s) {
  if (s.goldenFish) return steer(s, centre(s.goldenFish));
  const [px, py] = centre(s.player);
  const target = s.items.map(centre).sort((a, b) => Math.hypot(a[0] - px, a[1] - py) - Math.hypot(b[0] - px, b[1] - py))[0];
  return target ? steer(s, target) : NONE;
}

describe('darkness flag (AC 40, 41)', () => {
  test('false below level 9, true from 9', () => {
    for (let level = 1; level <= 10; level++) assert.equal(playing(1, level).darkness, level >= 9, `start level ${level}`);
    const s = shield(playing());
    for (let level = 2; level <= 10; level++) {
      s.score = scoreForLevel(level);
      update(s, NONE, DT);
      assert.equal(s.darkness, level >= 9, `level ${level}`);
    }
  });

  test('darkness is only a flag: a level 9 run is identical with darkness forced off', () => {
    const a = shield(playing(9, 9));
    const b = shield(playing(9, 9));
    for (let i = 0; i < 1500; i++) {
      b.darkness = false; // as if darkness were not there at all
      const input = { right: i % 120 < 60, left: i % 120 >= 60, down: i % 90 < 45, up: i % 90 >= 45 };
      update(a, input, DT);
      update(b, input, DT);
    }
    assert.deepEqual({ ...view(a), darkness: null }, { ...view(b), darkness: null });
  });
});

describe('vanishing items (AC 42; amended 15, 16)', () => {
  test('below level 10: cap 3, ttl null, v1 points, items never expire', () => {
    const s = shield(playing(4, 9));
    parkDogs(s);
    assert.equal(itemCapFor(9), 3);
    assert.equal(s.items.length, 3);
    for (const it of s.items) assert.equal(it.ttl, null);
    const before = JSON.stringify(s.items);
    run(s, 600);
    assert.equal(JSON.stringify(s.items), before, 'no item expired in 10 s');
    const p = s.player;
    s.items[0] = { type: 'fish', x: p.x + 2, y: p.y + 2, w: S, h: S, ttl: null };
    const score = s.score;
    update(s, NONE, DT);
    assert.equal(s.score - score, 10);
  });

  test('a level 10 round starts with 2 items, each ttl 4.0', () => {
    const s = playing(4, 10);
    assert.equal(itemCapFor(10), 2);
    assert.equal(s.items.length, 2);
    for (const it of s.items) assert.equal(it.ttl, V.ITEM_TTL);
  });

  test('entering level 10 gives items on screen a fresh 4.0 s; 3 items stay until fewer than 2 remain', () => {
    const s = shield(playing(4));
    parkDogs(s);
    s.score = scoreForLevel(10);
    update(s, NONE, DT);
    assert.equal(s.level, 10);
    assert.equal(s.items.length, 3, 'nothing is removed when the cap drops');
    for (const it of s.items) assert.equal(it.ttl, V.ITEM_TTL);
    // They all expire together after 4.0 s and are replaced by 2 new ones.
    run(s, frames(V.ITEM_TTL) - 1);
    assert.equal(s.items.length, 3);
    update(s, NONE, DT);
    assert.equal(s.items.length, 2);
    for (const it of s.items) assert.equal(it.ttl, V.ITEM_TTL);
  });

  test('an item lives exactly 4.0 s (240 steps), then is replaced in the same update', () => {
    const s = shield(playing(4, 10));
    parkDogs(s);
    const first = s.items[0];
    for (let i = 1; i < 240; i++) {
      update(s, NONE, DT);
      assert.ok(s.items.includes(first), `step ${i}`);
      assert.ok(close(first.ttl, V.ITEM_TTL - i * DT, 1e-9));
    }
    update(s, NONE, DT);
    assert.ok(!s.items.includes(first), 'gone after 240 steps');
    assert.equal(s.items.length, 2, 'replaced in the same update');
    for (const it of s.items) {
      assert.ok(!rectsOverlap(it, s.player));
      assert.ok(it.ttl > 0);
    }
  });

  test('collecting at level 10 gives fish +20 and yarn +50, then refills to 2', () => {
    for (const [type, pts] of [['fish', 20], ['yarn', 50]]) {
      const s = shield(playing(4, 10));
      parkDogs(s);
      const p = s.player;
      s.items[0] = { type, x: p.x + 2, y: p.y + 2, w: S, h: S, ttl: 3 };
      const score = s.score;
      update(s, NONE, DT);
      assert.equal(s.score - score, pts, type);
      assert.equal(s.items.length, 2);
      assert.ok(s.events.includes(type));
    }
  });
});

describe('Golden Fish spawn (AC 43)', () => {
  test('never at levels 1-9, and mode never becomes win there', () => {
    for (let level = 1; level <= 9; level++) {
      const s = shield(playing(level, level));
      for (let i = 0; i < 600; i++) {
        update(s, greedy(s), DT);
        if (s.level >= 10) break;
        assert.equal(s.goldenFish, null, `level ${s.level}`);
        assert.equal(s.goldenTimer, null);
        assert.notEqual(s.mode, 'win');
      }
    }
  });

  test('appears 2.0 s (120 steps) after level 10 begins, alone, >= 96 px from the cat, not on a dog', () => {
    for (let seed = 0; seed < 100; seed++) {
      const s = shield(playing(seed));
      s.score = scoreForLevel(10);
      update(s, NONE, DT); // level 10 begins in this update
      assert.equal(s.goldenTimer, G.SPAWN_DELAY);
      for (let i = 1; i < 120; i++) {
        update(s, NONE, DT);
        assert.equal(s.goldenFish, null, `seed ${seed} step ${i}`);
      }
      update(s, NONE, DT); // step 120 = 2.0 s
      const fish = s.goldenFish;
      assert.ok(fish, `seed ${seed}: should appear at step 120`);
      assert.equal(s.goldenTimer, null);
      // Spawn rule, checked against the cat and dogs before this step's movement
      // moved them, so allow for one step of travel (cat 1.5 px, fish 1.2 px).
      assert.ok(rectInside(fish, CONFIG.PLAY_AREA));
      assert.ok(centerDistance(fish, s.player) >= G.SPAWN_MIN_DIST - 3, `seed ${seed}`);
      // Only ever one: a few more seconds never adds another or replaces it without a hit.
      const kept = fish;
      run(s, 120);
      assert.ok(s.goldenFish === kept || s.mode !== 'playing');
    }
  });

  test('spawnGoldenFish obeys the rules wherever the cat is (200 seeds x 5 spots)', () => {
    const A = CONFIG.PLAY_AREA;
    const spots = [[0, A.y], [304, A.y], [0, 224], [304, 224], [152, 120]];
    for (let seed = 0; seed < 200; seed++) {
      for (const [x, y] of spots) {
        const s = playing(seed, 10);
        Object.assign(s.player, { x, y });
        const fish = spawnGoldenFish(s);
        assert.ok(rectInside(fish, A));
        assert.ok(centerDistance(fish, s.player) >= G.SPAWN_MIN_DIST, `seed ${seed}`);
        for (const d of s.dogs) assert.ok(!rectsOverlap(fish, d), `seed ${seed}`);
        assert.deepEqual([fish.w, fish.h], [G.SIZE, G.SIZE]);
      }
    }
  });

  test('a ?level=10 round starts the 2 s countdown too', () => {
    const s = shield(playing(3, 10));
    assert.equal(s.goldenTimer, G.SPAWN_DELAY);
    run(s, 119);
    assert.equal(s.goldenFish, null);
    update(s, NONE, DT);
    assert.ok(s.goldenFish);
  });
});

describe('Golden Fish movement (AC 44)', () => {
  test('wanders at 30 px/s when the cat is far; flees at 72 px/s within 80 px, away from the cat +/- 45 deg', () => {
    const s = withGolden(5);
    parkDogs(s);
    const fish = s.goldenFish;
    // Far: cat in one corner, fish in the middle.
    Object.assign(s.player, { x: 0, y: 224 });
    Object.assign(fish, { x: 200, y: 100 });
    update(s, NONE, DT);
    assert.equal(fish.mode, 'wander');
    assert.ok(close(speedOf(fish), G.WANDER_SPEED, 1e-9));
    // Near: cat 40 px to the left of the fish, nobody at a wall.
    for (let i = 0; i < 300; i++) {
      Object.assign(fish, { x: 160, y: 120 });
      Object.assign(s.player, { x: 122, y: 118 });
      update(s, NONE, DT);
      assert.equal(fish.mode, 'flee');
      assert.ok(close(speedOf(fish), G.FLEE_SPEED, 1e-9), `speed ${speedOf(fish)}`);
      const [fx, fy] = [160 + 6, 120 + 6];
      const [cx, cy] = centre(s.player);
      const away = Math.atan2(fy - cy, fx - cx);
      let diff = Math.abs(Math.atan2(fish.vy, fish.vx) - away);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      assert.ok(diff <= (G.JINK_DEG * Math.PI) / 180 + 1e-9, `jink ${(diff * 180) / Math.PI}`);
    }
  });

  test('the jink is re-rolled every 0.6-1.2 s', () => {
    const s = withGolden(6);
    parkDogs(s);
    const fish = s.goldenFish;
    const changes = [];
    let last = fish.jink;
    for (let i = 0; i < 1200; i++) {
      update(s, NONE, DT);
      if (fish.jink !== last) {
        changes.push(i);
        last = fish.jink;
      }
    }
    for (let k = 1; k < changes.length; k++) {
      const gap = (changes[k] - changes[k - 1]) * DT;
      assert.ok(gap >= G.JINK_MIN - DT && gap <= G.JINK_MAX + DT, `gap ${gap}`);
    }
    assert.ok(changes.length >= 15);
  });

  test('stays inside, never exceeds 72 px/s, and slides along walls (stops only in corners)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = withGolden(seed);
      let slid = 0;
      for (let i = 0; i < 3000; i++) {
        s.player.invuln = 1e9;
        update(s, greedy(s), DT);
        if (s.mode !== 'playing') break;
        const fish = s.goldenFish;
        if (!fish) continue;
        assert.ok(rectInside(fish, CONFIG.PLAY_AREA), `seed ${seed} step ${i}`);
        const v = speedOf(fish);
        assert.ok(v <= G.FLEE_SPEED + 1e-9, `seed ${seed}: speed ${v}`);
        const A = CONFIG.PLAY_AREA;
        const atX = fish.x === A.x || fish.x === A.x + A.w - fish.w;
        const atY = fish.y === A.y || fish.y === A.y + A.h - fish.h;
        if ((atX || atY) && !(atX && atY)) {
          // On one wall: it is moving (sliding), at its full mode speed.
          if (v > 0) slid++;
          assert.ok(v > 0, `seed ${seed} step ${i}: stopped on a wall, not in a corner`);
        }
      }
      assert.ok(slid > 0 || s.mode === 'win', `seed ${seed}: never touched a wall`);
    }
  });

  test('cornered: blocked on both axes it stops for that step', () => {
    const s = withGolden(5);
    parkDogs(s);
    const A = CONFIG.PLAY_AREA;
    const fish = s.goldenFish;
    Object.assign(fish, { x: A.x + A.w - fish.w, y: A.y + A.h - fish.h, jink: 0 });
    Object.assign(s.player, { x: A.x + A.w - 16 - 40, y: A.y + A.h - 16 - 40 }); // up-left of it
    update(s, NONE, DT);
    assert.equal(fish.mode, 'flee');
    assert.equal(speedOf(fish), 0);
    assert.deepEqual([fish.x, fish.y], [A.x + A.w - fish.w, A.y + A.h - fish.h]);
  });
});

describe('catch and win (AC 45, 47)', () => {
  test('full-box overlap: +250, mode win, win event, everything stops', () => {
    const s = withGolden(7);
    parkDogs(s);
    const fish = s.goldenFish;
    Object.assign(fish, { x: s.player.x + 10, y: s.player.y + 10 }); // overlaps the 16x16 box only at its edge
    const score = s.score;
    update(s, NONE, DT);
    assert.equal(s.mode, 'win');
    assert.equal(s.score - score, G.POINTS);
    assert.deepEqual(s.events, ['win']);
    const frozen = { ...view(s), events: [] };
    run(s, 120, { right: true, down: true });
    assert.deepEqual(view(s), frozen);
  });

  test('a catch and a dog hit on the same frame: win, no life lost', () => {
    const s = shield(playing(7, 10));
    run(s, frames(G.SPAWN_DELAY));
    s.player.invuln = 0;
    const p = s.player;
    Object.assign(s.goldenFish, { x: p.x + 2, y: p.y + 2 });
    Object.assign(s.dogs[1], { x: p.x, y: p.y });
    const lives = s.lives;
    update(s, NONE, DT);
    assert.equal(s.mode, 'win');
    assert.equal(s.lives, lives);
    assert.ok(!s.events.includes('hit'));
  });

  test('restart from the win screen: same reset as after game over', () => {
    const s = withGolden(7);
    Object.assign(s.goldenFish, { x: s.player.x, y: s.player.y });
    update(s, NONE, DT);
    assert.equal(s.mode, 'win');
    update(s, { start: true }, DT);
    assert.equal(s.mode, 'playing');
    assert.deepEqual(s.events, ['start']);
    assert.equal(s.goldenFish, null);
    // createGame(seed) without a start level -> level 1 round
    const t = withGolden(8);
    t.startLevel = 1;
    Object.assign(t.goldenFish, { x: t.player.x, y: t.player.y });
    update(t, NONE, DT);
    update(t, { start: true }, DT);
    assert.deepEqual([t.mode, t.score, t.lives, t.level, t.dogs.length, t.items.length], ['playing', 0, 3, 1, 1, 3]);
    assert.equal(t.goldenTimer, null);
    assert.equal(t.darkness, false);
  });

  test('formatTime gives m:ss', () => {
    assert.equal(formatTime(0), '0:00');
    assert.equal(formatTime(9.99), '0:09');
    assert.equal(formatTime(192.4), '3:12');
    assert.equal(formatTime(600), '10:00');
  });

  test('every character of the win and title texts has a glyph (AC 47, 57)', () => {
    const texts = [
      'YOU WIN!', 'FINAL SCORE 1234567890', 'LIVES LEFT 3    TIME 3:12', 'PRESS ENTER OR SPACE TO PLAY AGAIN',
      'ARROWS / WASD TO MOVE    M: SOUND', 'CATCH THE GOLDEN FISH AT LEVEL 10', 'COLLECT FISH AND YARN. AVOID THE DOGS!',
    ];
    for (const text of texts) for (const ch of text) assert.ok(FONT[ch], `'${ch}' in "${text}"`);
  });
});

describe('hit while chasing (AC 46)', () => {
  test('a hit costs exactly 1 life and the Golden Fish respawns at a valid spot in the same update', () => {
    for (let seed = 0; seed < 50; seed++) {
      const s = shield(playing(seed, 10));
      run(s, frames(G.SPAWN_DELAY));
      s.player.invuln = 0;
      const old = { ...s.goldenFish };
      Object.assign(s.dogs[0], { x: s.player.x, y: s.player.y });
      update(s, NONE, DT);
      assert.equal(s.lives, 2, `seed ${seed}`);
      assert.ok(s.events.includes('hit'));
      const fish = s.goldenFish;
      assert.ok(fish);
      assert.ok(fish.x !== old.x || fish.y !== old.y, 'moved to a new spot');
      assert.ok(centerDistance(fish, s.player) >= G.SPAWN_MIN_DIST, `seed ${seed}`);
      for (const d of s.dogs) assert.ok(!rectsOverlap(fish, d));
    }
  });

  test('if the hit takes the last life it is game over, not a win', () => {
    const s = shield(playing(3, 10));
    run(s, frames(G.SPAWN_DELAY));
    s.lives = 1;
    s.player.invuln = 0;
    Object.assign(s.dogs[0], { x: s.player.x, y: s.player.y });
    update(s, NONE, DT);
    assert.equal(s.mode, 'gameover');
    assert.equal(s.lives, 0);
    assert.deepEqual(s.events, ['hit', 'gameover']);
  });

  test('setLevel(10) mid-round also starts the countdown', () => {
    const s = shield(playing(2));
    setLevel(s, 10);
    assert.equal(s.goldenTimer, G.SPAWN_DELAY);
    assert.equal(s.darkness, true);
  });
});

describe('determinism to a win (AC 48)', () => {
  /** Shielded greedy run from level 1; returns everything that must repeat. */
  function trace(seed) {
    const s = shield(playing(seed));
    const phases = [];
    const ttls = [];
    const golden = [];
    const events = [];
    for (let i = 0; i < 60 * 400 && s.mode === 'playing'; i++) {
      update(s, greedy(s), DT);
      if (s.dogs[0].sprint) phases.push(s.dogs[0].sprint.phase[0]);
      ttls.push(s.items.map((it) => it.ttl));
      if (s.goldenFish) golden.push([s.goldenFish.x, s.goldenFish.y]);
      if (s.events.length) events.push([i, ...s.events]);
    }
    return { mode: s.mode, score: s.score, time: s.time, phases: phases.join(''), ttls, golden, events };
  }

  test('two greedy runs with the same seed win with identical traces', () => {
    const a = trace(42);
    const b = trace(42);
    assert.equal(a.mode, 'win', `greedy run ended in ${a.mode}`);
    assert.ok(a.golden.length > 0);
    assert.ok(a.events.some((e) => e.includes('win')));
    assert.deepEqual(a, b);
  });
});
