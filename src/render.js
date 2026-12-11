// Rendering (DOM / canvas). Turns the pixel data from sprites.js into
// offscreen canvases once, then draws each frame from those.
// All draw positions are rounded to whole pixels so the art stays crisp.
import { CONFIG } from './config.js';
import { SPRITES, FONT, FONT_HEIGHT, textWidth } from './sprites.js';
import { formatTime } from './game.js';

const { WIDTH, HEIGHT, HUD_HEIGHT, PLAY_AREA } = CONFIG;

const TEXT = {
  main: '#e8e4ff',
  dim: '#9a93c9',
  accent: '#ffd36e',
  shadow: '#05040f',
};

// Fixed decoration layout (not random, so every round and screenshot looks the same).
const BUSHES = [
  [20, 196], [44, 204], [286, 48], [262, 210], [118, 40], [210, 132], [30, 100],
];
// Star pixels for the title screen sky.
const STARS = [
  [14, 10], [40, 30], [70, 14], [96, 40], [130, 8], [176, 22], [214, 12], [250, 36],
  [286, 18], [306, 44], [22, 58], [300, 70], [58, 78], [270, 92], [12, 120], [308, 128],
];

let cache = null; // pre-rendered sprites, background and title backdrop

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Draw a sprite's pixels into a new canvas (optionally mirrored left-right). */
function rasterize(sprite, flip = false) {
  const h = sprite.rows.length;
  const w = sprite.rows[0].length;
  const canvas = makeCanvas(w, h);
  const g = canvas.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = sprite.rows[y][x];
      if (ch === '.') continue;
      g.fillStyle = sprite.palette[ch];
      g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
    }
  }
  return canvas;
}

/** The garden: grass tiles, a fence along the top edge (CONFIG.FENCE_HEIGHT, same as the tile) and a few bushes. */
function buildGarden(img) {
  const canvas = makeCanvas(WIDTH, HEIGHT);
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = CONFIG.COLORS.background;
  g.fillRect(0, 0, WIDTH, HEIGHT);
  for (let ty = 0; ty < PLAY_AREA.h / 16; ty++) {
    for (let tx = 0; tx < WIDTH / 16; tx++) {
      // Mirror every other tile in a fixed pattern so the grass does not look tiled.
      const tile = (tx * 7 + ty * 3) % 2 ? img.grassFlip : img.grass;
      g.drawImage(tile, tx * 16, PLAY_AREA.y + ty * 16);
    }
  }
  for (let tx = 0; tx < WIDTH / 16; tx++) g.drawImage(img.fence, tx * 16, PLAY_AREA.y);
  for (const [x, y] of BUSHES) g.drawImage(img.bush, x, y);
  return canvas;
}

function buildCache() {
  const img = {};
  for (const [name, sprite] of Object.entries(SPRITES)) img[name] = rasterize(sprite);
  img.catLeft = rasterize(SPRITES.cat, true);
  img.dogLeft = rasterize(SPRITES.dog, true);
  img.goldenFishLeft = rasterize(SPRITES.goldenFish, true);
  img.goldenFishShineLeft = rasterize(SPRITES.goldenFishShine, true);
  img.grassFlip = rasterize(SPRITES.grass, true);
  img.garden = buildGarden(img);
  img.dark = makeCanvas(WIDTH, HEIGHT); // reused every frame for the darkness layer
  return img;
}

/** Prepare a 2D context for crisp pixel art and build the sprite cache. */
export function setupContext(ctx) {
  ctx.imageSmoothingEnabled = false;
  if (!cache) cache = buildCache();
  return ctx;
}

// ---------------------------------------------------------------------------
// Text (5-px-tall pixel font, variable width)
// ---------------------------------------------------------------------------

/** Draw `text` with the pixel font (variable-width glyphs). `scale` is a whole number. */
function drawText(ctx, text, x, y, color, scale = 1, shadow = true) {
  const str = String(text).toUpperCase();
  const pass = (ox, oy, fill) => {
    ctx.fillStyle = fill;
    let gx = x;
    for (const ch of str) {
      const glyph = FONT[ch];
      if (!glyph) continue;
      for (let row = 0; row < FONT_HEIGHT; row++) {
        for (let col = 0; col < glyph[row].length; col++) {
          if (glyph[row][col] === '#') ctx.fillRect(gx + col * scale + ox, y + row * scale + oy, scale, scale);
        }
      }
      gx += (glyph[0].length + 1) * scale;
    }
  };
  if (shadow) pass(scale, scale, TEXT.shadow);
  pass(0, 0, color);
}

function centerText(ctx, text, y, color, scale = 1) {
  const x = Math.round((WIDTH - textWidth(text) * scale) / 2);
  drawText(ctx, text, x, y, color, scale);
}

// ---------------------------------------------------------------------------
// Scene pieces
// ---------------------------------------------------------------------------

