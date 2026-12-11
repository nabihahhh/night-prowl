import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../src/config.js';
import { createRng } from '../../src/rng.js';
import { rectsOverlap, rectInside, centerDistance } from '../../src/collision.js';
import {
  createGame, startGame, update, spawnItem, fillItems, spawnDog, levelFor, dogSpeedFor, dogCountFor,
} from '../../src/game.js';

const DT = CONFIG.DT;
const NONE = {};

/** Run `frames` fixed steps with the same input. */
function run(state, frames, input = NONE) {
  for (let i = 0; i < frames; i++) update(state, input, DT);
  return state;
}

function playing(seed = 42) {
  return startGame(createGame(seed));
}

/** Make the player immune to dogs for the rest of the test (isolates non-dog checks). */
function shield(s) {
  s.player.invuln = 1e9;
  return s;
}

/** Deterministic pseudo-random input sequence (for bounds / determinism checks). */
function randomInputs(seed, n) {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => ({
    up: rng.next() < 0.5,
    down: rng.next() < 0.5,
    left: rng.next() < 0.5,
    right: rng.next() < 0.5,
  }));
}

/** JSON-safe view of the state without the rng object. */
function view(state) {
  const { rng, ...rest } = state; // eslint-disable-line no-unused-vars
  return JSON.parse(JSON.stringify(rest));
}

describe('modules (AC 5)', () => {
  test('pure modules import in Node without a DOM', async () => {
    for (const mod of ['config', 'rng', 'collision', 'game', 'sprites', 'sounds', 'audio']) {
      await assert.doesNotReject(import(`../../src/${mod}.js`));
    }
    assert.equal(typeof globalThis.window, 'undefined');
    assert.equal(typeof globalThis.document, 'undefined');
  });
});

describe('modes (AC 6, 7)', () => {
  test('a new game starts in title mode', () => {
    const s = createGame(1);
    assert.equal(s.mode, 'title');
    assert.equal(s.score, 0);
    assert.equal(s.lives, 3);
    assert.equal(s.level, 1);
  });

  test('title mode ignores movement and waits for start', () => {
    const s = createGame(1);
    const before = { ...s.player };
    run(s, 30, { right: true, down: true });
    assert.equal(s.mode, 'title');
    assert.deepEqual(s.player, before);
  });

  test('start input switches title -> playing with score 0, lives 3, level 1, items at cap', () => {
    const s = createGame(1);
    update(s, { start: true }, DT);
    assert.equal(s.mode, 'playing');
    assert.equal(s.score, 0);
    assert.equal(s.lives, 3);
    assert.equal(s.level, 1);
    assert.equal(s.items.length, CONFIG.ITEM_CAP);
    assert.equal(s.dogs.length, 1, 'exactly 1 dog at round start');
  });

  test('start input while playing does not restart the round', () => {
    const s = playing();
    s.score = 50;
    update(s, { start: true }, DT);
    assert.equal(s.mode, 'playing');
    assert.equal(s.score, 50);
  });

  test('start input on gameover begins a fresh round', () => {
    const s = playing();
    s.score = 120;
    s.lives = 0;
    s.mode = 'gameover';
    s.player.x = 5;
    update(s, { start: true }, DT);
    assert.equal(s.mode, 'playing');
    assert.equal(s.score, 0);
    assert.equal(s.lives, 3);
    assert.equal(s.level, 1);
    assert.deepEqual([s.player.x, s.player.y], [createGame(1).player.x, createGame(1).player.y]);
    assert.equal(s.items.length, CONFIG.ITEM_CAP);
    assert.equal(s.dogs.length, 1, 'exactly 1 dog after restart');
  });
});

