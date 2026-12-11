// Gameplay E2E suite (Tester, M5 T5.5).
// Drives the real page in headless Chromium through real key presses and the
// window.__nightProwl hook, and maps every test to the acceptance criteria
// (AC n) in docs/PLAN.md section 7.
//
// Note (PLAN section 6 / REVIEW ruling 1): step() merges keys physically held
// in the page, so every test releases its keys before scripted-input steps.
import { test, expect } from '@playwright/test';

const ORIGIN = 'http://localhost:8080';
const START = { x: 152, y: 120 }; // centre of the 320x224 play area for a 16x16 cat

// ---- helpers ----------------------------------------------------------------

/** Load the game and collect console errors, page errors and failed/odd requests. */
async function boot(page, query = '?seed=42&manual=1') {
  const log = { consoleErrors: [], pageErrors: [], badResponses: [], requests: [] };
  page.on('console', (m) => { if (m.type() === 'error') log.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => log.pageErrors.push(e.message));
  page.on('request', (r) => log.requests.push({ url: r.url(), type: r.resourceType() }));
  page.on('response', (r) => { if (r.status() >= 400) log.badResponses.push(`${r.status()} ${r.url()}`); });
  await page.goto(`/${query}`);
  await page.waitForFunction(() => window.__nightProwl !== undefined);
  return log;
}

const hook = (page, fn, ...args) =>
  page.evaluate(([f, a]) => window.__nightProwl[f](...a), [fn, args]);

/** Start a round from the title screen through the hook and return the snapshot. */
async function startClean(page) {
  await hook(page, 'start');
  return hook(page, 'getState');
}

/** Put the first dog exactly on the cat. */
async function dogOnCat(page, extra = {}) {
  const s = await hook(page, 'getState');
  const dogs = s.dogs.map((d, i) => (i === 0 ? { ...d, x: s.player.x, y: s.player.y } : d));
  return hook(page, 'setState', { dogs, ...extra });
}

/** Park every dog in the far bottom-right corner (they keep their velocity). */
async function parkDogs(page) {
  const s = await hook(page, 'getState');
  const dogs = s.dogs.map((d) => ({ ...d, x: 304, y: 224 }));
  return hook(page, 'setState', { dogs });
}

/** Hash of the canvas pixels in a rect (logical coordinates). */
const regionHash = (page, x, y, w, h) =>
  page.evaluate(([x, y, w, h]) => {
    const d = document.getElementById('game').getContext('2d').getImageData(x, y, w, h).data;
    let hsh = 2166136261;
    for (let i = 0; i < d.length; i++) hsh = Math.imul(hsh ^ d[i], 16777619) >>> 0;
    return hsh;
  }, [x, y, w, h]);

const inside = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.w <= a.x + a.w && r.y + r.h <= a.y + a.h;
const centreDist = (a, b) => Math.hypot(a.x + a.w / 2 - (b.x + b.w / 2), a.y + a.h / 2 - (b.y + b.h / 2));

// ---- S1: first play ----------------------------------------------------------

test.describe('S1 / AC 4, 6, 7, 26, 27: load and title screen', () => {
  test('page loads with no console errors, no 4xx/5xx, no image or cross-origin requests', async ({ page }) => {
    const log = await boot(page);
    await hook(page, 'start');
    await hook(page, 'step', 120, { right: true });
    await page.waitForTimeout(300);
    expect(log.consoleErrors).toEqual([]);
    expect(log.pageErrors).toEqual([]);
    expect(log.badResponses).toEqual([]);
    for (const r of log.requests) {
      expect(new URL(r.url).origin, r.url).toBe(ORIGIN);
      expect(r.type, r.url).not.toBe('image');
      expect(new URL(r.url).pathname, r.url).toMatch(/(\/|\.html|\.css|\.js)$/);
    }
  });

  test('title mode on load; Enter starts with score 0, lives 3, level 1, 1 dog (AC 6, 7)', async ({ page }) => {
    await boot(page);
    expect((await hook(page, 'getState')).mode).toBe('title');
    await page.keyboard.press('Enter');
    const s = await hook(page, 'step', 1);
    expect(s.mode).toBe('playing');
    expect([s.score, s.lives, s.level, s.dogs.length, s.items.length]).toEqual([0, 3, 1, 1, 3]);
  });

  test('Space also starts the round (AC 7)', async ({ page }) => {
    await boot(page);
    await page.keyboard.press('Space');
    const s = await hook(page, 'step', 1);
    expect(s.mode).toBe('playing');
  });

  test('crisp pixels: smoothing off, whole-number scale, pixelated CSS (AC 27)', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(() => {
      const c = document.getElementById('game');
      return {
        smoothing: c.getContext('2d').imageSmoothingEnabled,
        rendering: getComputedStyle(c).imageRendering,
        w: c.getBoundingClientRect().width,
      };
    });
    expect(r.smoothing).toBe(false);
    expect(r.rendering).toBe('pixelated');
    expect(r.w % 320).toBe(0);
  });
});

