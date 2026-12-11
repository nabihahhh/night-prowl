// v2 (M6): pace, twist framework, banners, sprinter, 4th dog and game events.
// AC 34-39, 56 (game-side parts) and 57 (banner glyphs).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../src/config.js';
import { centerDistance, rectInside } from '../../src/collision.js';
import { FONT } from '../../src/sprites.js';
import {
  createGame, startGame, update, setLevel, levelFor, dogCountFor, dogSpeedFor, twistsFor, bannerFor, scoreForLevel,
} from '../../src/game.js';

const DT = CONFIG.DT;
const NONE = {};
const SP = CONFIG.SPRINTER;
const speedOf = (d) => Math.hypot(d.vx, d.vy);
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const frames = (seconds) => Math.round(seconds / DT);

function playing(seed = 42, startLevel = 1) {
  return startGame(createGame(seed, { startLevel }));
}

/** Cat that dogs cannot hurt (for tests that are not about hits). */
function shield(s) {
  s.player.invuln = 1e9;
  return s;
}

function run(s, n, input = NONE) {
  for (let i = 0; i < n; i++) update(s, input, DT);
  return s;
}

function onEdge(dog) {
  const A = CONFIG.PLAY_AREA;
  return dog.x === A.x || dog.y === A.y || dog.x + dog.w === A.x + A.w || dog.y + dog.h === A.y + A.h;
}

/** Bring a playing game to `level` through the score, as real play would. */
function reach(s, level) {
  s.score = scoreForLevel(level);
  update(s, NONE, DT);
  return s;
}

/**
 * Run and record the sprinter's phase on every step as [phase, frames] runs.
 * The cat stays idle and shielded.
 */
function phaseRuns(s, steps) {
  const runs = [];
  for (let i = 0; i < steps; i++) {
    update(s, NONE, DT);
    const phase = s.dogs[0].sprint.phase;
    if (runs.length && runs[runs.length - 1][0] === phase) runs[runs.length - 1][1]++;
    else runs.push([phase, 1]);
  }
  return runs;
}

describe('pace (AC 34)', () => {
  test('LEVEL_POINTS is 75 and the boundaries are exact', () => {
    assert.equal(CONFIG.LEVEL_POINTS, 75);
    const cases = [[0, 1], [74, 1], [75, 2], [149, 2], [150, 3], [674, 9], [675, 10], [10000, 10]];
    for (const [score, level] of cases) assert.equal(levelFor(score), level, `score ${score}`);
  });

  test('scoreForLevel(n) = 75 * (n - 1) and is the first score of that level', () => {
    for (let n = 1; n <= 10; n++) {
      assert.equal(scoreForLevel(n), 75 * (n - 1));
      assert.equal(levelFor(scoreForLevel(n)), n);
      if (n > 1) assert.equal(levelFor(scoreForLevel(n) - 1), n - 1);
    }
  });
});

describe('4th dog (AC 35)', () => {
  test('dog count is 1,1,2,2,2,3,3,4,4,4 for levels 1-10', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(dogCountFor), [1, 1, 2, 2, 2, 3, 3, 4, 4, 4]);
  });

  test('reaching level 8 adds exactly one dog, on an edge, at least 64 px from the cat (100 seeds)', () => {
    const A = CONFIG.PLAY_AREA;
    for (let seed = 0; seed < 100; seed++) {
      const s = shield(playing(seed));
      reach(s, 7);
      assert.equal(s.dogs.length, 3);
      // Put the cat somewhere different each time, including near the walls.
      s.player.x = (seed * 37) % (A.w - 16);
      s.player.y = A.y + ((seed * 53) % (A.h - 16));
      reach(s, 8);
      assert.equal(s.dogs.length, 4, `seed ${seed}`);
      const fourth = s.dogs[3];
      assert.ok(onEdge(fourth), `seed ${seed}`);
      assert.ok(centerDistance(fourth, s.player) >= CONFIG.DOG_SPAWN_MIN_DIST, `seed ${seed}`);
      assert.ok(close(speedOf(fourth), dogSpeedFor(8)));
      assert.equal(fourth.sprint, null);
    }
  });
});