describe('movement (AC 11, 12, 13, 14)', () => {
  test('each direction moves the player the expected way', () => {
    const cases = [
      [{ up: true }, 0, -1],
      [{ down: true }, 0, 1],
      [{ left: true }, -1, 0],
      [{ right: true }, 1, 0],
    ];
    for (const [input, sx, sy] of cases) {
      const s = playing();
      const { x, y } = s.player;
      run(s, 10, input);
      assert.equal(Math.sign(s.player.x - x), sx, JSON.stringify(input));
      assert.equal(Math.sign(s.player.y - y), sy, JSON.stringify(input));
    }
  });

  test('straight movement covers PLAYER_SPEED px per second', () => {
    const s = playing();
    s.items = []; // keep the score path out of the way
    const x0 = s.player.x;
    run(s, 60, { right: true });
    assert.ok(Math.abs(s.player.x - x0 - CONFIG.PLAYER_SPEED) < 1e-6);
  });

  test('diagonal distance per second is within 1% of straight distance', () => {
    const straight = playing();
    const diag = playing();
    const s0 = { ...straight.player };
    const d0 = { ...diag.player };
    run(straight, 60, { right: true });
    run(diag, 60, { right: true, down: true });
    const ds = Math.hypot(straight.player.x - s0.x, straight.player.y - s0.y);
    const dd = Math.hypot(diag.player.x - d0.x, diag.player.y - d0.y);
    assert.ok(Math.abs(dd - ds) / ds <= 0.01, `straight ${ds}, diagonal ${dd}`);
  });

  test('opposite keys cancel out', () => {
    const s = playing();
    const { x, y } = s.player;
    run(s, 30, { left: true, right: true, up: true, down: true });
    assert.deepEqual([s.player.x, s.player.y], [x, y]);
  });

  test('player cannot leave the play area in any direction', () => {
    for (const input of [{ up: true }, { down: true }, { left: true }, { right: true },
      { up: true, left: true }, { down: true, right: true }]) {
      const s = shield(playing());
      run(s, 600, input); // 10 s, far more than needed to hit a wall
      assert.ok(rectInside(s.player, CONFIG.PLAY_AREA), `escaped with ${JSON.stringify(input)}`);
    }
  });

  test('player stays below the HUD and inside the canvas for a random input sequence', () => {
    const s = shield(playing(7));
    for (const input of randomInputs(99, 5000)) {
      update(s, input, DT);
      const p = s.player;
      assert.ok(rectInside(p, CONFIG.PLAY_AREA));
      assert.ok(p.y >= CONFIG.HUD_HEIGHT && p.x >= 0);
      assert.ok(p.x + p.w <= CONFIG.WIDTH && p.y + p.h <= CONFIG.HEIGHT);
    }
  });

  test('facing follows the last horizontal movement', () => {
    const s = playing();
    run(s, 2, { left: true });
    assert.equal(s.player.facing, 'left');
    run(s, 2, { up: true });
    assert.equal(s.player.facing, 'left', 'vertical movement keeps facing');
    run(s, 2, { right: true, down: true });
    assert.equal(s.player.facing, 'right');
  });
});