// ---- Movement (AC 11-14) -------------------------------------------------------

test.describe('Movement and controls', () => {
  const cases = [
    ['ArrowUp', 'y', -1], ['ArrowDown', 'y', 1], ['ArrowLeft', 'x', -1], ['ArrowRight', 'x', 1],
    ['KeyW', 'y', -1], ['KeyS', 'y', 1], ['KeyA', 'x', -1], ['KeyD', 'x', 1],
  ];
  for (const [key, axis, sign] of cases) {
    test(`real key ${key} moves the cat (AC 11)`, async ({ page }) => {
      await boot(page);
      const s0 = await startClean(page);
      await page.keyboard.down(key);
      const s1 = await hook(page, 'step', 20);
      await page.keyboard.up(key);
      const moved = s1.player[axis] - s0.player[axis];
      const other = axis === 'x' ? 'y' : 'x';
      expect(Math.sign(moved)).toBe(sign);
      expect(Math.abs(moved)).toBeGreaterThan(20);
      expect(s1.player[other]).toBeCloseTo(s0.player[other], 6);
      // Key released: no further movement.
      const s2 = await hook(page, 'step', 10);
      expect(s2.player[axis]).toBeCloseTo(s1.player[axis], 6);
    });
  }

  test('real keys in the live loop (no manual mode) move the cat (AC 11)', async ({ page }) => {
    await boot(page, '?seed=42');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__nightProwl.getState().mode === 'playing');
    const s0 = await hook(page, 'getState');
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(400);
    await page.keyboard.up('ArrowLeft');
    const s1 = await hook(page, 'getState');
    expect(s1.player.x).toBeLessThan(s0.player.x - 10);
    expect(s1.time).toBeGreaterThan(s0.time);
  });

  test('diagonal distance per second within 1% of straight (AC 12)', async ({ page }) => {
    await boot(page);
    const s0 = await startClean(page);
    const straight = await hook(page, 'step', 30, { right: true });
    const dStraight = Math.hypot(straight.player.x - s0.player.x, straight.player.y - s0.player.y);
    await hook(page, 'setState', { player: { ...s0.player } });
    const diag = await hook(page, 'step', 30, { left: true, up: true });
    const dDiag = Math.hypot(diag.player.x - s0.player.x, diag.player.y - s0.player.y);
    expect(Math.abs(dDiag - dStraight) / dStraight).toBeLessThan(0.01);
    expect(dStraight).toBeCloseTo(90 * 0.5, 3);
  });

  test('cat never leaves the play area, all four corners and HUD strip (AC 13)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    const area = await page.evaluate(() => window.__nightProwl.config.PLAY_AREA);
    for (const input of [
      { up: true, left: true }, { up: true, right: true }, { down: true, right: true }, { down: true, left: true },
      { up: true }, { left: true },
    ]) {
      await hook(page, 'setState', { lives: 3 });
      const s = await hook(page, 'step', 400, input);
      expect(inside(s.player, area), JSON.stringify(input)).toBe(true);
      expect(s.player.y).toBeGreaterThanOrEqual(16);
    }
  });

  test('cat faces last horizontal direction; vertical keeps it; sprite actually flips (AC 14)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    await parkDogs(page);
    let s = await hook(page, 'step', 2, { left: true });
    expect(s.player.facing).toBe('left');
    s = await hook(page, 'step', 2, { up: true });
    expect(s.player.facing).toBe('left');
    const px = Math.round(s.player.x), py = Math.round(s.player.y);
    const leftHash = await regionHash(page, px, py, 16, 16);
    s = await hook(page, 'setState', { player: { ...s.player, facing: 'right' } });
    const rightHash = await regionHash(page, px, py, 16, 16);
    expect(rightHash).not.toBe(leftHash);
    s = await hook(page, 'step', 2, { right: true, down: true });
    expect(s.player.facing).toBe('right');
  });
});

// ---- Edge cases for input -----------------------------------------------------