describe('twistsFor (AC 36)', () => {
  test('flags switch on at 7, 8, 9, 10, 10 and accumulate', () => {
    const keys = ['sprinter', 'fourthDog', 'darkness', 'vanishing', 'golden'];
    const on = { sprinter: 7, fourthDog: 8, darkness: 9, vanishing: 10, golden: 10 };
    for (let level = 1; level <= 10; level++) {
      const t = twistsFor(level);
      assert.deepEqual(Object.keys(t).sort(), [...keys].sort());
      for (const k of keys) assert.equal(t[k], level >= on[k], `level ${level} ${k}`);
    }
    assert.ok(Object.values(twistsFor(10)).every(Boolean));
    assert.ok(Object.values(twistsFor(6)).every((v) => !v));
  });

  test('the 4th-dog flag matches the dog count table', () => {
    for (let level = 1; level <= 10; level++) assert.equal(twistsFor(level).fourthDog, dogCountFor(level) === 4);
  });
});

describe('banners (AC 37, 57)', () => {
  const TEXTS = {
    7: 'LEVEL 7: WATCH OUT, SPRINTER!',
    8: 'LEVEL 8: ANOTHER DOG!',
    9: 'LEVEL 9: LIGHTS OUT!',
    10: 'LEVEL 10: CATCH THE GOLDEN FISH!',
  };

  test('bannerFor gives the exact texts for 7-10 and null otherwise', () => {
    for (let level = 1; level <= 10; level++) assert.equal(bannerFor(level), TEXTS[level] ?? null, `level ${level}`);
  });

  test('reaching each level 2-10 in turn shows the right banner (and none for 2-6)', () => {
    const s = shield(playing());
    for (let level = 2; level <= 10; level++) {
      reach(s, level);
      assert.equal(s.level, level);
      if (TEXTS[level]) assert.deepEqual(s.banner, { text: TEXTS[level], timeLeft: CONFIG.BANNER_TIME });
      else assert.equal(s.banner, null, `level ${level}`);
      run(s, frames(CONFIG.BANNER_TIME) + 1); // let it expire before the next level
    }
  });

  test('a banner lasts 2.5 s (150 steps) and then becomes null', () => {
    const s = shield(playing());
    reach(s, 7); // banner set during this step
    for (let i = 1; i < 150; i++) {
      update(s, NONE, DT);
      assert.ok(s.banner, `step ${i}: banner should still show`);
    }
    update(s, NONE, DT);
    assert.equal(s.banner, null, 'gone after 150 steps (2.5 s)');
  });

  test('gameplay keeps running while the banner shows', () => {
    const s = shield(playing());
    reach(s, 7);
    const x0 = s.player.x;
    const dogs0 = s.dogs.map((d) => [d.x, d.y]);
    run(s, 30, { right: true });
    assert.ok(s.banner);
    assert.ok(s.player.x > x0);
    assert.ok(s.dogs.some((d, i) => d.x !== dogs0[i][0] || d.y !== dogs0[i][1]));
    assert.ok(s.time > 0.5);
  });

  test('crossing two levels in one step shows the higher level banner', () => {
    const s = shield(playing());
    reach(s, 6);
    reach(s, 8); // 6 -> 8 in one step
    assert.equal(s.banner.text, TEXTS[8]);
    const t = shield(playing());
    reach(t, 9);
    reach(t, 10);
    assert.equal(t.banner.text, TEXTS[10]);
    const u = shield(playing());
    reach(u, 10); // 1 -> 10
    assert.equal(u.banner.text, TEXTS[10]);
  });

  test('every character in the banner texts has a pixel-font glyph (AC 57)', () => {
    for (const text of Object.values(CONFIG.BANNERS)) {
      for (const ch of text.toUpperCase()) assert.ok(FONT[ch], `'${ch}' in "${text}" has no glyph`);
    }
  });
});