describe('items and scoring (AC 15, 16)', () => {
  /** Put an item of `type` exactly on the player, keeping the other items. */
  function placeOnPlayer(s, type) {
    const p = s.player;
    s.items[0] = { type, x: p.x + 2, y: p.y + 2, w: CONFIG.ITEM_SIZE, h: CONFIG.ITEM_SIZE };
  }

  test('a round starts with ITEM_CAP items that do not overlap the player', () => {
    for (let seed = 0; seed < 200; seed++) {
      const s = playing(seed);
      assert.equal(s.items.length, CONFIG.ITEM_CAP);
      for (const item of s.items) {
        assert.ok(!rectsOverlap(item, s.player), `seed ${seed}`);
        assert.ok(rectInside(item, CONFIG.PLAY_AREA), `seed ${seed}`);
        assert.ok(item.type === 'fish' || item.type === 'yarn');
      }
    }
  });

  test('collecting a fish removes it and adds exactly 10', () => {
    const s = playing();
    placeOnPlayer(s, 'fish');
    const fish = s.items[0];
    update(s, NONE, DT);
    assert.equal(s.score, 10);
    assert.ok(!s.items.includes(fish));
  });

  test('collecting a yarn ball removes it and adds exactly 25', () => {
    const s = playing();
    placeOnPlayer(s, 'yarn');
    const yarn = s.items[0];
    update(s, NONE, DT);
    assert.equal(s.score, 25);
    assert.ok(!s.items.includes(yarn));
  });

  test('a new item spawns after collecting, keeping the cap, never on the player', () => {
    const s = shield(playing(3));
    // v2: 36 pickups (630 points) keep the run below level 10, where the
    // cap and the points change (AC 42; covered in golden.test.js).
    for (let i = 0; i < 36; i++) {
      placeOnPlayer(s, i % 2 ? 'yarn' : 'fish');
      update(s, NONE, DT);
      assert.equal(s.items.length, CONFIG.ITEM_CAP);
      for (const item of s.items) assert.ok(!rectsOverlap(item, s.player));
    }
    assert.equal(s.score, 18 * 10 + 18 * 25);
    assert.equal(s.level, 9);
  });

  test('two items collected in the same step both score', () => {
    const s = playing();
    const p = s.player;
    s.items = [
      { type: 'fish', x: p.x, y: p.y, w: CONFIG.ITEM_SIZE, h: CONFIG.ITEM_SIZE },
      { type: 'yarn', x: p.x + 4, y: p.y + 4, w: CONFIG.ITEM_SIZE, h: CONFIG.ITEM_SIZE },
    ];
    update(s, NONE, DT);
    assert.equal(s.score, 35);
    assert.equal(s.items.length, CONFIG.ITEM_CAP);
  });

  test('touching an item only at the edge does not collect it', () => {
    const s = playing();
    const p = s.player;
    s.items = [{ type: 'fish', x: p.x + p.w, y: p.y, w: CONFIG.ITEM_SIZE, h: CONFIG.ITEM_SIZE }];
    update(s, NONE, DT);
    assert.equal(s.score, 0);
  });

  test('spawnItem never overlaps the player or another item in a crowded area', () => {
    const s = playing(5);
    s.items = [];
    for (let i = 0; i < 100; i++) spawnItem(s);
    s.items.forEach((item, i) => {
      assert.ok(!rectsOverlap(item, s.player));
      assert.ok(rectInside(item, CONFIG.PLAY_AREA));
      for (const other of s.items.slice(i + 1)) assert.ok(!rectsOverlap(item, other));
    });
  });

  test('fallback grid search avoids the player and other items when random tries fail', () => {
    const s = playing(5);
    // An RNG that always returns 0.5 puts every random candidate on the
    // centred player, so all random tries fail and the fallback runs.
    s.rng = { next: () => 0.5, range: (a, b) => (a + b) / 2, int: (a, b) => a + Math.floor((b - a + 1) / 2) };
    // Occupy every corner so the old "farthest corner" fallback would overlap.
    const A = CONFIG.PLAY_AREA;
    const S = CONFIG.ITEM_SIZE;
    const top = A.y + CONFIG.FENCE_HEIGHT; // items spawn below the fence row
    s.items = [
      [A.x, top], [A.x + A.w - S, top], [A.x, A.y + A.h - S], [A.x + A.w - S, A.y + A.h - S],
    ].map(([x, y]) => ({ type: 'fish', x, y, w: S, h: S }));
    const item = spawnItem(s);
    assert.ok(!rectsOverlap(item, s.player));
    for (const other of s.items.slice(0, 4)) assert.ok(!rectsOverlap(item, other));
    assert.ok(rectInside(item, CONFIG.PLAY_AREA));
  });

  test('both item types appear over many spawns', () => {
    const s = playing(11);
    const types = new Set();
    for (let i = 0; i < 50; i++) {
      s.items = [];
      fillItems(s);
      s.items.forEach((it) => types.add(it.type));
    }
    assert.deepEqual([...types].sort(), ['fish', 'yarn']);
  });
});

describe('determinism (AC 17)', () => {
  test('same seed + same inputs gives identical state', () => {
    const inputs = randomInputs(1234, 3000);
    const a = playing(42);
    const b = playing(42);
    for (const input of inputs) {
      update(a, input, DT);
      update(b, input, DT);
    }
    assert.deepEqual(view(a), view(b));
  });

  test('same seed gives identical item positions at round start', () => {
    assert.deepEqual(playing(42).items, playing(42).items);
  });

  test('different seeds give different item positions', () => {
    assert.notDeepEqual(playing(1).items, playing(2).items);
  });
});