test.describe('Input edge cases', () => {
  test('opposite keys held cancel out; third key still moves at full speed', async ({ page }) => {
    await boot(page);
    const s0 = await startClean(page);
    await page.keyboard.down('ArrowLeft');
    await page.keyboard.down('ArrowRight');
    let s = await hook(page, 'step', 20);
    expect(s.player.x).toBeCloseTo(s0.player.x, 6);
    expect(s.player.facing).toBe(s0.player.facing);
    await page.keyboard.down('ArrowUp');
    s = await hook(page, 'step', 20);
    expect(s0.player.y - s.player.y).toBeCloseTo(30, 3); // 90 px/s * 20/60 s, not diagonal-scaled
    for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp']) await page.keyboard.up(k);
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyS');
    const y = s.player.y;
    s = await hook(page, 'step', 20);
    expect(s.player.y).toBeCloseTo(y, 6);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyS');
  });

  test('arrow + WASD for the same direction: releasing one keeps moving', async ({ page }) => {
    await boot(page);
    const s0 = await startClean(page);
    await page.keyboard.down('KeyA');
    await page.keyboard.down('ArrowLeft');
    await page.keyboard.up('KeyA');
    const s = await hook(page, 'step', 10);
    await page.keyboard.up('ArrowLeft');
    expect(s.player.x).toBeLessThan(s0.player.x - 10);
  });

  test('window blur releases held keys (no stuck movement)', async ({ page }) => {
    await boot(page);
    const s0 = await startClean(page);
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    const s = await hook(page, 'step', 20);
    await page.keyboard.up('ArrowRight');
    expect(s.player.x).toBeCloseTo(s0.player.x, 6);
  });

  test('rapid random key mashing: no errors, cat stays in bounds', async ({ page }) => {
    const log = await boot(page);
    await startClean(page);
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Enter', 'Space'];
    let seed = 1;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
    for (let i = 0; i < 300; i++) {
      const k = keys[Math.floor(rnd() * keys.length)];
      if (rnd() < 0.5) await page.keyboard.press(k);
      else await page.keyboard.down(k);
      if (i % 5 === 0) await hook(page, 'step', 3);
      if (i % 7 === 0) for (const kk of keys) await page.keyboard.up(kk);
    }
    for (const kk of keys) await page.keyboard.up(kk);
    const s = await hook(page, 'step', 2);
    const area = await page.evaluate(() => window.__nightProwl.config.PLAY_AREA);
    expect(inside(s.player, area)).toBe(true);
    expect(log.pageErrors).toEqual([]);
    expect(log.consoleErrors).toEqual([]);
  });

  test('several fast Enter presses on title start exactly one round; Enter mid-round does not restart', async ({ page }) => {
    await boot(page);
    for (let i = 0; i < 5; i++) await page.keyboard.press('Enter');
    let s = await hook(page, 'step', 1);
    expect(s.mode).toBe('playing');
    await hook(page, 'setState', { score: 60 });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    s = await hook(page, 'step', 1);
    expect(s.mode).toBe('playing');
    expect(s.score).toBeGreaterThanOrEqual(60);
  });

  test('arrow keys and Space do not scroll the page in a small window', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 500 }); // canvas (720 px tall) overflows
    await boot(page, '?seed=42');
    const scrollable = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
    expect(scrollable).toBe(true);
    for (const k of ['ArrowDown', 'ArrowDown', 'Space', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(k);
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0]);
  });
});

// ---- Collecting (AC 15-17) ----------------------------------------------------

