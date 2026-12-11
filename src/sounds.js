// Sound data (v2, M8). Pure data: no audio or DOM APIs, safe to import from Node.
// src/audio.js turns these recipes into Web Audio nodes at runtime; there are
// no audio files anywhere in the project.
//
// A recipe is { voices: [voice, ...] }. A voice is:
//   wave:    'sine' | 'square' | 'triangle' | 'sawtooth' | 'noise'
//   start:   seconds after the sound starts (default 0)
//   dur:     seconds
//   freq:    [[t, hz], ...] pitch curve, t relative to the voice start
//            (linear ramps between points; not used for noise)
//   gain:    peak level 0..1
//   attack, release: fade-in / fade-out seconds (attack + release <= dur)
//   filter:  optional { type: 'lowpass' | 'highpass' | 'bandpass', freq }
//   pulse:   optional amplitude pulse rate in Hz (the purr's rumble)

/** MIDI note number -> frequency in Hz (69 = A4 = 440 Hz). */
export function midiToHz(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Effects and music levels. Music stays at most half as loud as effects. */
export const SFX_GAIN = 0.5;
export const MUSIC_GAIN = 0.18;

const note = (start, dur, hz, wave = 'square', gain = 0.35) => ({
  wave, start, dur, freq: [[0, hz]], gain, attack: 0.005, release: Math.min(0.05, dur / 2),
});

export const SOUNDS = Object.freeze({
  // Cat: a meow is a pitch glide up then down through a soft low-pass filter.
  meow: {
    voices: [
      {
        wave: 'sawtooth', dur: 0.38, gain: 0.45, attack: 0.03, release: 0.1,
        freq: [[0, 450], [0.15, 800], [0.38, 430]],
        filter: { type: 'lowpass', freq: 1500 },
      },
      {
        wave: 'triangle', dur: 0.38, gain: 0.25, attack: 0.03, release: 0.1,
        freq: [[0, 900], [0.15, 1600], [0.38, 860]],
      },
    ],
  },
  // Cat: a hiss is a burst of high-passed noise.
  hiss: {
    voices: [
      { wave: 'noise', start: 0.05, dur: 0.42, gain: 0.35, attack: 0.02, release: 0.2, filter: { type: 'highpass', freq: 3000 } },
    ],
  },
  // Cat: a short happy rising meow, then a low rumble pulsing at 25 Hz.
  purr: {
    voices: [
      {
        wave: 'sawtooth', dur: 0.3, gain: 0.4, attack: 0.03, release: 0.08,
        freq: [[0, 520], [0.3, 820]], filter: { type: 'lowpass', freq: 1600 },
      },
      {
        wave: 'sawtooth', start: 0.3, dur: 0.9, gain: 0.5, attack: 0.08, release: 0.2,
        freq: [[0, 55]], filter: { type: 'lowpass', freq: 300 }, pulse: 25,
      },
    ],
  },
  blip: { voices: [{ wave: 'square', dur: 0.09, gain: 0.3, attack: 0.005, release: 0.04, freq: [[0, 880], [0.09, 1320]] }] },
  sparkle: {
    voices: [note(0, 0.08, 1319, 'triangle', 0.35), note(0.06, 0.08, 1760, 'triangle', 0.35), note(0.12, 0.14, 2637, 'triangle', 0.3)],
  },
  // Dog: a low falling square "woof" with a short noise thump.
  woof: {
    voices: [
      { wave: 'square', dur: 0.18, gain: 0.4, attack: 0.005, release: 0.08, freq: [[0, 190], [0.18, 85]], filter: { type: 'lowpass', freq: 700 } },
      { wave: 'noise', dur: 0.07, gain: 0.4, attack: 0.002, release: 0.04, filter: { type: 'lowpass', freq: 800 } },
    ],
  },
  levelup: {
    voices: [note(0, 0.09, 523), note(0.09, 0.09, 659), note(0.18, 0.09, 784), note(0.27, 0.2, 1047)],
  },
  alert: { voices: [note(0, 0.07, 1000, 'square', 0.3), note(0.11, 0.07, 1000, 'square', 0.3)] },
  gameover: {
    voices: [
      note(0, 0.22, 392, 'triangle', 0.45), note(0.22, 0.22, 330, 'triangle', 0.45),
      note(0.44, 0.22, 262, 'triangle', 0.45), note(0.66, 0.5, 196, 'triangle', 0.45),
    ],
  },
  fanfare: {
    voices: [
      note(0, 0.12, 523), note(0.12, 0.12, 659), note(0.24, 0.12, 784),
      note(0.36, 0.45, 1047), note(0.36, 0.45, 523, 'triangle', 0.3),
    ],
  },
});

/** Length of a recipe in seconds (the end of its last voice). */
export function soundDuration(name) {
  return Math.max(...SOUNDS[name].voices.map((v) => (v.start ?? 0) + v.dur));
}

/**
 * Game event -> sounds (PLAN section 4 table). `delay` is seconds after the
 * event; the win plays the fanfare, then the purr.
 */
export const EVENT_SOUNDS = Object.freeze({
  start: [{ sound: 'meow', delay: 0 }],
  fish: [{ sound: 'blip', delay: 0 }],
  yarn: [{ sound: 'sparkle', delay: 0 }],
  hit: [{ sound: 'woof', delay: 0 }, { sound: 'hiss', delay: 0.12 }],
  levelup: [{ sound: 'levelup', delay: 0 }],
  sprinterWarn: [{ sound: 'alert', delay: 0 }],
  gameover: [{ sound: 'gameover', delay: 0 }],
  win: [{ sound: 'fanfare', delay: 0 }, { sound: 'purr', delay: 0.85 }],
});

// ---------------------------------------------------------------------------
// Background music: a soft night loop, 84 BPM, 8 bars of 4/4 (Am F C G twice,
// the second time with a different melody). Notes are [beat, lengthInBeats, midi].
// ---------------------------------------------------------------------------
const BASS_ROOTS = [45, 41, 48, 43, 45, 41, 48, 43]; // A2 F2 C3 G2, twice
const bass = BASS_ROOTS.flatMap((root, bar) => [
  [bar * 4, 1.8, root],
  [bar * 4 + 2, 0.9, root + 7],
  [bar * 4 + 3, 0.9, root + 12],
]);
// A-minor pentatonic melody (quiet pulse wave).
const melody = [
  [0, 1, 69], [1, 1, 72], [2, 2, 76],
  [4, 1, 77], [5, 1, 76], [6, 2, 72],
  [8, 1, 72], [9, 1, 74], [10, 2, 76],
  [12, 1.5, 74], [13.5, 0.5, 72], [14, 2, 71],
  [16, 1, 76], [17, 1, 79], [18, 2, 81],
  [20, 1, 79], [21, 1, 77], [22, 2, 76],
  [24, 1, 74], [25, 1, 72], [26, 2, 76],
  [28, 1.5, 74], [29.5, 0.5, 71], [30, 2, 69],
];

export const MUSIC = Object.freeze({
  bpm: 84,
  bars: 8,
  beatsPerBar: 4,
  voices: [
    { name: 'bass', wave: 'triangle', gain: 0.9, notes: bass },
    { name: 'melody', wave: 'square', gain: 0.25, notes: melody },
  ],
});

/** Loop length in seconds. */
export function musicLoopSeconds() {
  return (MUSIC.bars * MUSIC.beatsPerBar * 60) / MUSIC.bpm;
}