// ---------------------------------------------------------------------------
// M3: dogs, lives, difficulty, game over
// ---------------------------------------------------------------------------

const speedOf = (dog) => Math.hypot(dog.vx, dog.vy);
const close = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/** True when a dog's rect touches a play-area edge. */
function onEdge(dog) {
  const A = CONFIG.PLAY_AREA;
  return dog.x === A.x || dog.y === A.y || dog.x + dog.w === A.x + A.w || dog.y + dog.h === A.y + A.h;
}

/** Put the first dog right on top of the player (call before each step that needs contact). */
function dogOnPlayer(s) {
  const d = s.dogs[0];
  d.x = s.player.x;
  d.y = s.player.y;
}

// v2 (M6): AC 21 and 23 are replaced by AC 34 and 35 (75 points per level, a
// 4th dog from level 8). The expectations below were updated for that.
describe('difficulty functions (AC 22, 34, 35; amended 21, 23)', () => {
  test('levelFor = 1 + floor(score / 75), capped at 10', () => {
    const cases = [[0, 1], [10, 1], [74, 1], [75, 2], [149, 2], [150, 3], [449, 6], [450, 7], [674, 9], [675, 10], [999, 10], [5000, 10]];
    for (const [score, level] of cases) assert.equal(levelFor(score), level, `score ${score}`);
  });

  test('dogSpeedFor rises strictly with every level and matches the formula', () => {
    for (let n = 2; n <= 10; n++) assert.ok(dogSpeedFor(n) > dogSpeedFor(n - 1), `level ${n}`);
    for (let n = 1; n <= 10; n++) {
      assert.ok(close(dogSpeedFor(n), CONFIG.DOG_BASE_SPEED * (1 + 0.12 * (n - 1))));
    }
  });

  test('dogCountFor: 1 at levels 1-2, 2 at 3-5, 3 at 6-7, 4 at 8-10', () => {
    const expected = { 1: 1, 2: 1, 3: 2, 4: 2, 5: 2, 6: 3, 7: 3, 8: 4, 9: 4, 10: 4 };
    for (const [level, count] of Object.entries(expected)) assert.equal(dogCountFor(Number(level)), count);
  });
});

describe('dogs at round start (AC 7, 24)', () => {
  test('exactly 1 dog, on an edge, at least 64 px from the player, at level-1 speed (200 seeds)', () => {
    for (let seed = 0; seed < 200; seed++) {
      const s = playing(seed);
      assert.equal(s.dogs.length, 1, `seed ${seed}`);
      const dog = s.dogs[0];
      assert.ok(onEdge(dog), `seed ${seed}: not on an edge`);
      assert.ok(centerDistance(dog, s.player) >= CONFIG.DOG_SPAWN_MIN_DIST, `seed ${seed}`);
      assert.ok(rectInside(dog, CONFIG.PLAY_AREA), `seed ${seed}`);
      assert.ok(close(speedOf(dog), dogSpeedFor(1)), `seed ${seed}`);
    }
  });

  test('the title screen has no dogs yet', () => {
    assert.equal(createGame(1).dogs.length, 0);
  });
});