test.describe('Collecting and scoring', () => {
  for (const [type, points] of [['fish', 10], ['yarn', 25]]) {
    test(`touching a ${type} removes it, adds exactly ${points}, refills to cap without overlapping the cat (AC 15, 16)`, async ({ page }) => {
      await boot(page);
      const s0 = await startClean(page);
      await parkDogs(page);
      const p = s0.player;
      const item = { type, x: p.x + 14, y: p.y + 2, w: 12, h: 12 }; // just right of the cat
      const others = s0.items.slice(0, 2).filter((it) => it.x > 200 || it.x < 100);
      await hook(page, 'setState', { items: [item, ...others], score: 0 });
      const s = await hook(page, 'step', 2, { right: true });
      expect(s.score).toBe(points);
      expect(s.items).toHaveLength(3);
      expect(s.items.some((it) => it.x === item.x && it.y === item.y)).toBe(false);
      for (const it of s.items) {
        const overlap = it.x < s.player.x + 16 && it.x + it.w > s.player.x && it.y < s.player.y + 16 && it.y + it.h > s.player.y;
        expect(overlap).toBe(false);
      }
    });
  }

  test('many collections in a row keep the cap and never spawn on the cat (AC 16)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    for (let i = 0; i < 40; i++) {
      let s = await hook(page, 'getState');
      const p = s.player;
      const it = s.items[0];
      await hook(page, 'setState', { player: { ...p, x: it.x, y: Math.max(16, it.y), invuln: 1 }, lives: 3 });
      s = await hook(page, 'step', 1);
      expect(s.items).toHaveLength(3);
      for (const n of s.items) {
        const overlap = n.x < s.player.x + 16 && n.x + n.w > s.player.x && n.y < s.player.y + 16 && n.y + n.h > s.player.y;
        expect(overlap).toBe(false);
        expect(n.y).toBeGreaterThanOrEqual(32); // below the fence row
      }
    }
  });

  test('same seed + same inputs give identical runs in two pages; another seed differs (AC 17, 31)', async ({ browser }) => {
    const run = async (seed) => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await boot(page, `?seed=${seed}&manual=1`);
      await hook(page, 'start');
      const pattern = [{ right: true }, { down: true }, { left: true, up: true }, {}, { up: true }, { right: true, down: true }];
      let s;
      for (let i = 0; i < 60; i++) s = await hook(page, 'step', 10, pattern[i % pattern.length]);
      await ctx.close();
      return s;
    };
    const a = await run(1234);
    const b = await run(1234);
    const c = await run(1235);
    expect(a.seed).toBe(1234);
    expect(b).toEqual(a);
    expect(c.items).not.toEqual(a.items);
  });
});

// ---- Dogs, lives, game over (S2, S3, S4) -----------------------------------------

test.describe('Dogs, lives and game over', () => {
  test('a hit costs exactly 1 life, then 1.5 s (90 steps) of invulnerability with blinking (AC 18, 19)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    let s = await dogOnCat(page);
    s = await hook(page, 'step', 1);
    expect(s.lives).toBe(2);
    expect(s.player.invuln).toBeCloseTo(1.5, 6);
    const hashes = new Set();
    let steps = 1;
    // Keep a dog glued to the cat. Lives must stay at 2 for ~89 more steps.
    while (s.lives === 2 && steps < 200) {
      await dogOnCat(page);
      s = await hook(page, 'step', 1);
      steps++;
      if (s.lives === 2 && steps < 80) {
        // Measure the cat area with the dogs parked away (blink check).
        const saved = s.dogs;
        await parkDogs(page);
        hashes.add(await regionHash(page, Math.round(s.player.x), Math.round(s.player.y), 16, 16));
        await hook(page, 'setState', { dogs: saved });
      }
    }
    expect(s.lives).toBe(1);
    // Second hit happens on step 91 (+-1) after the first.
    expect(Math.abs(steps - 91)).toBeLessThanOrEqual(1);
    expect(hashes.size).toBeGreaterThanOrEqual(2); // cat visible in some frames, hidden in others
  });

  test('S2: dog contact outside the inset hitbox does not count (AC 18)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    const s = await hook(page, 'getState');
    // Dog overlapping the full 16x16 box by 3 px only: inset boxes (2 px each side) do not touch.
    const dogs = [{ ...s.dogs[0], x: s.player.x + 13, y: s.player.y, vx: 0.0001, vy: 0 }];
    await hook(page, 'setState', { dogs });
    const s1 = await hook(page, 'step', 1);
    expect(s1.lives).toBe(3);
  });

  test('S4: third hit -> gameover, world frozen, Enter restarts a clean round (AC 8, 10)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    await hook(page, 'step', 30, { right: true });
    const mid = await hook(page, 'setState', { score: 135 });
    await dogOnCat(page, { lives: 1, player: { ...mid.player, invuln: 0 } });
    let s = await hook(page, 'step', 1);
    expect(s.mode).toBe('gameover');
    expect(s.lives).toBe(0);
    const frozen = await hook(page, 'step', 120, { left: true, up: true });
    expect(frozen.player).toEqual(s.player);
    expect(frozen.dogs).toEqual(s.dogs);
    expect(frozen.items).toEqual(s.items);
    expect(frozen.score).toBe(s.score);
    expect(frozen.time).toBe(s.time);
    // Restart with a real key.
    await page.keyboard.press('Enter');
    s = await hook(page, 'step', 1);
    expect(s.mode).toBe('playing');
    expect([s.score, s.lives, s.level, s.dogs.length, s.items.length]).toEqual([0, 3, 1, 1, 3]);
    expect([Math.round(s.player.x), Math.round(s.player.y)]).toEqual([START.x, START.y]);
    expect(s.player.invuln).toBe(0);
    expect(s.items).not.toEqual(frozen.items);
  });

  test('Space restarts from game over too (AC 10)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    await dogOnCat(page, { lives: 1 });
    expect((await hook(page, 'step', 1)).mode).toBe('gameover');
    await page.keyboard.press('Space');
    expect((await hook(page, 'step', 1)).mode).toBe('playing');
  });

  test('restart repeatedly: 15 game-over / restart cycles always give a fresh round', async ({ page }) => {
    const log = await boot(page);
    await startClean(page);
    for (let i = 0; i < 15; i++) {
      await hook(page, 'setState', { score: 50 * i });
      await hook(page, 'step', 5, { down: true });
      await dogOnCat(page, { lives: 1, player: { ...(await hook(page, 'getState')).player, invuln: 0 } });
      let s = await hook(page, 'step', 1);
      expect(s.mode).toBe('gameover');
      await page.keyboard.press(i % 2 ? 'Space' : 'Enter');
      s = await hook(page, 'step', 1);
      expect([s.mode, s.score, s.lives, s.level, s.dogs.length]).toEqual(['playing', 0, 3, 1, 1]);
      expect(centreDist(s.dogs[0], s.player)).toBeGreaterThanOrEqual(62); // >= 64 at spawn, minus one step
    }
    expect(log.pageErrors).toEqual([]);
  });

  test('playing to a natural game over with an idle cat (live dogs) works', async ({ page }) => {
    await boot(page);
    await startClean(page);
    let s;
    for (let i = 0; i < 400 && (!s || s.mode === 'playing'); i++) s = await hook(page, 'step', 60);
    expect(s.mode).toBe('gameover');
    expect(s.lives).toBe(0);
  });
});

