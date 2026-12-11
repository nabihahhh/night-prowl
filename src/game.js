// Core game logic. Pure: no window, document or canvas access, so Node can
// import it for unit tests. All randomness goes through the seeded state.rng,
// so the same seed and the same input sequence always give the same game.
//
// Contents: mode state machine (title -> playing -> gameover or win ->
// playing), player movement, items and scoring, dogs, lives with
// invulnerability, and the score-based difficulty ramp (level, dog speed,
// dog count).
// v2 (M6): 75-point levels, the twist framework (twistsFor / bannerFor),
// level banners, the sprinter cycle on dogs[0], the 4th dog, and
// state.events: the names of game events that happened during the last
// update(), for main.js to pass on (to the audio module in M8). Game logic
// never calls audio itself.
// v2 (M7): darkness flag (level 9+, rendering only), vanishing items and
// double points (level 10), the Golden Fish (level 10) and the win.
import { CONFIG } from './config.js';
import { createRng } from './rng.js';
import { rectsOverlap, clampRectInside, expandRect, centerDistance } from './collision.js';

// Tolerance for float drift when counting down timers in DT steps
// (1.5 - 90 * (1/60) is not exactly 0 in floating point).
const EPSILON = 1e-9;

// ---------------------------------------------------------------------------
// Difficulty ramp (pure functions of score / level)
// ---------------------------------------------------------------------------

/** Level for a score: 1 + floor(score / LEVEL_POINTS) (75 in v2), capped at MAX_LEVEL. */
export function levelFor(score) {
  const level = 1 + Math.floor(Math.max(0, score) / CONFIG.LEVEL_POINTS);
  return Math.min(CONFIG.MAX_LEVEL, level);
}

/** Dog speed (px/s) at a level: base * (1 + 0.12 * (level - 1)). */
export function dogSpeedFor(level) {
  return CONFIG.DOG_BASE_SPEED * (1 + CONFIG.DOG_SPEED_STEP * (level - 1));
}

/** Number of dogs at a level: 1 at levels 1-2, 2 at 3-5, 3 at 6-7, 4 at 8+. */
export function dogCountFor(level) {
  let count = 0;
  for (const entry of CONFIG.DOG_COUNTS) {
    if (level >= entry.level) count = entry.count;
  }
  return count;
}

/**
 * Which twists are active at a level. They switch on at their CONFIG.TWISTS
 * level and stay on, so level 10 has all of them.
 * @returns {{ sprinter:boolean, fourthDog:boolean, darkness:boolean, vanishing:boolean, golden:boolean }}
 */
export function twistsFor(level) {
  const T = CONFIG.TWISTS;
  return {
    sprinter: level >= T.SPRINTER,
    fourthDog: level >= T.FOURTH_DOG,
    darkness: level >= T.DARKNESS,
    vanishing: level >= T.VANISHING,
    golden: level >= T.GOLDEN,
  };
}

/** Banner text for a level (levels 7-10), or null when the level has none. */
export function bannerFor(level) {
  return CONFIG.BANNERS[level] ?? null;
}

