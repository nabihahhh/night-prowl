// Captures the README media: screenshots + a short gameplay GIF.
// Run by the Tester with `npm run media` (needs `npm install` and
// `npx playwright install chromium` first).
//
//   node tools/capture-media.js [--out docs/media] [--seed 42] [--port 8091]
//
// Writes:  title.png, gameplay.png, gameover.png (960x720, the in-game 3x view)
//          gameplay.gif (640x480, 15 fps, 8 s, shows items being collected)
//
// How it works: it starts tools/serve.js on its own port, opens the game in
// headless Chromium with ?manual=1 and a fixed seed, and drives it only through
// window.__nightProwl (step/start/setState), so every run gives the same media.
// Frames are read from the canvas at its logical 320x240 size and scaled up
// with nearest-neighbour in Node, so the pixel art stays crisp.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import gifencPkg from 'gifenc';
import pngjsPkg from 'pngjs';

const { GIFEncoder, quantize, applyPalette } = gifencPkg;
const { PNG } = pngjsPkg;

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

// ---- Options ---------------------------------------------------------------
function option(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const OUT = resolve(ROOT, option('out', 'docs/media'));
const SEED = Number(option('seed', 42));
const PORT = Number(option('port', 8091));

const GIF_SCALE = 2; // 320x240 -> 640x480
const PNG_SCALE = 3; // 320x240 -> 960x720 (same as the page)
const GIF_FPS = 15;
const GIF_SECONDS = 8; // AC 33: 10 s or shorter
const STEPS_PER_GIF_FRAME = 60 / GIF_FPS; // game runs at 60 steps per second
const MAX_GIF_BYTES = 5 * 1024 * 1024; // AC 33: 5 MB or smaller

// ---- Helpers ---------------------------------------------------------------

/** Start the static server and resolve once it answers. */
async function startServer() {
  const child = spawn(process.execPath, [join(ROOT, 'tools/serve.js')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://localhost:${PORT}/`);
      if (res.ok) return child;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill();
  throw new Error(`server did not start on port ${PORT}`);
}

/** Read the canvas at its logical size as { width, height, data: RGBA }. */
async function grab(page) {
  const dataUrl = await page.evaluate(() => document.getElementById('game').toDataURL('image/png'));
  return PNG.sync.read(Buffer.from(dataUrl.split(',')[1], 'base64'));
}

/** Nearest-neighbour upscale of an RGBA image by a whole number. */
function upscale(img, k) {
  const w = img.width * k;
  const h = img.height * k;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const src = (Math.floor(y / k) * img.width + Math.floor(x / k)) * 4;
      img.data.copy(out, (y * w + x) * 4, src, src + 4);
    }
  }
  return { width: w, height: h, data: out };
}

function savePng(img, name) {
  const png = new PNG({ width: img.width, height: img.height });
  img.data.copy(png.data);
  const file = join(OUT, name);
  writeFileSync(file, PNG.sync.write(png));
  console.log(`wrote ${file}`);
}

const centre = (r) => [r.x + r.w / 2, r.y + r.h / 2];

/**
 * A tiny autopilot for the recording: head for the nearest item and steer
 * away from any dog that gets close. Not part of the game.
 */
function autopilot(state) {
  const [px, py] = centre(state.player);
  let tx = 0;
  let ty = 0;
  const target = state.items
    .map((it) => centre(it))
    .sort((a, b) => Math.hypot(a[0] - px, a[1] - py) - Math.hypot(b[0] - px, b[1] - py))[0];
  if (target) [tx, ty] = [target[0] - px, target[1] - py];
  for (const dog of state.dogs) {
    const [dx, dy] = centre(dog);
    const dist = Math.hypot(dx - px, dy - py) || 1;
    if (dist < 40) {
      tx += ((px - dx) / dist) * 160;
      ty += ((py - dy) / dist) * 160;
    }
  }
  return { left: tx < -2, right: tx > 2, up: ty < -2, down: ty > 2 };
}

// ---- Main ------------------------------------------------------------------
async function main() {
  mkdirSync(OUT, { recursive: true });
  const server = await startServer();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
    await page.goto(`http://localhost:${PORT}/?seed=${SEED}&manual=1`);
    await page.waitForFunction(() => window.__nightProwl !== undefined);
    const hook = (fn, ...args) => page.evaluate(([f, a]) => window.__nightProwl[f](...a), [fn, args]);

    // 1. Title screen.
    savePng(upscale(await grab(page), PNG_SCALE), 'title.png');

    // 2. Gameplay GIF from the start of a round (collects items on the way).
    let state = await hook('start');
    const gif = GIFEncoder();
    const startScore = state.score;
    let midShot = null;
    const totalFrames = GIF_FPS * GIF_SECONDS;
    for (let f = 0; f < totalFrames; f++) {
      state = await hook('step', STEPS_PER_GIF_FRAME, autopilot(state));
      const frame = upscale(await grab(page), GIF_SCALE);
      const palette = quantize(frame.data, 256);
      gif.writeFrame(applyPalette(frame.data, palette), frame.width, frame.height, {
        palette,
        delay: Math.round(1000 / GIF_FPS),
      });
      // 3. Gameplay screenshot about halfway through: cat, items and dog(s) on screen.
      if (!midShot && f >= totalFrames / 2 && state.player.invuln === 0) {
        midShot = upscale(await grab(page), PNG_SCALE);
      }
      if (state.mode !== 'playing') break;
    }
    gif.finish();
    const bytes = gif.bytes();
    writeFileSync(join(OUT, 'gameplay.gif'), bytes);
    console.log(`wrote ${join(OUT, 'gameplay.gif')} (${(bytes.length / 1024).toFixed(0)} KB, score ${startScore} -> ${state.score})`);
    if (midShot) savePng(midShot, 'gameplay.png');

    // 4. Game-over screen: last life, dog on the cat, one step.
    state = await hook('getState');
    if (state.mode === 'playing') {
      const dog = { ...state.dogs[0], x: state.player.x, y: state.player.y };
      await hook('setState', { lives: 1, player: { ...state.player, invuln: 0 }, dogs: [dog, ...state.dogs.slice(1)] });
      state = await hook('step', 1, {});
    }
    savePng(upscale(await grab(page), PNG_SCALE), 'gameover.png');

    // Checks for AC 33.
    const problems = [];
    if (!midShot) problems.push('no gameplay screenshot was taken');
    if (state.mode !== 'gameover') problems.push('could not reach the game-over screen');
    if (bytes.length > MAX_GIF_BYTES) problems.push(`GIF is larger than 5 MB (${bytes.length} bytes)`);
    if (state.score <= startScore) problems.push('no item was collected during the GIF');
    if (problems.length) {
      console.error(`capture-media: ${problems.join('; ')}`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
