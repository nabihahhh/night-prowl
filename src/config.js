// Game constants. Pure data: no DOM access, safe to import from Node.
// All sizes are in logical pixels (the canvas is 320x240, scaled up by CONFIG.SCALE, see main.js).
// All speeds are in logical pixels per second; all times are in seconds.

function deepFreeze(obj) {
  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object') deepFreeze(value);
  }
  return Object.freeze(obj);
}

const WIDTH = 320;
const HEIGHT = 240;
const HUD_HEIGHT = 16;

export const CONFIG = deepFreeze({
  // Logical canvas size and the display scale factor (whole number for crisp
  // pixels). main.js sets the canvas CSS size to WIDTH*SCALE x HEIGHT*SCALE.
  WIDTH,
  HEIGHT,
  SCALE: 3,

  // The HUD strip occupies the top of the canvas; the play area is everything below it.
  HUD_HEIGHT,
  PLAY_AREA: { x: 0, y: HUD_HEIGHT, w: WIDTH, h: HEIGHT - HUD_HEIGHT },
  // The fence row drawn along the top of the play area. Purely visual for the
  // cat and dogs, but items only spawn below it.
  FENCE_HEIGHT: 16,

  // Fixed simulation step (60 updates per second).
  DT: 1 / 60,
  // Upper bound on real time handled in a single animation frame. Prevents a
  // "spiral of death" after the tab was in the background.
  MAX_FRAME_TIME: 0.25,

  // Player (the calico cat).
  PLAYER_SIZE: 16,
  PLAYER_SPEED: 90,
  START_LIVES: 3,

  // Collectibles.
  ITEM_SIZE: 12,
  ITEM_CAP: 3, // number of items kept on screen during play
  ITEM_POINTS: { fish: 10, yarn: 25 },
  YARN_CHANCE: 0.3, // probability that a newly spawned item is yarn instead of fish
  ITEM_SPAWN_MARGIN: 8, // extra clearance between a new item and the player
  ITEM_SPAWN_TRIES: 100,
  ITEM_FALLBACK_GRID: 4, // grid step (px) for the deterministic fallback search

  // Lives and hits.
  INVULN_TIME: 1.5, // seconds of invulnerability after a hit
  BLINK_INTERVAL: 0.1, // the cat is hidden/shown every 0.1 s while invulnerable

  // Levels: level = 1 + floor(score / LEVEL_POINTS), capped at MAX_LEVEL.
  // v2: 75 points per level (was 100 in v1), so level 10 starts at 675.
  LEVEL_POINTS: 75,
  MAX_LEVEL: 10,

  // Dogs.
  DOG_SIZE: 16,
  // Speed at level 1. Tuned in T5.1: 45 -> 93.6 px/s at level 10, just faster
  // than the cat (90), so late levels force dodging instead of outrunning.
  DOG_BASE_SPEED: 45,
  DOG_SPEED_STEP: 0.12, // speed = base * (1 + step * (level - 1))
  // Dog count by level: the entry with the highest `level` <= current level wins.
  DOG_COUNTS: [
    { level: 1, count: 1 },
    { level: 3, count: 2 },
    { level: 6, count: 3 },
    { level: 8, count: 4 }, // v2 twist: a 4th dog
  ],
  DOG_TURN_MIN: 1.5, // seconds between random direction changes (min)
  DOG_TURN_MAX: 3.5, // (max)
  DOG_SPAWN_MIN_DIST: 64, // min centre-to-centre distance from the player when a dog spawns
  DOG_SPAWN_TRIES: 50,
  // A new dog never runs straight at the cat: its first heading is turned
  // 50-80 degrees (random side) away from the line to the cat. This gives the
  // player a fair opening at round start (T5.1).
  DOG_AIM_OFFSET_MIN_DEG: 50,
  DOG_AIM_OFFSET_MAX_DEG: 80,
  // Contact needs real overlap: cat and dog boxes are shrunk by this many
  // pixels per side for the hit test only (16x16 -> 12x12). Movement, bounds
  // and item pickup still use the full 16x16 boxes.
  HIT_INSET: 2,

  // ---- v2 twists (levels 7-10). They accumulate: level 10 has all of them. ----
  // The level at which each twist switches on.
  TWISTS: {
    SPRINTER: 7,
    FOURTH_DOG: 8, // the dog itself comes from DOG_COUNTS above
    DARKNESS: 9, // same as DARKNESS.LEVEL below
    VANISHING: 10, // same as VANISH.LEVEL below
    GOLDEN: 10,
  },
  // Banner shown for BANNER_TIME seconds when a round first reaches a level.
  BANNER_TIME: 2.5,
  BANNERS: {
    7: 'LEVEL 7: WATCH OUT, SPRINTER!',
    8: 'LEVEL 8: ANOTHER DOG!',
    9: 'LEVEL 9: LIGHTS OUT!',
    10: 'LEVEL 10: CATCH THE GOLDEN FISH!',
  },
  // Sprinter cycle on dogs[0]: roam (random 4-6 s) -> warn (stand still with a
  // "!", 0.75 s) -> charge (straight at where the cat was, 1.6x speed, 1 s or
  // until it hits a wall) -> roam again.
  SPRINTER: {
    INTERVAL_MIN: 4,
    INTERVAL_MAX: 6,
    WARN_TIME: 0.75,
    CHARGE_TIME: 1.0,
    CHARGE_SPEED_MULT: 1.6,
  },
  // Level 9+: only a circle around the cat is visible. Rendering only.
  DARKNESS: {
    LEVEL: 9,
    VISION_RADIUS: 64, // px, around the cat's centre
    EDGE: 4, // the outer EDGE px of the circle are half dark (a stepped, pixel-art edge)
    ALPHA: 0.92, // opacity of the dark layer
  },
  // Level 10: items vanish after a while and are worth double.
  VANISH: {
    LEVEL: 10,
    ITEM_CAP: 2,
    ITEM_TTL: 4.0, // seconds
    BLINK_LAST: 1.0, // items blink during their last second
    POINTS_MULT: 2,
  },
  // Level 10: the Golden Fish. Catch it to win.
  GOLDEN: {
    SIZE: 12,
    SPAWN_DELAY: 2.0, // seconds after level 10 begins (and right away after an escape)
    SPAWN_MIN_DIST: 96, // centre to centre from the cat
    SPAWN_TRIES: 200,
    WANDER_SPEED: 30,
    FLEE_RADIUS: 80, // flees when the cat's centre is this close
    FLEE_SPEED: 72, // 0.8 x PLAYER_SPEED: catchable, but only by cornering it
    JINK_MIN: 0.6, // seconds between jink / wander-heading re-rolls
    JINK_MAX: 1.2,
    JINK_DEG: 45, // flee heading is turned by up to +/- this many degrees
    POINTS: 250,
  },

  // Colours used by the night scene.
  COLORS: {
    background: '#0b0a24',
    hud: '#05040f',
    hudText: '#e8e4ff',
  },
});

export default CONFIG;