describe('sprinter (AC 38, 39; amended 20, 22)', () => {
  test('no dog has a sprint cycle below level 7; from 7 only dogs[0] has one', () => {
    const s = shield(playing(3));
    for (let level = 1; level <= 10; level++) {
      reach(s, level);
      s.dogs.forEach((d, i) => {
        if (level >= 7 && i === 0) assert.ok(d.sprint, `level ${level}: dogs[0] needs a sprint`);
        else assert.equal(d.sprint, null, `level ${level}: dogs[${i}] must not sprint`);
      });
    }
  });

  test('a new cycle starts in roam with a 4-6 s timer, never before the banner is gone', () => {
    for (let seed = 0; seed < 100; seed++) {
      const s = shield(playing(seed));
      reach(s, 7);
      const sp = s.dogs[0].sprint;
      assert.equal(sp.phase, 'roam');
      assert.ok(sp.timer >= SP.INTERVAL_MIN && sp.timer <= SP.INTERVAL_MAX, `seed ${seed}: ${sp.timer}`);
      assert.ok(sp.timer >= s.banner.timeLeft);
    }
  });

  test('phases cycle roam -> warn (0.75 s) -> charge (<= 1 s) -> roam, with roam 4-6 s', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = shield(playing(seed));
      reach(s, 7);
      const runs = phaseRuns(s, 60 * 40);
      // The first run is the first roam (its first step happened inside reach()).
      const firstRoam = runs[0][1] + 1;
      assert.ok(firstRoam >= frames(4) && firstRoam <= frames(6) + 1, `seed ${seed}: first roam ${firstRoam}`);
      assert.ok(firstRoam > frames(CONFIG.BANNER_TIME), 'first warn comes after the banner');
      // Full runs only (drop the first and the last, which may be cut off).
      const order = { roam: 'warn', warn: 'charge', charge: 'roam' };
      for (let i = 1; i < runs.length - 1; i++) {
        const [phase, n] = runs[i];
        assert.equal(runs[i + 1][0], order[phase], `seed ${seed}: ${phase} -> ${runs[i + 1][0]}`);
        if (phase === 'warn') assert.equal(n, frames(SP.WARN_TIME), `seed ${seed}: warn ${n} steps`);
        if (phase === 'charge') assert.ok(n >= 1 && n <= frames(SP.CHARGE_TIME), `seed ${seed}: charge ${n} steps`);
        if (phase === 'roam') assert.ok(n >= frames(4) - 1 && n <= frames(6) + 1, `seed ${seed}: roam ${n} steps`);
      }
      assert.ok(runs.filter(([p]) => p === 'charge').length >= 3, 'several full cycles in 40 s');
    }
  });

  test('warn: speed 0, the dog does not move, sprinterWarn fires once', () => {
    const s = shield(playing(6));
    reach(s, 7);
    const dog = s.dogs[0];
    dog.sprint.timer = DT; // warn starts on the next step
    update(s, NONE, DT);
    assert.equal(dog.sprint.phase, 'warn');
    assert.deepEqual(s.events, ['sprinterWarn']);
    assert.equal(speedOf(dog), 0);
    const pos = [dog.x, dog.y];
    let warns = 0;
    for (let i = 0; i < frames(SP.WARN_TIME) - 1; i++) {
      update(s, NONE, DT);
      assert.equal(dog.sprint.phase, 'warn');
      assert.deepEqual([dog.x, dog.y], pos);
      assert.equal(speedOf(dog), 0);
      warns += s.events.filter((e) => e === 'sprinterWarn').length;
    }
    assert.equal(warns, 0, 'sprinterWarn fires only when the warning starts');
    update(s, NONE, DT);
    assert.equal(dog.sprint.phase, 'charge');
  });

  test('charge: straight at the cat centre (as it was) at 1.6x speed, for 1 s, then roam at level speed', () => {
    const s = shield(playing(6));
    reach(s, 7);
    const dog = s.dogs[0];
    Object.assign(dog, { x: 20, y: 120 });
    Object.assign(s.player, { x: 152, y: 120 }); // 132 px to the right, same height
    // Last step of a warning: the charge is aimed on the next update.
    Object.assign(dog, { vx: 0, vy: 0 });
    Object.assign(dog.sprint, { phase: 'warn', timer: DT });
    update(s, NONE, DT);
    assert.equal(dog.sprint.phase, 'charge');
    assert.ok(close(dog.sprint.dirX, 1) && close(dog.sprint.dirY, 0));
    assert.ok(close(speedOf(dog), SP.CHARGE_SPEED_MULT * dogSpeedFor(7), 1e-9));
    // The cat moves away; the charge keeps its original line.
    const y0 = dog.y;
    for (let i = 0; i < frames(SP.CHARGE_TIME) - 1; i++) {
      update(s, { down: true }, DT);
      assert.equal(dog.sprint.phase, 'charge', `step ${i}`);
      assert.equal(dog.y, y0);
    }
    update(s, NONE, DT); // 60th charge step
    assert.equal(dog.sprint.phase, 'roam');
    assert.ok(close(dog.x, 20 + SP.CHARGE_SPEED_MULT * dogSpeedFor(7) * SP.CHARGE_TIME, 1e-6));
    assert.ok(close(speedOf(dog), dogSpeedFor(7), 1e-9));
    assert.ok(dog.sprint.timer >= SP.INTERVAL_MIN && dog.sprint.timer <= SP.INTERVAL_MAX);
  });

  test('a charge ends early when the dog runs into a wall', () => {
    const s = shield(playing(6));
    reach(s, 7);
    const dog = s.dogs[0];
    const A = CONFIG.PLAY_AREA;
    Object.assign(dog, { x: A.x + A.w - 16 - 30, y: 120 });
    Object.assign(s.player, { x: A.x + A.w - 16, y: 120 }); // cat at the right wall, dog 30 px left of it
    dog.sprint.timer = DT;
    run(s, 1 + frames(SP.WARN_TIME));
    assert.equal(dog.sprint.phase, 'charge');
    let n = 0;
    while (dog.sprint.phase === 'charge' && n < 100) {
      update(s, NONE, DT);
      n++;
    }
    assert.ok(n < frames(SP.CHARGE_TIME), `ended after ${n} steps`);
    assert.equal(dog.x, A.x + A.w - 16, 'stopped at the wall');
    assert.ok(rectInside(dog, A));
    assert.equal(dog.sprint.phase, 'roam');
  });

  test('a warning or charging sprinter hits the cat under the normal rules (AC 39)', () => {
    for (const phase of ['warn', 'charge']) {
      const s = playing(6, 7);
      const dog = s.dogs[0];
      dog.sprint.phase = phase;
      dog.sprint.timer = 0.5;
      if (phase === 'charge') {
        dog.vx = 1;
        dog.vy = 0;
      } else {
        dog.vx = 0;
        dog.vy = 0;
      }
      Object.assign(dog, { x: s.player.x, y: s.player.y });
      update(s, NONE, DT);
      assert.equal(s.lives, 2, phase);
      assert.ok(s.events.includes('hit'));
      dog.x = s.player.x;
      dog.y = s.player.y;
      update(s, NONE, DT);
      assert.equal(s.lives, 2, `${phase}: invulnerable right after the hit`);
    }
  });

  test('a level-up during a charge keeps the charge speed; other dogs switch to the new speed', () => {
    const s = shield(playing(6));
    reach(s, 7);
    const dog = s.dogs[0];
    // Charge from the left towards a cat on the right, far from any wall.
    Object.assign(dog, { x: 40, y: 120, vx: 0, vy: 0 });
    Object.assign(s.player, { x: 260, y: 120 });
    Object.assign(dog.sprint, { phase: 'warn', timer: DT });
    update(s, NONE, DT);
    assert.equal(dog.sprint.phase, 'charge');
    const charge = speedOf(dog);
    reach(s, 8); // one step into a 60-step charge
    assert.equal(dog.sprint.phase, 'charge', 'still charging after the level-up');
    assert.ok(close(speedOf(dog), charge, 1e-9));
    for (const d of s.dogs.slice(1)) assert.ok(close(speedOf(d), dogSpeedFor(8), 1e-9));
  });

  test('sprinter timings are deterministic for a seed', () => {
    const a = shield(playing(77, 7));
    const b = shield(playing(77, 7));
    assert.deepEqual(phaseRuns(a, 3000), phaseRuns(b, 3000));
    assert.deepEqual(a.dogs, b.dogs);
  });
});

