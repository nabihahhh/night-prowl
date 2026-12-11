// Smoke test: the page loads cleanly, stays local, and exposes the test hook.
// Covers AC 3, 4 (Chromium), 6 (title mode), 7 + 24 (one dog at round start),
// 27 (whole-number scale), 30 (hook shape). The Tester
// extends the E2E suite from here.
import { test, expect } from '@playwright/test';

const ORIGIN = 'http://localhost:8080';

test('page loads with no console errors, no external requests, hook present, title mode', async ({ page }) => {
  const consoleErrors = [];
  const pageErrors = [];
  const requests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => requests.push(req.url()));

  const response = await page.goto('/?seed=42&manual=1');
  expect(response.status()).toBe(200);

  await page.waitForFunction(() => window.__nightProwl !== undefined);

  // Hook shape (AC 30).
  const hook = await page.evaluate(() => {
    const h = window.__nightProwl;
    return {
      fns: ['getState', 'reset', 'start', 'step', 'setState'].map((k) => [k, typeof h[k]]),
      hasConfig: typeof h.config === 'object' && h.config !== null,
    };
  });
  for (const [name, type] of hook.fns) expect(type, name).toBe('function');
  expect(hook.hasConfig).toBe(true);

  // Starts on the title screen (AC 6), with a JSON-safe snapshot.
  const state = await page.evaluate(() => window.__nightProwl.getState());
  expect(state.mode).toBe('title');
  expect(state.rng).toBeUndefined();
  expect(state.seed).toBe(42);

  // Canvas present at the logical resolution.
  const canvas = page.locator('canvas#game');
  await expect(canvas).toBeVisible();
  expect(await canvas.evaluate((c) => [c.width, c.height])).toEqual([320, 240]);

  // No errors and only same-origin .html/.css/.js requests (AC 4).
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  for (const url of requests) {
    const u = new URL(url);
    expect(u.origin, url).toBe(ORIGIN);
    expect(u.pathname, url).toMatch(/(\/|\.html|\.css|\.js)$/);
  }
});

test('canvas display size comes from CONFIG.SCALE (whole-number scale)', async ({ page }) => {
  await page.goto('/?seed=42&manual=1');
  await page.waitForFunction(() => window.__nightProwl !== undefined);
  const { box, scale } = await page.evaluate(() => {
    const r = document.getElementById('game').getBoundingClientRect();
    return { box: [r.width, r.height], scale: window.__nightProwl.config.SCALE };
  });
  expect(Number.isInteger(scale)).toBe(true);
  expect(box).toEqual([320 * scale, 240 * scale]);
});

test('a round starts with exactly 1 dog, at least 64 px from the cat (AC 7, 24)', async ({ page }) => {
  await page.goto('/?seed=42&manual=1');
  await page.waitForFunction(() => window.__nightProwl !== undefined);
  await page.keyboard.press('Enter');
  const s = await page.evaluate(() => window.__nightProwl.step(1));
  expect(s.mode).toBe('playing');
  expect([s.score, s.lives, s.level]).toEqual([0, 3, 1]);
  expect(s.dogs).toHaveLength(1);
  const [d, p] = [s.dogs[0], s.player];
  const dist = Math.hypot(d.x + d.w / 2 - (p.x + p.w / 2), d.y + d.h / 2 - (p.y + p.h / 2));
  expect(dist).toBeGreaterThanOrEqual(64);
});

test('setState ignores seed, so getState().seed always matches the running RNG (F5)', async ({ page }) => {
  await page.goto('/?seed=42&manual=1');
  await page.waitForFunction(() => window.__nightProwl !== undefined);
  const s = await page.evaluate(() => window.__nightProwl.setState({ seed: 7, score: 5 }));
  expect(s.seed).toBe(42);
  expect(s.score).toBe(5);
});

// ---- v2 (M6) hook additions: ?level=N, setLevel(), new getState fields (AC 56) ----

test('getState has the v2 fields with their M6 values', async ({ page }) => {
  await page.goto('/?seed=42&manual=1');
  await page.waitForFunction(() => window.__nightProwl !== undefined);
  const s = await page.evaluate(() => window.__nightProwl.start());
  expect(s.banner).toBeNull();
  expect(s.darkness).toBe(false);
  expect(s.goldenFish).toBeNull();
  expect(s.goldenTimer).toBeNull();
  expect(s.events).toEqual(['start']);
  expect(s.audio).toEqual({ unlocked: false, muted: false, musicPlaying: false });
  expect(s.dogs[0].sprint).toBeNull();
  for (const it of s.items) expect(it.ttl).toBeNull();
});

test('?level=7 starts rounds at level 7 with score 450, 3 dogs, the sprinter and its banner', async ({ page }) => {
  await page.goto('/?seed=42&manual=1&level=7');
  await page.waitForFunction(() => window.__nightProwl !== undefined);
  const s = await page.evaluate(() => window.__nightProwl.start());
  expect([s.level, s.score, s.dogs.length]).toEqual([7, 450, 3]);
  expect(s.dogs[0].sprint.phase).toBe('roam');
  expect(s.banner.text).toBe('LEVEL 7: WATCH OUT, SPRINTER!');
});