describe('dog movement (AC 20, 22)', () => {
  test('dogs stay inside the play area and always move at the current level speed', () => {
    // v2 (amended AC 20/22): the sprinter (dogs[0], level 7+) is the exception
    // while it warns (speed 0) or charges (1.6x); it is checked in twists.test.js.
    const s = shield(playing(8));
    for (let i = 0; i < 6000; i++) {
      // Push the score up now and then so the ramp (more dogs, faster) is covered.
      if (i % 600 === 599) s.score += CONFIG.LEVEL_POINTS;
      update(s, NONE, DT);
      for (const dog of s.dogs) {
        assert.ok(rectInside(dog, CONFIG.PLAY_AREA), `step ${i}`);
        if (dog.sprint && dog.sprint.phase !== 'roam') continue;
        assert.ok(speedOf(dog) > 0, `step ${i}`);
        assert.ok(close(speedOf(dog), dogSpeedFor(s.level), 1e-6), `step ${i}`);
      }
    }
    assert.equal(s.level, 10);
    assert.equal(s.dogs.length, 4);
  });

  test('dogs actually move every step', () => {
    const s = shield(playing(9));
    for (let i = 0; i < 600; i++) {
      const before = s.dogs.map((d) => [d.x, d.y]);
      update(s, NONE, DT);
      s.dogs.forEach((d, k) => assert.ok(d.x !== before[k][0] || d.y !== before[k][1], `step ${i}`));
    }
  });

  test('a dog bounces off a wall', () => {
    const s = shield(playing(1));
    const dog = s.dogs[0];
    const A = CONFIG.PLAY_AREA;
    Object.assign(dog, { x: A.x + 0.1, y: 100, vx: -dogSpeedFor(1), vy: 0, turnTimer: 10 });
    update(s, NONE, DT);
    assert.equal(dog.x, A.x);
    assert.ok(dog.vx > 0);
    Object.assign(dog, { x: 150, y: A.y + A.h - dog.h - 0.1, vx: 0, vy: dogSpeedFor(1), turnTimer: 10 });
    update(s, NONE, DT);
    assert.equal(dog.y, A.y + A.h - dog.h);
    assert.ok(dog.vy < 0);
  });

  test('a dog changes direction when its turn timer runs out', () => {
    const s = shield(playing(4));
    const dog = s.dogs[0];
    Object.assign(dog, { x: 150, y: 100, vx: dogSpeedFor(1), vy: 0, turnTimer: 2 * DT });
    run(s, 2);
    assert.ok(dog.vx !== dogSpeedFor(1) || dog.vy !== 0, 'heading should change');
    assert.ok(dog.turnTimer >= CONFIG.DOG_TURN_MIN - DT && dog.turnTimer <= CONFIG.DOG_TURN_MAX);
  });
});

describe('difficulty ramp (AC 21, 22, 23, 24)', () => {
  test('level follows the score after a step', () => {
    const s = shield(playing());
    for (const [score, level] of [[75, 2], [100, 2], [250, 4], [674, 9], [675, 10], [2000, 10]]) {
      s.score = score;
      update(s, NONE, DT);
      assert.equal(s.level, level);
    }
  });

  test('dog count follows the level: 1 at 1-2, 2 at 3-5, 3 at 6-7, 4 at 8-10', () => {
    const s = shield(playing());
    for (let level = 1; level <= 10; level++) {
      s.score = (level - 1) * CONFIG.LEVEL_POINTS;
      update(s, NONE, DT);
      assert.equal(s.level, level);
      assert.equal(s.dogs.length, dogCountFor(level), `level ${level}`);
    }
  });

  test('existing dogs keep their direction and switch to the new speed on level up', () => {
    const s = shield(playing());
    const dog = s.dogs[0];
    Object.assign(dog, { x: 150, y: 60, turnTimer: 10 }); // middle of the area: no bounce this step
    const angle = Math.atan2(dog.vy, dog.vx);
    s.score = 100;
    update(s, NONE, DT);
    assert.equal(s.level, 2);
    assert.ok(close(Math.atan2(dog.vy, dog.vx), angle, 1e-9));
    assert.ok(close(speedOf(dog), dogSpeedFor(2)));
  });

  test('ramp dogs appear on an edge at least 64 px from the player, wherever the player is', () => {
    const A = CONFIG.PLAY_AREA;
    const P = CONFIG.PLAYER_SIZE;
    const spots = [[A.x, A.y], [A.x + A.w - P, A.y], [A.x, A.y + A.h - P], [A.x + A.w - P, A.y + A.h - P], [152, 120]];
    for (let seed = 0; seed < 50; seed++) {
      for (const [x, y] of spots) {
        const s = shield(playing(seed));
        s.player.x = x;
        s.player.y = y;
        s.score = 5 * CONFIG.LEVEL_POINTS; // level 6 -> 2 new dogs in one step
        update(s, NONE, DT);
        assert.equal(s.dogs.length, 3);
        for (const dog of s.dogs.slice(1)) {
          assert.ok(onEdge(dog), `seed ${seed} at ${x},${y}`);
          assert.ok(centerDistance(dog, s.player) >= CONFIG.DOG_SPAWN_MIN_DIST, `seed ${seed} at ${x},${y}`);
          assert.ok(close(speedOf(dog), dogSpeedFor(6)));
        }
      }
    }
  });

  test('spawnDog falls back to the farthest corner if every random try is too close', () => {
    const s = playing(1);
    s.dogs = [];
    // RNG stub: int(a, b) always returns a, so every try picks the top edge
    // at its left end; the player stands right there, so all tries fail.
    s.rng = { next: () => 0, range: (a) => a, int: (a) => a };
    s.player.x = 0;
    s.player.y = CONFIG.PLAY_AREA.y;
    const dog = spawnDog(s);
    assert.ok(centerDistance(dog, s.player) >= CONFIG.DOG_SPAWN_MIN_DIST);
    assert.ok(onEdge(dog));
  });
});