describe('start level and setLevel (AC 56, game side)', () => {
  test('a start level N gives score 75(N-1), the level, its dog count, sprinter and banner; no levelup', () => {
    for (let n = 1; n <= 10; n++) {
      const s = playing(5, n);
      assert.equal(s.level, n);
      assert.equal(s.score, 75 * (n - 1));
      assert.equal(s.dogs.length, dogCountFor(n));
      assert.equal(Boolean(s.dogs[0].sprint), n >= 7);
      assert.equal(s.banner ? s.banner.text : null, bannerFor(n));
      assert.deepEqual(s.events, ['start']);
      for (const d of s.dogs) {
        assert.ok(centerDistance(d, s.player) >= CONFIG.DOG_SPAWN_MIN_DIST);
        assert.ok(close(speedOf(d), dogSpeedFor(n), 1e-9));
      }
    }
  });

  test('invalid start levels fall back to 1', () => {
    for (const bad of [0, 11, -3, 7.5, 'abc', null, undefined, NaN]) {
      assert.equal(createGame(1, { startLevel: bad }).startLevel, 1, String(bad));
    }
  });

  test('a restart with a start level starts at that level again', () => {
    const s = playing(5, 9);
    s.mode = 'gameover';
    update(s, { start: true }, DT);
    assert.equal(s.mode, 'playing');
    assert.equal(s.level, 9);
    assert.equal(s.dogs.length, 4);
    assert.deepEqual(s.events, ['start']);
  });

  test('setLevel jumps in playing mode only, with levelup, banner, dogs and sprinter', () => {
    const t = createGame(1);
    setLevel(t, 8);
    assert.equal(t.level, 1, 'ignored on the title screen');
    const s = playing(5);
    s.events = [];
    setLevel(s, 8);
    assert.equal(s.score, 525);
    assert.equal(s.level, 8);
    assert.equal(s.dogs.length, 4);
    assert.ok(s.dogs[0].sprint);
    assert.equal(s.banner.text, bannerFor(8));
    assert.deepEqual(s.events, ['levelup']);
    for (const bad of [0, 11, 2.5, 'x']) {
      setLevel(s, bad);
      assert.equal(s.level, 8, `ignored: ${bad}`);
    }
  });
});