/** Play time as m:ss for the win screen (e.g. 192.4 s -> "3:12"). */
export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Score at which a level starts: LEVEL_POINTS * (level - 1). */
export function scoreForLevel(level) {
  return CONFIG.LEVEL_POINTS * (level - 1);
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

/** Player starting position: centred in the play area. */
function startPosition() {
  const { PLAY_AREA, PLAYER_SIZE } = CONFIG;
  return {
    x: Math.round(PLAY_AREA.x + (PLAY_AREA.w - PLAYER_SIZE) / 2),
    y: Math.round(PLAY_AREA.y + (PLAY_AREA.h - PLAYER_SIZE) / 2),
  };
}

function createPlayer() {
  const { x, y } = startPosition();
  return { x, y, w: CONFIG.PLAYER_SIZE, h: CONFIG.PLAYER_SIZE, facing: 'right', invuln: 0 };
}

/** A valid start level (integer 1..MAX_LEVEL) or 1. */
function normaliseLevel(n) {
  const level = Number(n);
  return Number.isInteger(level) && level >= 1 && level <= CONFIG.MAX_LEVEL ? level : 1;
}

/**
 * Create a fresh game in `title` mode.
 * @param {number} seed RNG seed; the same seed gives the same round.
 * @param {{ startLevel?: number }} [options] startLevel (1-10, from ?level=N)
 *   makes every round of this game start at that level; invalid values mean 1.
 */
export function createGame(seed = 1, options = {}) {
  const rng = createRng(seed);
  return {
    mode: 'title',
    seed: rng.seed,
    startLevel: normaliseLevel(options.startLevel ?? 1),
    score: 0,
    lives: CONFIG.START_LIVES,
    level: 1,
    time: 0,
    player: createPlayer(),
    items: [],
    dogs: [],
    banner: null,
    darkness: false,
    goldenFish: null,
    goldenTimer: null,
    events: [],
    rng,
  };
}

/**
 * Start (or restart) a round: reset score, lives, player, items and dogs.
 * Normally the round starts at level 1 with score 0 and exactly one dog. With
 * a start level N (?level=N) it starts at level N with score 75 * (N - 1),
 * that level's dog count and twists, and its banner (if it has one); no
 * `levelup` event fires for this jump.
 * Appends the `start` event (update() clears the list before calling this).
 * The RNG is NOT reseeded, so a restart continues the seeded sequence; the
 * whole session stays deterministic for a given seed and input sequence.
 */
export function startGame(state) {
  const level = normaliseLevel(state.startLevel ?? 1);
  state.mode = 'playing';
  state.score = scoreForLevel(level);
  state.lives = CONFIG.START_LIVES;
  state.level = level;
  state.time = 0;
  state.player = createPlayer();
  state.items = [];
  state.dogs = [];
  const text = bannerFor(level);
  state.banner = text ? { text, timeLeft: CONFIG.BANNER_TIME } : null;
  state.darkness = false;
  state.goldenFish = null;
  state.goldenTimer = null;
  if (!Array.isArray(state.events)) state.events = [];
  state.events.push('start');
  fillItems(state);
  syncLevel(state);
  applyTwists(state, 0);
  return state;
}

/**
 * Jump to a level during play (hook / tests): set the score to the level's
 * threshold and apply the change at once (level, dog speed and count,
 * sprinter, banner, `levelup` event). Only works in `playing` mode.
 */
export function setLevel(state, n) {
  if (state.mode !== 'playing') return state;
  const level = Number(n);
  if (!Number.isInteger(level) || level < 1 || level > CONFIG.MAX_LEVEL) return state;
  state.score = scoreForLevel(level);
  syncLevel(state);
  return state;
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

/** True when an item rect at (x, y) is free: clear of the player zone and other items. */
function itemSpotFree(state, rect, keepClear) {
  return !rectsOverlap(rect, keepClear) && !state.items.some((other) => rectsOverlap(rect, other));
}

/**
 * Spawn one item at a free spot in the play area, below the fence row at the
 * top (items never sit on the fence rails). It never overlaps the player
 * (plus a small margin) or another item.
 *
 * 1. Up to ITEM_SPAWN_TRIES random positions (the normal path).
 * 2. If all fail, a deterministic grid search for the free spot farthest from
 *    the player (practically unreachable with 3 items in 320x224).
 * 3. If even the grid has no free spot (only possible if the area is packed
 *    with items, which the game never does), the farthest corner is used; it
 *    still never overlaps the player but may overlap another item.
 */
export function spawnItem(state) {
  const { PLAY_AREA, ITEM_SIZE, YARN_CHANCE, ITEM_SPAWN_MARGIN, ITEM_SPAWN_TRIES, ITEM_FALLBACK_GRID } = CONFIG;
  const { rng, player } = state;
  const type = rng.next() < YARN_CHANCE ? 'yarn' : 'fish';
  const keepClear = expandRect(player, ITEM_SPAWN_MARGIN);
  const maxX = PLAY_AREA.x + PLAY_AREA.w - ITEM_SIZE;
  const minY = PLAY_AREA.y + CONFIG.FENCE_HEIGHT;
  const maxY = PLAY_AREA.y + PLAY_AREA.h - ITEM_SIZE;
  // ttl = seconds left at level 10 (vanishing items), null below.
  const ttl = twistsFor(state.level).vanishing ? CONFIG.VANISH.ITEM_TTL : null;
  const make = (x, y) => ({ type, x, y, w: ITEM_SIZE, h: ITEM_SIZE, ttl });

  let item = null;
  for (let i = 0; i < ITEM_SPAWN_TRIES && !item; i++) {
    const candidate = make(rng.int(PLAY_AREA.x, maxX), rng.int(minY, maxY));
    if (itemSpotFree(state, candidate, keepClear)) item = candidate;
  }

  if (!item) {
    let best = -1;
    for (let y = minY; y <= maxY; y += ITEM_FALLBACK_GRID) {
      for (let x = PLAY_AREA.x; x <= maxX; x += ITEM_FALLBACK_GRID) {
        const candidate = make(x, y);
        if (!itemSpotFree(state, candidate, keepClear)) continue;
        const d = centerDistance(candidate, player);
        if (d > best) {
          best = d;
          item = candidate;
        }
      }
    }
  }

  if (!item) {
    const pcx = player.x + player.w / 2;
    const pcy = player.y + player.h / 2;
    item = make(
      pcx < PLAY_AREA.x + PLAY_AREA.w / 2 ? maxX : PLAY_AREA.x,
      pcy < PLAY_AREA.y + PLAY_AREA.h / 2 ? maxY : minY,
    );
  }

  state.items.push(item);
  return item;
}

/** Items kept on screen: ITEM_CAP (3), or VANISH.ITEM_CAP (2) at level 10. */
export function itemCapFor(level) {
  return twistsFor(level).vanishing ? CONFIG.VANISH.ITEM_CAP : CONFIG.ITEM_CAP;
}

/** Spawn items until the on-screen count reaches the cap for the level. */
export function fillItems(state) {
  while (state.items.length < itemCapFor(state.level)) spawnItem(state);
}

/**
 * Level 10: count item lifetimes down, remove expired items and refill to the
 * cap in the same update. Below level 10 items have ttl = null and never expire.
 */
function tickItems(state, dt) {
  if (!twistsFor(state.level).vanishing) return;
  const before = state.items.length;
  for (const item of state.items) {
    if (item.ttl !== null) item.ttl -= dt;
  }
  state.items = state.items.filter((item) => item.ttl === null || item.ttl > EPSILON);
  if (state.items.length < before) fillItems(state);
}

// ---------------------------------------------------------------------------
// Dogs
// ---------------------------------------------------------------------------

/** Bounds for a dog's top-left corner so it stays fully inside the play area. */
function dogBounds() {
  const { PLAY_AREA, DOG_SIZE } = CONFIG;
  return {
    minX: PLAY_AREA.x,
    maxX: PLAY_AREA.x + PLAY_AREA.w - DOG_SIZE,
    minY: PLAY_AREA.y,
    maxY: PLAY_AREA.y + PLAY_AREA.h - DOG_SIZE,
  };
}

/** Point a dog along `angle` (radians) at `speed` px/s. */
function setHeading(dog, angle, speed) {
  dog.vx = Math.cos(angle) * speed;
  dog.vy = Math.sin(angle) * speed;
}

/**
 * Spawn a dog at a random point on a screen edge, at least DOG_SPAWN_MIN_DIST
 * (centre to centre) from the player, heading into the garden but not
 * straight at the player.
 */
export function spawnDog(state) {
  const {
    DOG_SIZE, DOG_SPAWN_MIN_DIST, DOG_SPAWN_TRIES, DOG_TURN_MIN, DOG_TURN_MAX,
    DOG_AIM_OFFSET_MIN_DEG, DOG_AIM_OFFSET_MAX_DEG,
  } = CONFIG;
  const { rng, player } = state;
  const b = dogBounds();
  // `sprint` is null except on dogs[0] from level 7 (see updateSprinter).
  const make = (x, y) => ({ x, y, vx: 0, vy: 0, w: DOG_SIZE, h: DOG_SIZE, turnTimer: 0, sprint: null });

  let dog = null;
  for (let i = 0; i < DOG_SPAWN_TRIES && !dog; i++) {
    const edge = rng.int(0, 3); // 0 top, 1 bottom, 2 left, 3 right
    const candidate =
      edge === 0 ? make(rng.int(b.minX, b.maxX), b.minY)
      : edge === 1 ? make(rng.int(b.minX, b.maxX), b.maxY)
      : edge === 2 ? make(b.minX, rng.int(b.minY, b.maxY))
      : make(b.maxX, rng.int(b.minY, b.maxY));
    if (centerDistance(candidate, player) >= DOG_SPAWN_MIN_DIST) dog = candidate;
  }

  // Fallback: the play-area corner farthest from the player. Any point in the
  // area is at least ~180 px from its farthest corner, so this is always safe.
  if (!dog) {
    const corners = [
      make(b.minX, b.minY), make(b.maxX, b.minY), make(b.minX, b.maxY), make(b.maxX, b.maxY),
    ];
    dog = corners.reduce((far, c) => (centerDistance(c, player) > centerDistance(far, player) ? c : far));
  }

  // "Run in" from the edge, but never straight at the cat: take the direction
  // to the cat and turn it 50-80 degrees to a random side. Coming from an edge
  // this still points into the garden in almost every case; if it points into
  // the wall the first moveDog() bounces it back in.
  const toCat = Math.atan2(
    player.y + player.h / 2 - (dog.y + DOG_SIZE / 2),
    player.x + player.w / 2 - (dog.x + DOG_SIZE / 2),
  );
  const offset = rng.range(DOG_AIM_OFFSET_MIN_DEG, DOG_AIM_OFFSET_MAX_DEG) * (Math.PI / 180);
  const side = rng.next() < 0.5 ? -1 : 1;
  setHeading(dog, toCat + side * offset, dogSpeedFor(state.level));
  dog.turnTimer = rng.range(DOG_TURN_MIN, DOG_TURN_MAX);

  state.dogs.push(dog);
  return dog;
}

/** True while the sprinter is standing still (warn) or charging. */
function isSprinting(dog) {
  return Boolean(dog.sprint) && dog.sprint.phase !== 'roam';
}

/**
 * Bring the level and everything that depends on it in line with the score:
 * - level up: a `levelup` event (one per update in which the level rose),
 *   and the banner of the highest newly reached level that has one
 * - existing dogs keep their direction and switch to the new level's speed
 *   (a warning or charging sprinter keeps its own speed until it roams again)
 * - dogs are added up to dogCountFor(level), from a screen edge
 * - from level 7, dogs[0] gets the sprinter cycle
 * Dogs are only ever added, never removed: the game never lowers the score.
 * If a test lowers it through setState, use reset() + start() to get back
 * to fewer dogs.
 */
function syncLevel(state) {
  const level = levelFor(state.score);
  const previous = state.level;
  if (level !== state.level) {
    if (level > state.level) {
      state.events.push('levelup');
      for (let l = level; l > state.level; l--) {
        const text = bannerFor(l);
        if (text) {
          state.banner = { text, timeLeft: CONFIG.BANNER_TIME };
          break;
        }
      }
    }
    state.level = level;
    const speed = dogSpeedFor(level);
    for (const dog of state.dogs) {
      if (isSprinting(dog)) continue;
      const len = Math.hypot(dog.vx, dog.vy) || 1;
      dog.vx = (dog.vx / len) * speed;
      dog.vy = (dog.vy / len) * speed;
    }
  }
  while (state.dogs.length < dogCountFor(state.level)) spawnDog(state);
  syncSprinter(state);
  if (previous !== state.level) applyTwists(state, previous);
}

/**
 * Switch the level 9-10 twists on (or off, if a test lowers the level) after
 * the level changed from `previous` (0 = a new round).
 * - darkness flag from level 9
 * - entering level 10: items on screen get a fresh ttl, and the Golden Fish
 *   countdown starts
 */
function applyTwists(state, previous) {
  const now = twistsFor(state.level);
  const before = twistsFor(previous);
  state.darkness = now.darkness;
  if (now.vanishing && !before.vanishing) {
    for (const item of state.items) item.ttl = CONFIG.VANISH.ITEM_TTL;
  } else if (!now.vanishing) {
    for (const item of state.items) item.ttl = null;
  }
  if (now.golden && !before.golden) {
    if (!state.goldenFish) state.goldenTimer = CONFIG.GOLDEN.SPAWN_DELAY;
  } else if (!now.golden) {
    state.goldenFish = null;
    state.goldenTimer = null;
  }
}

// ---------------------------------------------------------------------------
// Sprinter (level 7+): dogs[0] roams, warns ("!"), then charges
// ---------------------------------------------------------------------------

/** Give dogs[0] the sprint cycle from level 7, and take it away below. */
function syncSprinter(state) {
  const dog = state.dogs[0];
  if (!dog) return;
  if (twistsFor(state.level).sprinter) {
    if (!dog.sprint) {
      // The first warning must not come before the level 7 banner is gone;
      // INTERVAL_MIN (4 s) > BANNER_TIME (2.5 s) already ensures that.
      const roam = Math.max(sprintInterval(state), state.banner ? state.banner.timeLeft : 0);
      dog.sprint = { phase: 'roam', timer: roam, dirX: 0, dirY: 0 };
    }
  } else if (dog.sprint) {
    // Only reachable when a test lowers the level: back to a plain dog.
    const wasSprinting = isSprinting(dog);
    dog.sprint = null;
    if (wasSprinting) setHeading(dog, state.rng.range(0, Math.PI * 2), dogSpeedFor(state.level));
  }
}

function sprintInterval(state) {
  return state.rng.range(CONFIG.SPRINTER.INTERVAL_MIN, CONFIG.SPRINTER.INTERVAL_MAX);
}

/** Back to roaming: new random heading at the level speed, new roam time. */
function endCharge(dog, state) {
  dog.sprint.phase = 'roam';
  dog.sprint.timer = sprintInterval(state);
  setHeading(dog, state.rng.range(0, Math.PI * 2), dogSpeedFor(state.level));
  dog.turnTimer = state.rng.range(CONFIG.DOG_TURN_MIN, CONFIG.DOG_TURN_MAX);
}

/**
 * One step of the sprinter cycle.
 * - roam: normal dog movement; when the timer runs out -> warn (speed 0,
 *   `sprinterWarn` event).
 * - warn: stands still for WARN_TIME; then -> charge, aimed at the cat's
 *   centre as it is at that moment, at CHARGE_SPEED_MULT x the level speed.
 * - charge: straight line for CHARGE_TIME, or until the move is blocked by a
 *   wall (the dog would leave the play area); then -> roam.
 */
function updateSprinter(dog, state, dt) {
  const s = dog.sprint;
  const SP = CONFIG.SPRINTER;
  if (s.phase === 'roam') {
    moveDog(dog, state, dt);
    s.timer -= dt;
    if (s.timer <= EPSILON) {
      s.phase = 'warn';
      s.timer = SP.WARN_TIME;
      dog.vx = 0;
      dog.vy = 0;
      state.events.push('sprinterWarn');
    }
    return;
  }
  if (s.phase === 'warn') {
    s.timer -= dt;
    if (s.timer <= EPSILON) {
      const p = state.player;
      const dx = p.x + p.w / 2 - (dog.x + dog.w / 2);
      const dy = p.y + p.h / 2 - (dog.y + dog.h / 2);
      const len = Math.hypot(dx, dy);
      [s.dirX, s.dirY] = len > 0 ? [dx / len, dy / len] : [1, 0];
      const speed = SP.CHARGE_SPEED_MULT * dogSpeedFor(state.level);
      dog.vx = s.dirX * speed;
      dog.vy = s.dirY * speed;
      s.phase = 'charge';
      s.timer = SP.CHARGE_TIME;
    }
    return;
  }
  // charge
  const b = dogBounds();
  const nx = dog.x + dog.vx * dt;
  const ny = dog.y + dog.vy * dt;
  dog.x = Math.min(b.maxX, Math.max(b.minX, nx));
  dog.y = Math.min(b.maxY, Math.max(b.minY, ny));
  const blocked = dog.x !== nx || dog.y !== ny;
  s.timer -= dt;
  if (blocked || s.timer <= EPSILON) endCharge(dog, state);
}

/** Move one dog: straight line, bounce off walls, random turn when its timer runs out. */
function moveDog(dog, state, dt) {
  const b = dogBounds();
  dog.x += dog.vx * dt;
  dog.y += dog.vy * dt;

  // Bounce: clamp back inside and point the velocity away from the wall.
  if (dog.x < b.minX) { dog.x = b.minX; dog.vx = Math.abs(dog.vx); }
  if (dog.x > b.maxX) { dog.x = b.maxX; dog.vx = -Math.abs(dog.vx); }
  if (dog.y < b.minY) { dog.y = b.minY; dog.vy = Math.abs(dog.vy); }
  if (dog.y > b.maxY) { dog.y = b.maxY; dog.vy = -Math.abs(dog.vy); }

  dog.turnTimer -= dt;
  if (dog.turnTimer <= EPSILON) {
    setHeading(dog, state.rng.range(0, Math.PI * 2), dogSpeedFor(state.level));
    dog.turnTimer = state.rng.range(CONFIG.DOG_TURN_MIN, CONFIG.DOG_TURN_MAX);
  }
}

// ---------------------------------------------------------------------------
// The Golden Fish (level 10)
// ---------------------------------------------------------------------------

/** Bounds for the Golden Fish's top-left corner (the whole play area). */
function goldenBounds() {
  const { PLAY_AREA } = CONFIG;
  const size = CONFIG.GOLDEN.SIZE;
  return { minX: PLAY_AREA.x, maxX: PLAY_AREA.x + PLAY_AREA.w - size, minY: PLAY_AREA.y, maxY: PLAY_AREA.y + PLAY_AREA.h - size };
}

const DEG = Math.PI / 180;

/**
 * A new Golden Fish at a random spot in the play area, at least
 * SPAWN_MIN_DIST (centre to centre) from the cat and not overlapping a dog.
 * If the random tries fail, a grid search picks the valid spot farthest from
 * the cat (a 4-dog garden always has one).
 */
export function spawnGoldenFish(state) {
  const G = CONFIG.GOLDEN;
  const { rng, player } = state;
  const b = goldenBounds();
  const make = (x, y) => ({
    x, y, w: G.SIZE, h: G.SIZE, vx: 0, vy: 0, mode: 'wander',
    jinkTimer: rng.range(G.JINK_MIN, G.JINK_MAX),
    jink: 0, // flee offset in radians, re-rolled with jinkTimer
    heading: 0, // wander heading in radians, re-rolled with jinkTimer
  });
  const ok = (c) => centerDistance(c, player) >= G.SPAWN_MIN_DIST && !state.dogs.some((d) => rectsOverlap(c, d));

  let fish = null;
  for (let i = 0; i < G.SPAWN_TRIES && !fish; i++) {
    const c = make(rng.int(b.minX, b.maxX), rng.int(b.minY, b.maxY));
    if (ok(c)) fish = c;
  }
  if (!fish) {
    let best = -1;
    for (let y = b.minY; y <= b.maxY; y += 4) {
      for (let x = b.minX; x <= b.maxX; x += 4) {
        const c = make(x, y);
        const d = centerDistance(c, player);
        if (ok(c) && d > best) {
          best = d;
          fish = c;
        }
      }
    }
  }
  fish = fish ?? make(b.maxX, b.maxY); // unreachable: some spot is always >= 96 px away and free
  fish.jink = rng.range(-G.JINK_DEG, G.JINK_DEG) * DEG;
  fish.heading = rng.range(0, Math.PI * 2);
  return fish;
}

/** Count down to the first Golden Fish of level 10 and spawn it. */
function tickGolden(state, dt) {
  if (state.goldenFish || state.goldenTimer === null) return;
  state.goldenTimer -= dt;
  if (state.goldenTimer <= EPSILON) {
    state.goldenTimer = null;
    state.goldenFish = spawnGoldenFish(state);
  }
}

/**
 * Move the Golden Fish one step.
 * - flee (cat's centre within FLEE_RADIUS): directly away from the cat, turned
 *   by the current jink, at FLEE_SPEED
 * - wander: along its wander heading at WANDER_SPEED
 * Jink and wander heading are re-rolled every JINK_MIN-JINK_MAX seconds.
 * Walls: blocked on one axis -> it slides along that wall at full speed (in
 * the direction it was already going along it); blocked on both (heading
 * into a corner) -> it only moves as far as the walls allow, so in the
 * corner itself it stops.
 */
function moveGoldenFish(state, dt) {
  const G = CONFIG.GOLDEN;
  const fish = state.goldenFish;
  const p = state.player;

  fish.jinkTimer -= dt;
  if (fish.jinkTimer <= EPSILON) {
    fish.jink = state.rng.range(-G.JINK_DEG, G.JINK_DEG) * DEG;
    fish.heading = state.rng.range(0, Math.PI * 2);
    fish.jinkTimer = state.rng.range(G.JINK_MIN, G.JINK_MAX);
  }

  const dx = fish.x + fish.w / 2 - (p.x + p.w / 2);
  const dy = fish.y + fish.h / 2 - (p.y + p.h / 2);
  const flee = Math.hypot(dx, dy) <= G.FLEE_RADIUS;
  fish.mode = flee ? 'flee' : 'wander';
  const speed = flee ? G.FLEE_SPEED : G.WANDER_SPEED;
  const angle = flee ? Math.atan2(dy, dx) + fish.jink : fish.heading;
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;

  const b = goldenBounds();
  const out = (v, lo, hi) => v < lo || v > hi;
  const blockedX = out(fish.x + vx * dt, b.minX, b.maxX);
  const blockedY = out(fish.y + vy * dt, b.minY, b.maxY);
  if (blockedX && blockedY) {
    // Into a corner: move only as far as the walls allow (0 once it is in the corner).
    vx = (Math.min(b.maxX, Math.max(b.minX, fish.x + vx * dt)) - fish.x) / dt;
    vy = (Math.min(b.maxY, Math.max(b.minY, fish.y + vy * dt)) - fish.y) / dt;
  } else if (blockedX) {
    // Slide along the side wall; if there is no along-wall component, move away from the cat.
    const dir = Math.sign(vy) || Math.sign(dy) || 1;
    vx = 0;
    vy = dir * speed;
  } else if (blockedY) {
    const dir = Math.sign(vx) || Math.sign(dx) || 1;
    vy = 0;
    vx = dir * speed;
  }
  fish.vx = vx;
  fish.vy = vy;
  fish.x = Math.min(b.maxX, Math.max(b.minX, fish.x + vx * dt));
  fish.y = Math.min(b.maxY, Math.max(b.minY, fish.y + vy * dt));
}

/** The cat's full 16x16 box on the fish: +250, mode `win`, event `win`. */
function catchGoldenFish(state) {
  const fish = state.goldenFish;
  if (!fish || !rectsOverlap(state.player, fish)) return false;
  state.score += CONFIG.GOLDEN.POINTS;
  state.mode = 'win';
  state.events.push('win');
  return true;
}

// ---------------------------------------------------------------------------
// Player, collecting, hits
// ---------------------------------------------------------------------------

/**
 * Move the player for one step. Diagonal input is normalised so the speed is
 * the same in every direction, and the player is clamped to the play area.
 */
function movePlayer(player, input, dt) {
  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (dx === 0 && dy === 0) return;

  const len = Math.hypot(dx, dy); // 1 for straight, sqrt(2) for diagonal
  const step = CONFIG.PLAYER_SPEED * dt;
  player.x += (dx / len) * step;
  player.y += (dy / len) * step;

  const clamped = clampRectInside(player, CONFIG.PLAY_AREA);
  player.x = clamped.x;
  player.y = clamped.y;

  // Face the direction of the last horizontal movement; vertical-only keeps it.
  if (dx < 0) player.facing = 'left';
  else if (dx > 0) player.facing = 'right';
}

/** Remove every item the player overlaps, add its points, then refill to the cap. */
function collectItems(state) {
  const kept = [];
  let collected = false;
  for (const item of state.items) {
    if (rectsOverlap(state.player, item)) {
      const mult = twistsFor(state.level).vanishing ? CONFIG.VANISH.POINTS_MULT : 1;
      state.score += CONFIG.ITEM_POINTS[item.type] * mult;
      state.events.push(item.type); // 'fish' or 'yarn'
      collected = true;
    } else {
      kept.push(item);
    }
  }
  if (collected) {
    state.items = kept;
    fillItems(state);
  }
}

/** Count down invulnerability (snapping float drift to exactly 0). */
function tickInvuln(player, dt) {
  if (player.invuln <= 0) return;
  player.invuln -= dt;
  if (player.invuln <= EPSILON) player.invuln = 0;
}

/** Lose a life on dog contact unless invulnerable; 0 lives ends the round. */
function checkHits(state) {
  const { player } = state;
  if (player.invuln > 0) return;
  // Hit test on slightly shrunk boxes so a pixel-edge graze does not count.
  const body = expandRect(player, -CONFIG.HIT_INSET);
  if (!state.dogs.some((dog) => rectsOverlap(body, expandRect(dog, -CONFIG.HIT_INSET)))) return;

  state.lives = Math.max(0, state.lives - 1);
  player.invuln = CONFIG.INVULN_TIME;
  state.events.push('hit');
  if (state.lives === 0) {
    state.mode = 'gameover';
    state.events.push('gameover');
  } else if (state.goldenFish) {
    // The Golden Fish escapes: it reappears right away at a new spot.
    state.goldenFish = spawnGoldenFish(state);
  }
}

/** Count the banner down; it disappears after BANNER_TIME. Gameplay keeps running. */
function tickBanner(state, dt) {
  if (!state.banner) return;
  state.banner.timeLeft -= dt;
  if (state.banner.timeLeft <= EPSILON) state.banner = null;
}

// ---------------------------------------------------------------------------
// Main step
// ---------------------------------------------------------------------------

/**
 * Advance the game by one fixed step.
 * Mutates and returns `state`.
 * @param {object} state Game state from createGame().
 * @param {{up?:boolean,down?:boolean,left?:boolean,right?:boolean,start?:boolean}} input
 *   `start` is expected to be edge-triggered by the caller (true for one step per key press).
 * @param {number} dt Step length in seconds (normally CONFIG.DT).
 */
export function update(state, input = {}, dt = CONFIG.DT) {
  // Events of this update only: start, fish, yarn, hit, levelup, sprinterWarn, gameover, win.
  state.events = [];
  switch (state.mode) {
    case 'title':
    case 'gameover':
    case 'win':
      // Nothing moves on these screens; only a start press does anything.
      if (input.start) startGame(state);
      break;
    case 'playing':
      state.time += dt;
      tickInvuln(state.player, dt);
      tickBanner(state, dt);
      tickGolden(state, dt); // the Golden Fish appears 2 s into level 10
      // 1. Movement.
      movePlayer(state.player, input, dt);
      state.dogs.forEach((dog, i) => {
        if (i === 0 && dog.sprint) updateSprinter(dog, state, dt);
        else moveDog(dog, state, dt);
      });
      if (state.goldenFish) moveGoldenFish(state, dt);
      tickItems(state, dt); // level 10: expire and replace items
      // 2. Pickups and the catch, before dog hits: a catch on the same
      //    frame as a hit is a win with no life lost.
      collectItems(state);
      if (catchGoldenFish(state)) break;
      syncLevel(state); // level, banner, dogs, sprinter and twists follow the score
      // 3. Dog hits.
      checkHits(state);
      break;
  }
  return state;
}