test.describe('Difficulty ramp (S3)', () => {
  // v2 (M6): amended AC 20-23 / AC 34-35: 75 points per level, 4 dogs from
  // level 8, and the sprinter (dogs[0], level 7+) is exempt from the speed
  // check while it warns or charges.
  test('levels, dog count, dog speed and edge spawns follow the score (AC 20-24, 34, 35)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    const cfg = await page.evaluate(() => window.__nightProwl.config);
    const speedFor = (l) => cfg.DOG_BASE_SPEED * (1 + cfg.DOG_SPEED_STEP * (l - 1));
    const expectCount = (l) => (l >= 8 ? 4 : l >= 6 ? 3 : l >= 3 ? 2 : 1);
    const cruising = (d) => !d.sprint || d.sprint.phase === 'roam';
    let prevSpeed = 0;
    for (const score of [0, 74, 75, 149, 150, 300, 449, 450, 524, 525, 600, 674, 675, 1000, 5000, 99999]) {
      const before = await hook(page, 'setState', { score, lives: 3, player: { ...(await hook(page, 'getState')).player, invuln: 1.5 } });
      const s = await hook(page, 'step', 1);
      const level = Math.min(10, 1 + Math.floor(s.score / cfg.LEVEL_POINTS));
      expect(cfg.LEVEL_POINTS).toBe(75);
      expect(s.level, `score ${score}`).toBe(level);
      expect(s.dogs.length, `score ${score}`).toBe(expectCount(level));
      for (const d of s.dogs.filter(cruising)) expect(Math.hypot(d.vx, d.vy)).toBeCloseTo(speedFor(level), 6);
      // New dogs appear at an edge, >= 64 px from the cat.
      for (const d of s.dogs.slice(before.dogs.length)) {
        const atEdge = d.x === 0 || d.x === 304 || d.y === 16 || d.y === 224;
        expect(atEdge, JSON.stringify(d)).toBe(true);
        expect(centreDist(d, s.player)).toBeGreaterThanOrEqual(64);
      }
      expect(speedFor(level)).toBeGreaterThanOrEqual(prevSpeed);
      prevSpeed = speedFor(level);
    }
  });

  test('at level 10 with 4 dogs, 3000 steps: dogs stay inside, keep moving at max speed (AC 20, 22, 35)', async ({ page }) => {
    await boot(page);
    await startClean(page);
    await hook(page, 'setState', { score: 1000 });
    const area = await page.evaluate(() => window.__nightProwl.config.PLAY_AREA);
    for (let i = 0; i < 100; i++) {
      await hook(page, 'setState', { lives: 3 });
      const s = await hook(page, 'step', 30, i % 2 ? { left: true } : { right: true, down: true });
      expect(s.mode).toBe('playing');
      expect(s.dogs).toHaveLength(4);
      for (const d of s.dogs) {
        expect(inside(d, area)).toBe(true);
        // The sprinter stands still while warning and runs at 1.6x while charging (AC 38).
        if (d.sprint && d.sprint.phase === 'warn') expect(Math.hypot(d.vx, d.vy)).toBe(0);
        else if (d.sprint && d.sprint.phase === 'charge') expect(Math.hypot(d.vx, d.vy)).toBeCloseTo(93.6 * 1.6, 6);
        else expect(Math.hypot(d.vx, d.vy)).toBeCloseTo(93.6, 6);
      }
    }
  });
});