for (const bad of ['0', '11', 'abc', '7.5', '-2']) {
  test(`?level=${bad} is ignored (rounds start at level 1)`, async ({ page }) => {
    await page.goto(`/?seed=42&manual=1&level=${bad}`);
    await page.waitForFunction(() => window.__nightProwl !== undefined);
    const s = await page.evaluate(() => window.__nightProwl.start());
    expect([s.level, s.score, s.dogs.length]).toEqual([1, 0, 1]);
  });
}

test('setLevel(8) in play: score 525, 4 dogs, banner, levelup event; ignored on the title', async ({ page }) => {
  await page.goto('/?seed=42&manual=1');
  await page.waitForFunction(() => window.__nightProwl !== undefined);
  const t = await page.evaluate(() => window.__nightProwl.setLevel(8));
  expect([t.mode, t.level]).toEqual(['title', 1]);
  await page.evaluate(() => window.__nightProwl.start());
  const s = await page.evaluate(() => window.__nightProwl.setLevel(8));
  expect([s.level, s.score, s.dogs.length]).toEqual([8, 525, 4]);
  expect(s.banner.text).toBe('LEVEL 8: ANOTHER DOG!');
  expect(s.events).toEqual(['levelup']);
});

// ---- v2 (M7): darkness, vanishing items, Golden Fish, win (Developer smoke; the
// Tester's win.spec.js / twists.spec.js go further) ----

import { createGame, startGame, update } from '../../src/game.js';

async function bootAt(page, query) {
  await page.goto(`/?seed=42&manual=1${query}`);
  await page.waitForFunction(() => window.__nightProwl !== undefined);
}
const hookCall = (page, fn, ...args) => page.evaluate(([f, a]) => window.__nightProwl[f](...a), [fn, args]);
const pixel = (page, x, y) =>
  page.evaluate(([x, y]) => [...document.getElementById('game').getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3), [x, y]);

/** Dogs and items into the bottom-left corner, cat in the middle, no banner. */
async function clearStage(page) {
  const s = await hookCall(page, 'getState');
  const dogs = s.dogs.map((d) => ({ ...d, x: 0, y: 224, vx: -1, vy: 1, turnTimer: 1e9, sprint: d.sprint ? { ...d.sprint, timer: 1e9 } : null }));
  const items = s.items.map((it, i) => ({ ...it, x: 20 + i * 14, y: 220 }));
  return hookCall(page, 'setState', { dogs, items, banner: null, player: { ...s.player, x: 152, y: 120, invuln: 0 } });
}

test('level 9 darkness: far pixels near-black, pixels near the cat unchanged, HUD unchanged (AC 40, 41)', async ({ page }) => {
  await bootAt(page, '&level=9');
  await hookCall(page, 'start');
  const s = await clearStage(page);
  expect(s.darkness).toBe(true);
  // Cat centre (160, 128). Far: (260, 200), ~123 px away. Near: (180, 140), ~23 px away, on grass.
  const far = await pixel(page, 260, 200);
  const near = await pixel(page, 180, 140);
  const hud = await pixel(page, 10, 8);
  for (const c of far) expect(c).toBeLessThanOrEqual(24);
  // The same frame with darkness off (level 8, same state).
  const off = await hookCall(page, 'setState', { level: 8, darkness: false });
  expect(off.darkness).toBe(false);
  const nearOff = await pixel(page, 180, 140);
  const farOff = await pixel(page, 260, 200);
  near.forEach((c, i) => expect(Math.abs(c - nearOff[i])).toBeLessThanOrEqual(8));
  expect(Math.max(...farOff)).toBeGreaterThan(24); // the far pixel really was darkened
  expect(await pixel(page, 10, 8)).toEqual(hud);
});

test('darkness changes only rendering: a hook-driven level 9 run matches update() in Node (AC 41)', async ({ page }) => {
  await bootAt(page, '&level=9');
  await hookCall(page, 'start');
  const inputs = Array.from({ length: 600 }, (_, i) => ({ right: i % 120 < 60, left: i % 120 >= 60, down: i % 90 < 45, up: i % 90 >= 45 }));
  const browser = await page.evaluate((inputs) => {
    for (const input of inputs) window.__nightProwl.step(1, input);
    return window.__nightProwl.getState();
  }, inputs);
  const node = startGame(createGame(42, { startLevel: 9 }));
  for (const input of inputs) update(node, input, 1 / 60);
  const { rng, ...plain } = node; // eslint-disable-line no-unused-vars
  const { audio, ...fromBrowser } = browser; // eslint-disable-line no-unused-vars
  expect(fromBrowser).toEqual(JSON.parse(JSON.stringify(plain)));
});