describe('events (state.events)', () => {
  test('a new game has an empty list; starting a round gives [start]', () => {
    const s = createGame(1);
    assert.deepEqual(s.events, []);
    update(s, { start: true }, DT);
    assert.deepEqual(s.events, ['start']);
  });

  test('the list only holds the events of the last update', () => {
    const s = shield(playing());
    update(s, NONE, DT);
    assert.deepEqual(s.events, []);
  });

  test('fish, yarn, levelup, hit and gameover', () => {
    const s = playing();
    const p = s.player;
    const S = CONFIG.ITEM_SIZE;
    s.items[0] = { type: 'fish', x: p.x + 2, y: p.y + 2, w: S, h: S, ttl: null };
    update(s, NONE, DT);
    assert.deepEqual(s.events, ['fish']);
    s.items[0] = { type: 'yarn', x: p.x + 2, y: p.y + 2, w: S, h: S, ttl: null };
    s.score = 60; // 60 + 25 = 85 -> level 2
    update(s, NONE, DT);
    assert.deepEqual(s.events, ['yarn', 'levelup']);
    for (let lives = 3; lives >= 1; lives--) {
      s.player.invuln = 0;
      s.dogs[0].x = p.x;
      s.dogs[0].y = p.y;
      update(s, NONE, DT);
      assert.deepEqual(s.events, lives > 1 ? ['hit'] : ['hit', 'gameover']);
    }
    update(s, NONE, DT);
    assert.deepEqual(s.events, [], 'nothing happens on the game-over screen');
  });

  test('each level 2-10 gives exactly one levelup in a normal climb', () => {
    const s = shield(playing());
    let levelups = 0;
    for (let level = 2; level <= 10; level++) {
      s.score = scoreForLevel(level);
      update(s, NONE, DT);
      levelups += s.events.filter((e) => e === 'levelup').length;
      run(s, 5);
    }
    assert.equal(levelups, 9);
  });

  test('event lists are deterministic for a seed and inputs', () => {
    const log = (seed) => {
      const s = shield(playing(seed, 7));
      const out = [];
      for (let i = 0; i < 3000; i++) {
        update(s, { right: i % 200 < 100, down: i % 300 < 150, left: i % 200 >= 100 }, DT);
        if (s.events.length) out.push([i, ...s.events]);
      }
      return out;
    };
    const a = log(21);
    assert.ok(a.some((e) => e.includes('sprinterWarn')));
    assert.deepEqual(a, log(21));
  });
});