// ---- HUD (AC 21, 29) -----------------------------------------------------------

test('HUD redraws when score, lives and level change (AC 21, 29)', async ({ page }) => {
  await boot(page);
  await startClean(page);
  await parkDogs(page);
  const scoreArea = () => regionHash(page, 0, 0, 60, 16);
  const heartsArea = () => regionHash(page, 90, 0, 40, 16);
  const levelArea = () => regionHash(page, 270, 0, 50, 16);
  const [a1, b1, c1] = [await scoreArea(), await heartsArea(), await levelArea()];
  await hook(page, 'setState', { score: 110, lives: 2 });
  const s = await hook(page, 'step', 1);
  expect(s.level).toBe(2);
  expect(await scoreArea()).not.toBe(a1);
  expect(await heartsArea()).not.toBe(b1);
  expect(await levelArea()).not.toBe(c1);
});

// ---- Testability (AC 30, 31) — Reviewer finding F8 -------------------------------

test.describe('Hook and manual mode', () => {
  test('?manual=1 freezes the state on title and while playing, even with keys held (AC 31, F8)', async ({ page }) => {
    await boot(page);
    const t0 = await hook(page, 'getState');
    await page.waitForTimeout(700);
    expect(await hook(page, 'getState')).toEqual(t0);

    const p0 = await hook(page, 'start');
    const canvas0 = await regionHash(page, 0, 0, 320, 240);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(1000);
    const p1 = await hook(page, 'getState');
    // (M8) The first keydown unlocks audio, so only the audio status may change.
    const noAudio = ({ audio, ...rest }) => rest; // eslint-disable-line no-unused-vars
    expect(noAudio(p1)).toEqual(noAudio(p0)); // no time, dog or player change without step()
    expect(await regionHash(page, 0, 0, 320, 240)).toBe(canvas0);
    // A step does advance (and picks up the held key).
    const p2 = await hook(page, 'step', 1);
    await page.keyboard.up('ArrowRight');
    expect(p2.time).toBeCloseTo(1 / 60, 9);
    expect(p2.player.x).toBeGreaterThan(p0.player.x);
  });

  test('without manual mode the loop runs on its own', async ({ page }) => {
    await boot(page, '?seed=42');
    await hook(page, 'start');
    const a = await hook(page, 'getState');
    await page.waitForTimeout(500);
    const b = await hook(page, 'getState');
    expect(b.time).toBeGreaterThan(a.time + 0.2);
  });

  test('every hook method returns the snapshot; reset(seed) reseeds; config is frozen (AC 30)', async ({ page }) => {
    await boot(page);
    const r = await hook(page, 'reset', 77);
    expect([r.mode, r.seed]).toEqual(['title', 77]);
    const st = await hook(page, 'start');
    expect(st.mode).toBe('playing');
    const sp = await hook(page, 'step', 2, {});
    expect(sp.time).toBeCloseTo(2 / 60, 9);
    const ss = await hook(page, 'setState', { score: 40 });
    expect(ss.score).toBe(40);
    expect(await hook(page, 'getState')).toEqual(ss);
    const back = await hook(page, 'reset');
    expect([back.mode, back.seed, back.score]).toEqual(['title', 42, 0]);
    const frozen = await page.evaluate(() => Object.isFrozen(window.__nightProwl.config));
    expect(frozen).toBe(true);
    // Same seed through reset gives the same opening as a fresh page load.
    await hook(page, 'reset', 42);
    const viaReset = await hook(page, 'start');
    await page.reload();
    await page.waitForFunction(() => window.__nightProwl !== undefined);
    const viaLoad = await hook(page, 'start');
    expect(viaReset).toEqual(viaLoad);
  });
});