test('level 10: 2 items with ttl, a fading item blinks, Golden Fish after 120 steps (AC 42, 43)', async ({ page }) => {
  await bootAt(page, '&level=10');
  let s = await hookCall(page, 'start');
  expect(s.items).toHaveLength(2);
  for (const it of s.items) expect(it.ttl).toBe(4);
  expect(s.goldenFish).toBeNull();
  s = await clearStage(page);
  // Blink: an item at (100, 150) is drawn with ttl 2.0 and hidden at ttl 0.85.
  const at = (ttl) => hookCall(page, 'setState', { items: [{ ...s.items[0], x: 100, y: 150, ttl }, s.items[1]] });
  await at(2.0);
  const shown = await pixel(page, 106, 156);
  await at(0.85);
  const hidden = await pixel(page, 106, 156);
  expect(hidden).not.toEqual(shown);
  s = await hookCall(page, 'step', 119);
  expect(s.goldenFish).toBeNull();
  s = await hookCall(page, 'step', 1);
  expect(s.goldenFish).not.toBeNull();
});

test('catching the Golden Fish: +250, win screen, restart (AC 45, 47)', async ({ page }) => {
  await bootAt(page, '&level=10');
  await hookCall(page, 'start');
  let s = await hookCall(page, 'step', 120);
  expect(s.goldenFish).not.toBeNull();
  const before = s.score;
  s = await hookCall(page, 'setState', { goldenFish: { ...s.goldenFish, x: s.player.x + 2, y: s.player.y + 2 }, player: { ...s.player, invuln: 1 } });
  s = await hookCall(page, 'step', 1);
  expect(s.mode).toBe('win');
  expect(s.score).toBe(before + 250);
  expect(s.events).toEqual(['win']);
  const frozen = await hookCall(page, 'step', 30, { right: true });
  expect({ ...frozen, events: [] }).toEqual({ ...s, events: [] });
  s = await hookCall(page, 'start');
  expect([s.mode, s.level, s.lives]).toEqual(['playing', 10, 3]);
});

// ---- v2 (M8): audio (Developer smoke; the Tester's audio.spec.js goes further) ----

test('audio: locked until the first key, Enter unlocks with an audible meow, music on/off with the mode (AC 50, 51, 53)', async ({ page }) => {
  const errors = [];
  const requests = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(r.url()));
  await bootAt(page, '');
  let s = await hookCall(page, 'getState');
  expect(s.audio).toEqual({ unlocked: false, muted: false, musicPlaying: false });
  await page.keyboard.press('Enter');
  s = await hookCall(page, 'step', 1);
  expect(s.mode).toBe('playing');
  expect(s.audio.unlocked).toBe(true);
  expect(s.audio.musicPlaying).toBe(true);
  const log = await hookCall(page, 'audioLog');
  expect(log).toContainEqual(expect.objectContaining({ sound: 'meow', event: 'start', audible: true }));
  // Game over stops the music and plays the game-over sound.
  await hookCall(page, 'clearAudioLog');
  const st = await hookCall(page, 'getState');
  await hookCall(page, 'setState', { lives: 1, player: { ...st.player, invuln: 0 }, dogs: [{ ...st.dogs[0], x: st.player.x, y: st.player.y }] });
  s = await hookCall(page, 'step', 1);
  expect(s.mode).toBe('gameover');
  expect(s.audio.musicPlaying).toBe(false);
  expect((await hookCall(page, 'audioLog')).map((e) => e.sound)).toEqual(['woof', 'hiss', 'gameover']);
  // A new round starts the music again.
  s = await hookCall(page, 'start');
  expect(s.audio.musicPlaying).toBe(true);
  expect(errors).toEqual([]);
  expect(await page.locator('audio, video').count()).toBe(0);
  for (const url of requests) expect(url).not.toMatch(/\.(mp3|ogg|wav|m4a|aac|flac|webm)$/i);
});

test('audio: M toggles mute on any screen, changes the HUD icon, and never changes the game (AC 54)', async ({ page }) => {
  await bootAt(page, '');
  await page.keyboard.press('KeyM'); // also the unlocking key
  let s = await hookCall(page, 'getState');
  expect(s.audio.muted).toBe(true);
  expect(s.audio.unlocked).toBe(true);
  await page.keyboard.press('Enter');
  s = await hookCall(page, 'step', 1);
  const icon = () => page.evaluate(() => [...document.getElementById('game').getContext('2d').getImageData(306, 2, 10, 12).data].join(','));
  const mutedIcon = await icon();
  expect((await hookCall(page, 'audioLog')).find((e) => e.sound === 'meow').audible).toBe(false);
  const before = await hookCall(page, 'getState');
  await page.keyboard.press('KeyM');
  const after = await hookCall(page, 'getState');
  expect(after.audio.muted).toBe(false);
  expect(await icon()).not.toBe(mutedIcon);
  const strip = ({ audio, ...rest }) => rest; // eslint-disable-line no-unused-vars
  expect(strip(after)).toEqual(strip(before));
});