describe('lives, invulnerability and game over (AC 8, 10, 18, 19)', () => {
  test('touching a dog costs exactly 1 life and starts 1.5 s of invulnerability', () => {
    const s = playing();
    dogOnPlayer(s);
    update(s, NONE, DT);
    assert.equal(s.lives, 2);
    assert.equal(s.player.invuln, CONFIG.INVULN_TIME);
    assert.equal(s.mode, 'playing');
  });

  test('no further life is lost for 1.5 s (90 steps), then the next contact costs one', () => {
    const s = playing();
    dogOnPlayer(s);
    update(s, NONE, DT); // hit at step 0
    assert.equal(s.lives, 2);
    for (let i = 1; i < 90; i++) {
      dogOnPlayer(s);
      update(s, NONE, DT);
      assert.equal(s.lives, 2, `step ${i} (t = ${(i * DT).toFixed(3)} s) should be invulnerable`);
      assert.ok(s.player.invuln > 0);
    }
    dogOnPlayer(s);
    update(s, NONE, DT); // step 90 = exactly 1.5 s after the hit
    assert.equal(s.lives, 1);
  });

  test('contact with any dog counts, not only the first', () => {
    const s = shield(playing());
    s.score = 200;
    update(s, NONE, DT);
    assert.equal(s.dogs.length, 2);
    s.player.invuln = 0;
    s.dogs[1].x = s.player.x;
    s.dogs[1].y = s.player.y;
    update(s, NONE, DT);
    assert.equal(s.lives, 2);
  });

  test('the third hit ends the round and everything stops updating', () => {
    const s = playing();
    for (let hit = 0; hit < 3; hit++) {
      s.player.invuln = 0;
      dogOnPlayer(s);
      update(s, NONE, DT);
    }
    assert.equal(s.lives, 0);
    assert.equal(s.mode, 'gameover');
    assert.deepEqual(s.events, ['hit', 'gameover']);
    // state.events only lists the last update's events, so leave it out of the comparison.
    const frozen = { ...view(s), events: [] };
    run(s, 120, { right: true, down: true });
    assert.deepEqual(view(s), frozen);
  });

  test('restart from game over: score 0, lives 3, level 1, exactly 1 dog, start position, fresh items (AC 10)', () => {
    const s = shield(playing());
    s.score = 700;
    update(s, NONE, DT);
    assert.equal(s.dogs.length, 4); // level 10 (v2)
    s.player.x = 0;
    s.lives = 0;
    s.mode = 'gameover';
    const oldItems = s.items;
    update(s, { start: true }, DT);
    const fresh = createGame(1).player;
    assert.equal(s.mode, 'playing');
    assert.equal(s.score, 0);
    assert.equal(s.lives, 3);
    assert.equal(s.level, 1);
    assert.equal(s.dogs.length, 1);
    assert.deepEqual([s.player.x, s.player.y, s.player.invuln], [fresh.x, fresh.y, 0]);
    assert.equal(s.items.length, CONFIG.ITEM_CAP);
    assert.notEqual(s.items, oldItems);
    assert.ok(centerDistance(s.dogs[0], s.player) >= CONFIG.DOG_SPAWN_MIN_DIST);
    assert.ok(close(speedOf(s.dogs[0]), dogSpeedFor(1)));
  });
});

