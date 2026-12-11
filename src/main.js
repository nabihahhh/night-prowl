// Bootstrap: canvas setup, URL params, fixed-timestep loop and the
// window.__nightProwl debug/test hook.
//
// URL params:
//   ?seed=<int>  seed the RNG (default: time based)
//   ?manual=1    no automatic loop; the state only changes through __nightProwl.step()
//   ?level=<N>   (v2) every round starts at level N (1-10) with score 75 * (N - 1);
//                invalid values fall back to level 1
import { CONFIG } from './config.js';
import { createGame, startGame, update, setLevel } from './game.js';
import { createInput } from './input.js';
import { setupContext, draw } from './render.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(window.location.search);
const parsedSeed = Number.parseInt(params.get('seed') ?? '', 10);
const defaultSeed = Number.isFinite(parsedSeed) ? parsedSeed : Date.now() >>> 0;
const manual = params.get('manual') === '1';
// Only a plain integer 1..10 counts; anything else ("abc", "0", "11", "7.5") means level 1.
const levelParam = params.get('level') ?? '';
const startLevel = /^\d+$/.test(levelParam) && Number(levelParam) >= 1 && Number(levelParam) <= CONFIG.MAX_LEVEL
  ? Number(levelParam)
  : 1;

const canvas = document.getElementById('game');
canvas.width = CONFIG.WIDTH;
canvas.height = CONFIG.HEIGHT;
// Display size comes from CONFIG.SCALE (a whole number) so it cannot drift from the config.
canvas.style.width = `${CONFIG.WIDTH * CONFIG.SCALE}px`;
canvas.style.height = `${CONFIG.HEIGHT * CONFIG.SCALE}px`;
const ctx = setupContext(canvas.getContext('2d'));

// ---- Audio (v2) ----------------------------------------------------------
// The AudioContext is created on the first keydown (browser autoplay policy).
// This capture-phase listener runs before input.js sees the key, so the round
// started by that very first Enter already has an audible meow.
const audio = createAudio({
  createContext: () => {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    return Ctor ? new Ctor() : null;
  },
});
window.addEventListener(
  'keydown',
  () => {
    audio.unlock();
    syncMusic();
  },
  { capture: true, once: true },
);
const keyboard = createInput(window, {
  onMute: () => {
    audio.toggleMute();
    render();
  },
});

/** Music runs on the title and while playing; it stops on game over and win. */
function syncMusic() {
  if (state.mode === 'title' || state.mode === 'playing') audio.startMusic();
  else audio.stopMusic();
}

/** Pass the last update's game events to the audio module, then sync the music. */
function afterUpdate() {
  for (const event of state.events ?? []) audio.handleEvent(event);
  syncMusic();
}

let state = createGame(defaultSeed, { startLevel });

function render() {
  draw(state, ctx, { muted: audio.status().muted });
}

/** Combine the live keyboard with a scripted input (either one can press a key). */
function mergeInput(live, scripted) {
  return {
    up: Boolean(live.up || scripted.up),
    down: Boolean(live.down || scripted.down),
    left: Boolean(live.left || scripted.left),
    right: Boolean(live.right || scripted.right),
    start: Boolean(live.start || scripted.start),
  };
}

/** JSON-safe copy of the state (the rng object is left out), plus the audio status. */
function snapshot() {
  const { rng, ...rest } = state; // eslint-disable-line no-unused-vars
  return JSON.parse(JSON.stringify({ ...rest, audio: audio.status() }));
}

// ---- Fixed-timestep loop -------------------------------------------------
// Real elapsed time is collected in an accumulator and consumed in DT-sized
// steps, so game speed does not depend on the monitor refresh rate.
let accumulator = 0;
let lastTime = null;

function frame(now) {
  if (lastTime !== null) {
    accumulator += Math.min((now - lastTime) / 1000, CONFIG.MAX_FRAME_TIME);
  }
  lastTime = now;
  while (accumulator >= CONFIG.DT) {
    update(state, keyboard.read(), CONFIG.DT);
    afterUpdate();
    accumulator -= CONFIG.DT;
  }
  render();
  requestAnimationFrame(frame);
}

// ---- Debug / test hook (always present, harmless) -----------------------
window.__nightProwl = {
  /** JSON-safe snapshot of the current state. */
  getState() {
    return snapshot();
  },
  /**
   * Back to the title screen with a fresh game. Uses the URL seed if none is
   * given; keeps the ?level=N start level.
   */
  reset(seed) {
    state = createGame(seed ?? defaultSeed, { startLevel });
    syncMusic();
    render();
    return snapshot();
  },
  /** Same as pressing Enter/Space on the title, game-over or win screen. */
  start() {
    if (state.mode === 'title' || state.mode === 'gameover' || state.mode === 'win') {
      state.events = []; // only this start's events, like a real update
      startGame(state);
      afterUpdate();
    }
    render();
    return snapshot();
  },
  /**
   * Advance `frames` fixed steps with the given input, then render.
   * Keys physically held on the keyboard (and a pending Enter/Space press) are
   * merged in, so E2E tests can combine real key presses with manual stepping.
   */
  step(frames = 1, input = {}) {
    for (let i = 0; i < frames; i++) {
      update(state, mergeInput(keyboard.read(), input), CONFIG.DT);
      afterUpdate();
    }
    render();
    return snapshot();
  },
  /**
   * Shallow-merge a patch into the state. `rng` and `seed` are ignored: the
   * only way to change the seed is reset(seed), so getState().seed always
   * matches the running RNG sequence. Dogs are never removed by lowering the
   * score here; use reset() + start() to get back to fewer dogs.
   */
  setState(patch = {}) {
    const { rng, seed, ...rest } = patch; // eslint-disable-line no-unused-vars
    Object.assign(state, rest);
    render();
    return snapshot();
  },
  /**
   * (v2) Playing mode only: set the score to 75 * (n - 1) and apply the level
   * change now (dogs, sprinter, banner, levelup event). Ignored otherwise or
   * for n outside 1-10.
   */
  setLevel(n) {
    if (state.mode === 'playing') {
      state.events = [];
      setLevel(state, n);
      afterUpdate();
    }
    render();
    return snapshot();
  },
  /** (v2) Copy of the audio log: [{ sound, event, t, audible }], last 200. */
  audioLog() {
    return audio.getLog();
  },
  /** (v2) Empty the audio log. */
  clearAudioLog() {
    audio.clearLog();
    return snapshot();
  },
  config: CONFIG,
};

render();
if (!manual) requestAnimationFrame(frame);
