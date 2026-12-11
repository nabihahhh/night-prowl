// Audio module (v2, M8): plays the recipes from sounds.js with the Web Audio API.
//
// - Importing this file touches no browser globals. The AudioContext is only
//   reached through the injected `createContext` factory, inside unlock().
// - Every sound request is logged as { sound, event, t, audible } (last 200).
//   audible = unlocked && !muted && the context works.
// - If the factory is missing, returns nothing or throws, everything still
//   works silently: requests are logged with audible: false.
import { SOUNDS, EVENT_SOUNDS, MUSIC, SFX_GAIN, MUSIC_GAIN, midiToHz, musicLoopSeconds } from './sounds.js';

const LOG_LIMIT = 200;
const LOOKAHEAD = 0.3; // seconds of music scheduled ahead of the audio clock
const TICK_MS = 100; // how often the music scheduler runs

/**
 * @param {object} [options]
 * @param {() => AudioContext} [options.createContext] factory, called once by unlock()
 * @param {(fn: Function, ms: number) => any} [options.setInterval] timer (injectable for tests)
 * @param {(id: any) => void} [options.clearInterval]
 */
export function createAudio(options = {}) {
  const createContext = options.createContext;
  const setTimer = options.setInterval ?? ((fn, ms) => globalThis.setInterval(fn, ms));
  const clearTimer = options.clearInterval ?? ((id) => globalThis.clearInterval(id));

  let ctx = null;
  let unlocked = false;
  let muted = false;
  let master = null;
  let sfxBus = null;
  let noiseBuffer = null;
  const log = [];

  // Music scheduler state.
  let musicPlaying = false;
  let musicBus = null;
  let musicTimer = null;
  let musicEvents = []; // flattened, time-sorted notes of one loop
  let nextIndex = 0;
  let loopStart = 0;

  const contextOk = () => ctx !== null;
  const audible = () => unlocked && !muted && contextOk();

  /** Create the context and the gain chain. Safe to call more than once. */
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      const c = createContext ? createContext() : null;
      if (!c) throw new Error('no AudioContext');
      master = c.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(c.destination);
      sfxBus = c.createGain();
      sfxBus.gain.value = SFX_GAIN;
      sfxBus.connect(master);
      noiseBuffer = makeNoise(c);
      if (typeof c.resume === 'function') {
        const p = c.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      ctx = c;
    } catch {
      ctx = null; // silent fallback: keep logging, play nothing
    }
  }

  /** One second of white noise (a fixed LCG, so it is the same every time). */
  function makeNoise(c) {
    const length = Math.floor(c.sampleRate || 44100);
    const buffer = c.createBuffer(1, length, c.sampleRate || 44100);
    const data = buffer.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    return buffer;
  }

  /** Schedule one voice of a recipe at absolute audio time t0 into `dest`. */
  function playVoice(v, t0, dest) {
    const start = t0 + (v.start ?? 0);
    const end = start + v.dur;
    let src;
    if (v.wave === 'noise') {
      src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
    } else {
      src = ctx.createOscillator();
      src.type = v.wave;
      src.frequency.setValueAtTime(v.freq[0][1], start);
      for (const [dt, hz] of v.freq.slice(1)) src.frequency.linearRampToValueAtTime(hz, start + dt);
    }
    let node = src;
    if (v.filter) {
      const f = ctx.createBiquadFilter();
      f.type = v.filter.type;
      f.frequency.value = v.filter.freq;
      node.connect(f);
      node = f;
    }
    if (v.pulse) {
      // Amplitude pulse: a square LFO at `pulse` Hz swings this gain 0..1.
      const am = ctx.createGain();
      am.gain.value = 0.5;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = v.pulse;
      const depth = ctx.createGain();
      depth.gain.value = 0.5;
      lfo.connect(depth);
      depth.connect(am.gain);
      node.connect(am);
      node = am;
      lfo.start(start);
      lfo.stop(end);
    }
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(v.gain, start + v.attack);
    env.gain.setValueAtTime(v.gain, end - v.release);
    env.gain.linearRampToValueAtTime(0, end);
    node.connect(env);
    env.connect(dest);
    src.start(start);
    src.stop(end + 0.02);
  }

  function addLog(entry) {
    log.push(entry);
    if (log.length > LOG_LIMIT) log.splice(0, log.length - LOG_LIMIT);
  }

  /** Play a sound effect (logged; only scheduled when audible). */
  function play(sound, event = null, delay = 0) {
    const recipe = SOUNDS[sound];
    if (!recipe) return;
    const isAudible = audible();
    addLog({ sound, event, t: ctx ? ctx.currentTime : 0, audible: isAudible });
    if (!isAudible) return;
    try {
      const t0 = ctx.currentTime + delay;
      for (const v of recipe.voices) playVoice(v, t0, sfxBus);
    } catch {
      // A broken context must never break the game.
    }
  }

  /** Play every sound mapped to a game event. */
  function handleEvent(event) {
    for (const { sound, delay } of EVENT_SOUNDS[event] ?? []) play(sound, event, delay);
  }

  function toggleMute() {
    muted = !muted;
    if (master && ctx) {
      master.gain.cancelScheduledValues?.(ctx.currentTime);
      master.gain.setValueAtTime(muted ? 0 : 1, ctx.currentTime);
      master.gain.value = muted ? 0 : 1;
    }
    return muted;
  }

  // ---- Music: lookahead scheduling against the audio clock ----------------

  function flattenMusic() {
    const beat = 60 / MUSIC.bpm;
    const events = [];
    for (const voice of MUSIC.voices) {
      for (const [b, len, midi] of voice.notes) {
        events.push({ t: b * beat, dur: len * beat, hz: midiToHz(midi), wave: voice.wave, gain: voice.gain });
      }
    }
    return events.sort((a, b) => a.t - b.t);
  }

  /** Schedule every note that starts before currentTime + LOOKAHEAD (wrapping the loop). */
  function scheduleMusic() {
    if (!musicPlaying || !ctx) return;
    const loopLength = musicLoopSeconds();
    const horizon = ctx.currentTime + LOOKAHEAD;
    let guard = 0;
    while (guard++ < 1000) {
      const e = musicEvents[nextIndex];
      const when = loopStart + e.t;
      if (when >= horizon) break;
      try {
        const rel = Math.min(0.08, e.dur / 3);
        playVoice({ wave: e.wave, dur: e.dur, freq: [[0, e.hz]], gain: e.gain, attack: 0.02, release: rel }, when, musicBus);
      } catch {
        // ignore a failing note
      }
      nextIndex++;
      if (nextIndex >= musicEvents.length) {
        nextIndex = 0;
        loopStart += loopLength; // the next loop is queued before this one ends: no gap
      }
    }
  }

  function startMusic() {
    if (musicPlaying || !ctx) return;
    musicPlaying = true;
    musicBus = ctx.createGain();
    musicBus.gain.value = MUSIC_GAIN;
    musicBus.connect(master);
    musicEvents = flattenMusic();
    nextIndex = 0;
    loopStart = ctx.currentTime + 0.05;
    scheduleMusic();
    musicTimer = setTimer(scheduleMusic, TICK_MS);
  }

  function stopMusic() {
    if (!musicPlaying) return;
    musicPlaying = false;
    if (musicTimer !== null) clearTimer(musicTimer);
    musicTimer = null;
    // Cut the notes already queued by dropping their bus.
    try {
      musicBus.gain.setValueAtTime(0, ctx.currentTime);
      musicBus.disconnect();
    } catch {
      // ignore
    }
    musicBus = null;
  }

  return {
    unlock,
    play,
    handleEvent,
    toggleMute,
    startMusic,
    stopMusic,
    scheduleMusic,
    status: () => ({ unlocked, muted, musicPlaying }),
    getLog: () => log.map((e) => ({ ...e })),
    clearLog: () => {
      log.length = 0;
    },
    /** For tests: the master gain value (null before a working unlock). */
    masterGain: () => (master ? master.gain.value : null),
  };
}