describe('determinism with dogs (AC 17)', () => {
  test('same seed + same inputs gives identical dog positions, items and score over a ramped run', () => {
    const inputs = randomInputs(77, 4000);
    const a = shield(playing(42));
    const b = shield(playing(42));
    inputs.forEach((input, i) => {
      if (i % 500 === 499) { a.score += 100; b.score += 100; }
      update(a, input, DT);
      update(b, input, DT);
    });
    assert.ok(a.dogs.length > 1, 'ramp should have added dogs');
    assert.deepEqual(a.dogs, b.dogs);
    assert.deepEqual(view(a), view(b));
  });

  test('same seed gives identical dog positions at round start; different seeds differ', () => {
    assert.deepEqual(playing(42).dogs, playing(42).dogs);
    assert.notDeepEqual(playing(1).dogs, playing(2).dogs);
  });
});

describe('fair opening (T5.1)', () => {
  /** Angle in degrees between the dog's heading and the line from the dog to the cat. */
  function aimOffset(dog, player) {
    const toCat = Math.atan2(player.y - dog.y, player.x - dog.x);
    const heading = Math.atan2(dog.vy, dog.vx);
    let d = Math.abs(heading - toCat) % (2 * Math.PI);
    if (d > Math.PI) d = 2 * Math.PI - d;
    return (d * 180) / Math.PI;
  }

  test('a new dog never heads straight at the cat (50-80 degrees off), 300 seeds', () => {
    for (let seed = 0; seed < 300; seed++) {
      const s = playing(seed);
      const off = aimOffset(s.dogs[0], s.player);
      assert.ok(off >= CONFIG.DOG_AIM_OFFSET_MIN_DEG - 1e-9 && off <= CONFIG.DOG_AIM_OFFSET_MAX_DEG + 1e-9,
        `seed ${seed}: ${off.toFixed(1)} deg`);
    }
  });

  test('an idle cat is not hit in the first 3 seconds of a round, 300 seeds', () => {
    for (let seed = 0; seed < 300; seed++) {
      const s = playing(seed);
      run(s, 180);
      assert.equal(s.lives, 3, `seed ${seed}`);
    }
  });

  test('a graze of HIT_INSET px or less on each box is not a hit; deeper overlap is', () => {
    const s = playing();
    const p = s.player;
    const dog = s.dogs[0];
    Object.assign(dog, { vx: 0.0001, vy: 0, turnTimer: 10 }); // nearly still for one step
    // Dog box overlaps the cat box by 2 * HIT_INSET px: the shrunk boxes only touch.
    dog.x = p.x + p.w - 2 * CONFIG.HIT_INSET;
    dog.y = p.y;
    update(s, NONE, DT);
    assert.equal(s.lives, 3);
    dog.x = p.x + p.w - 2 * CONFIG.HIT_INSET - 1;
    update(s, NONE, DT);
    assert.equal(s.lives, 2);
  });
});

describe('items stay off the fence (H4)', () => {
  test('items never spawn on the fence row at the top of the play area (200 seeds + 300 refills)', () => {
    const minY = CONFIG.PLAY_AREA.y + CONFIG.FENCE_HEIGHT;
    for (let seed = 0; seed < 200; seed++) {
      for (const item of playing(seed).items) assert.ok(item.y >= minY, `seed ${seed}: y ${item.y}`);
    }
    const s = shield(playing(12));
    for (let i = 0; i < 300; i++) {
      const p = s.player;
      s.items[0] = { type: 'fish', x: p.x + 2, y: p.y + 2, w: CONFIG.ITEM_SIZE, h: CONFIG.ITEM_SIZE };
      update(s, NONE, DT);
      for (const item of s.items) assert.ok(item.y >= minY, `refill ${i}: y ${item.y}`);
    }
  });
});