function drawHud(ctx, state, muted) {
  ctx.fillStyle = CONFIG.COLORS.hud;
  ctx.fillRect(0, 0, WIDTH, HUD_HEIGHT);
  const textY = Math.round((HUD_HEIGHT - FONT_HEIGHT) / 2);
  drawText(ctx, `SCORE ${state.score}`, 4, textY, TEXT.main);

  // Lives as hearts: full for remaining lives, dim for lost ones.
  for (let i = 0; i < CONFIG.START_LIVES; i++) {
    const icon = i < state.lives ? cache.heart : cache.heartEmpty;
    ctx.drawImage(icon, 96 + i * 10, 5);
  }

  ctx.drawImage(cache.moon, Math.round((WIDTH - cache.moon.width) / 2), 2);

  // (v2) Speaker icon at the far right, the level just left of it.
  const speaker = muted ? cache.speakerOff : cache.speakerOn;
  ctx.drawImage(speaker, WIDTH - 4 - speaker.width, Math.round((HUD_HEIGHT - speaker.height) / 2));
  const level = `LEVEL ${state.level}`;
  drawText(ctx, level, WIDTH - 4 - speaker.width - 6 - textWidth(level), textY, TEXT.accent);
}

function drawItems(ctx, state) {
  for (const item of state.items) {
    // (v2) Level 10: an item blinks during its last second before it vanishes.
    const fading = item.ttl !== null && item.ttl !== undefined && item.ttl <= CONFIG.VANISH.BLINK_LAST;
    if (fading && Math.floor(item.ttl / CONFIG.BLINK_INTERVAL) % 2 === 0) continue;
    const img = cache[item.type];
    // Centre the sprite on the item rect.
    ctx.drawImage(img, Math.round(item.x + (item.w - img.width) / 2), Math.round(item.y + (item.h - img.height) / 2));
  }
}

function drawDogs(ctx, state) {
  for (const dog of state.dogs) {
    // A warning sprinter stands still (vx = 0), so it faces the cat instead.
    const warning = dog.sprint && dog.sprint.phase === 'warn';
    const faceLeft = warning ? state.player.x < dog.x : dog.vx < 0;
    const img = faceLeft ? cache.dogLeft : cache.dog;
    ctx.drawImage(img, Math.round(dog.x + (dog.w - img.width) / 2), Math.round(dog.y + (dog.h - img.height) / 2));
  }
}

/**
 * (v2) The sprinter's "!" bubble while it winds up (warn phase). Drawn above
 * the dog, or below it when the dog is right under the HUD.
 */
function drawSprinterWarning(ctx, state) {
  for (const dog of state.dogs) {
    if (!dog.sprint || dog.sprint.phase !== 'warn') continue;
    const img = cache.alert;
    const x = Math.round(dog.x + (dog.w - img.width) / 2);
    let y = Math.round(dog.y) - img.height - 1;
    if (y < HUD_HEIGHT) y = Math.round(dog.y + dog.h + 1);
    ctx.drawImage(img, x, y);
  }
}

/** (v2) Level banner: pixel-font text centred on a dark strip near the top of the garden. */
function drawBanner(ctx, state) {
  if (!state.banner) return;
  const text = state.banner.text;
  // 2x when it fits with a margin, otherwise 1x.
  const scale = textWidth(text) * 2 <= WIDTH - 16 ? 2 : 1;
  const h = FONT_HEIGHT * scale + 10;
  const y = PLAY_AREA.y + 24;
  // Half-transparent so dogs and the cat under the strip stay visible (K3);
  // the text's drop shadow keeps it readable.
  ctx.fillStyle = 'rgba(5, 4, 20, 0.5)';
  ctx.fillRect(0, y, WIDTH, h);
  ctx.fillStyle = TEXT.accent;
  ctx.fillRect(0, y, WIDTH, 1);
  ctx.fillRect(0, y + h - 1, WIDTH, 1);
  centerText(ctx, text, y + 5, TEXT.accent, scale);
}

function drawPlayer(ctx, state) {
  const p = state.player;
  // Blink while invulnerable: hidden for every other BLINK_INTERVAL slice.
  if (p.invuln > 0 && Math.floor(p.invuln / CONFIG.BLINK_INTERVAL) % 2 === 0) return;
  const img = p.facing === 'left' ? cache.catLeft : cache.cat;
  ctx.drawImage(img, Math.round(p.x + (p.w - img.width) / 2), Math.round(p.y + (p.h - img.height) / 2));
}

/** Darken the scene behind menu text. */
function dim(ctx, alpha) {
  ctx.fillStyle = `rgba(5, 4, 20, ${alpha})`;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

const TITLE_HORIZON = 72; // the fence line on the title screen; sky above, garden below

function drawTitle(ctx) {
  // Night sky with stars and a big moon.
  ctx.fillStyle = CONFIG.COLORS.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#c9c4e8';
  for (const [x, y] of STARS) if (y < TITLE_HORIZON - 2) ctx.fillRect(x, y, 1, 1);
  ctx.drawImage(cache.moon, 266, 10, cache.moon.width * 3, cache.moon.height * 3);

  // The garden (starting with its fence row) below the horizon, slightly dimmed.
  ctx.drawImage(cache.garden, 0, PLAY_AREA.y, WIDTH, HEIGHT - TITLE_HORIZON, 0, TITLE_HORIZON, WIDTH, HEIGHT - TITLE_HORIZON);
  ctx.fillStyle = 'rgba(5, 4, 20, 0.35)';
  ctx.fillRect(0, TITLE_HORIZON + 16, WIDTH, HEIGHT - TITLE_HORIZON - 16);

  centerText(ctx, 'NIGHT PROWL', 22, TEXT.accent, 4);
  // The calico at 4x (a whole number) so it reads clearly on the title screen.
  ctx.drawImage(cache.cat, Math.round((WIDTH - 64) / 2), 96, 64, 64);
  centerText(ctx, 'ARROWS / WASD TO MOVE    M: SOUND', 166, TEXT.main);
  centerText(ctx, 'COLLECT FISH AND YARN. AVOID THE DOGS!', 177, TEXT.dim);
  centerText(ctx, 'CATCH THE GOLDEN FISH AT LEVEL 10', 188, TEXT.accent);
  centerText(ctx, 'PRESS ENTER OR SPACE TO START', 206, TEXT.main, 2);
}

function drawGameOver(ctx, state) {
  dim(ctx, 0.6);
  centerText(ctx, 'GAME OVER', 64, TEXT.accent, 4);
  centerText(ctx, `FINAL SCORE ${state.score}`, 110, TEXT.main, 2);
  centerText(ctx, `LEVEL ${state.level}`, 130, TEXT.dim);
  centerText(ctx, 'PRESS ENTER OR SPACE TO PLAY AGAIN', 160, TEXT.main);
}

function drawWin(ctx, state) {
  dim(ctx, 0.75); // a bit darker than game over: the big fish sits over the play area
  centerText(ctx, 'YOU WIN!', 52, TEXT.accent, 4);
  const fish = cache.goldenFishShine;
  ctx.drawImage(fish, Math.round((WIDTH - fish.width * 3) / 2), 82, fish.width * 3, fish.height * 3);
  centerText(ctx, `FINAL SCORE ${state.score}`, 126, TEXT.main, 2);
  centerText(ctx, `LIVES LEFT ${state.lives}    TIME ${formatTime(state.time)}`, 146, TEXT.main);
  centerText(ctx, 'PRESS ENTER OR SPACE TO PLAY AGAIN', 172, TEXT.main);
}

/**
 * (v2) Level 9+: an almost-black layer over the play area with a clear circle
 * around the cat. The outer DARKNESS.EDGE px of the circle are half dark, a
 * stepped edge that suits the pixel art. Rendering only; logic is unaffected.
 */
function drawDarkness(ctx, state) {
  const D = CONFIG.DARKNESS;
  const g = cache.dark.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, WIDTH, HEIGHT);
  g.fillStyle = `rgba(0, 0, 0, ${D.ALPHA})`;
  g.fillRect(PLAY_AREA.x, PLAY_AREA.y, PLAY_AREA.w, PLAY_AREA.h);
  const p = state.player;
  const cx = Math.round(p.x + p.w / 2);
  const cy = Math.round(p.y + p.h / 2);
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0, 0, 0, 0.5)';
  g.beginPath();
  g.arc(cx, cy, D.VISION_RADIUS, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#000';
  g.beginPath();
  g.arc(cx, cy, D.VISION_RADIUS - D.EDGE, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'source-over';
  ctx.drawImage(cache.dark, 0, 0);
}

/** (v2) The Golden Fish with a soft glow, shimmering between two palettes. Drawn above the darkness. */
function drawGoldenFish(ctx, state) {
  const fish = state.goldenFish;
  if (!fish) return;
  const x = Math.round(fish.x);
  const y = Math.round(fish.y);
  ctx.fillStyle = 'rgba(255, 214, 90, 0.22)';
  ctx.fillRect(x - 2, y - 1, fish.w + 4, fish.h + 2);
  ctx.fillRect(x - 1, y - 2, fish.w + 2, fish.h + 4);
  const shine = Math.floor(state.time / 0.15) % 2 === 0;
  const name = (shine ? 'goldenFishShine' : 'goldenFish') + (fish.vx < 0 ? 'Left' : '');
  ctx.drawImage(cache[name], x, y);
}

/**
 * Draw one frame for the current state.
 * @param {{ muted?: boolean }} [view] non-game display state (the mute icon).
 */
export function draw(state, ctx, view = {}) {
  if (!cache) setupContext(ctx);
  ctx.imageSmoothingEnabled = false;
  if (state.mode === 'title') {
    drawTitle(ctx);
    return;
  }
  ctx.drawImage(cache.garden, 0, 0);
  drawItems(ctx, state);
  drawDogs(ctx, state);
  drawPlayer(ctx, state);
  if (state.darkness) drawDarkness(ctx, state);
  // Overlays, all above the darkness: Golden Fish, HUD, banner, "!" markers.
  drawGoldenFish(ctx, state);
  drawHud(ctx, state, view.muted);
  if (state.mode === 'playing') drawBanner(ctx, state);
  drawSprinterWarning(ctx, state);
  if (state.mode === 'gameover') drawGameOver(ctx, state);
  if (state.mode === 'win') drawWin(ctx, state);
}
