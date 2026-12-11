// v2 (M8): the audio module with a fake AudioContext (AC 50, 51, 53, 54, 55).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAudio } from '../../src/audio.js';
import { EVENT_SOUNDS, MUSIC_GAIN, musicLoopSeconds } from '../../src/sounds.js';
import { FakeAudioContext, fakeTimers } from './helpers/fake-audio.js';

function setup() {
  const contexts = [];
  const timers = fakeTimers();
  const audio = createAudio({
    createContext: () => {
      const c = new FakeAudioContext();
      contexts.push(c);
      return c;
    },
    setInterval: timers.setInterval,
    clearInterval: timers.clearInterval,
  });
  return { audio, contexts, timers };
}

test('importing works with no global AudioContext (AC 55)', () => {
  assert.equal(typeof globalThis.AudioContext, 'undefined');
  assert.equal(typeof createAudio, 'function');
});

test('no context before unlock; requests are logged with audible: false and nothing plays (AC 50)', () => {
  const { audio, contexts } = setup();
  assert.deepEqual(audio.status(), { unlocked: false, muted: false, musicPlaying: false });
  audio.handleEvent('start');
  audio.startMusic();
  assert.equal(contexts.length, 0);
  assert.deepEqual(audio.getLog(), [{ sound: 'meow', event: 'start', t: 0, audible: false }]);
  assert.equal(audio.status().musicPlaying, false);
});

test('unlock creates exactly one context; then sounds are audible and scheduled', () => {
  const { audio, contexts } = setup();
  audio.unlock();
  audio.unlock();
  assert.equal(contexts.length, 1);
  assert.ok(contexts[0].resumed);
  assert.equal(audio.status().unlocked, true);
  audio.handleEvent('start');
  const [entry] = audio.getLog();
  assert.deepEqual(entry, { sound: 'meow', event: 'start', t: 0, audible: true });
  const oscs = contexts[0].nodes('oscillator');
  assert.ok(oscs.length >= 1);
  assert.ok(oscs.every((o) => o.startTime >= 0 && o.stopTime > o.startTime));
});

test('each event logs each mapped sound exactly once (AC 51)', () => {
  const { audio } = setup();
  audio.unlock();
  for (const event of Object.keys(EVENT_SOUNDS)) {
    audio.clearLog();
    audio.handleEvent(event);
    assert.deepEqual(audio.getLog().map((e) => e.sound), EVENT_SOUNDS[event].map((e) => e.sound), event);
    assert.ok(audio.getLog().every((e) => e.event === event && e.audible));
  }
  audio.clearLog();
  audio.handleEvent('nothing');
  assert.deepEqual(audio.getLog(), []);
});

test('the noise sounds use a buffer source; the purr has a 25 Hz LFO', () => {
  const { audio, contexts } = setup();
  audio.unlock();
  audio.play('hiss', 'hit');
  assert.equal(contexts[0].nodes('bufferSource').length, 1);
  audio.play('purr', 'win');
  assert.ok(contexts[0].nodes('oscillator').some((o) => o.frequency.value === 25));
});

test('mute: master gain 0, new entries audible: false, nothing new scheduled; unmute restores (AC 54)', () => {
  const { audio, contexts } = setup();
  audio.unlock();
  assert.equal(audio.masterGain(), 1);
  assert.equal(audio.toggleMute(), true);
  assert.equal(audio.status().muted, true);
  assert.equal(audio.masterGain(), 0);
  const before = contexts[0].created.length;
  audio.handleEvent('fish');
  assert.equal(audio.getLog().at(-1).audible, false);
  assert.equal(contexts[0].created.length, before);
  audio.toggleMute();
  assert.equal(audio.masterGain(), 1);
  audio.handleEvent('fish');
  assert.equal(audio.getLog().at(-1).audible, true);
});

test('muting before unlock is kept when the context is created', () => {
  const { audio } = setup();
  audio.toggleMute();
  audio.unlock();
  assert.equal(audio.masterGain(), 0);
});

test('music: starts once, schedules ahead, loops without a gap, stops cleanly (AC 53)', () => {
  const { audio, contexts, timers } = setup();
  audio.unlock();
  audio.startMusic();
  audio.startMusic();
  assert.equal(audio.status().musicPlaying, true);
  assert.equal(timers.count(), 1);
  const ctx = contexts[0];
  const bus = ctx.nodes('gain').find((g) => g.gain.value === MUSIC_GAIN);
  assert.ok(bus, 'music bus at MUSIC_GAIN');
  // Walk the clock through two loops, ticking the scheduler like the real timer.
  const loop = musicLoopSeconds();
  const starts = () => ctx.nodes('oscillator').map((o) => o.startTime);
  const stops = () => ctx.nodes('oscillator').map((o) => o.stopTime);
  const firstLoopEnd = 0.05 + loop; // the loop starts 0.05 s after startMusic()
  let queuedEarly = false;
  for (let t = 0; t <= loop * 2; t += 0.1) {
    ctx.currentTime = t;
    timers.tick();
    // A note is always sounding or queued at "now": no gap.
    assert.ok(Math.max(...stops()) > t, `silence at ${t.toFixed(1)} s`);
    // The next loop's first notes are queued while the current loop still plays.
    if (t < firstLoopEnd && starts().some((s) => s >= firstLoopEnd - 1e-9)) queuedEarly = true;
  }
  assert.ok(queuedEarly, 'second loop scheduled before the first ended');
  audio.stopMusic();
  assert.equal(audio.status().musicPlaying, false);
  assert.equal(timers.count(), 0);
  assert.ok(bus.disconnected);
  const count = ctx.created.length;
  timers.tick();
  assert.equal(ctx.created.length, count, 'nothing scheduled after stop');
  audio.startMusic();
  assert.equal(audio.status().musicPlaying, true, 'starts again for a new round');
});

test('a throwing or missing context: no error, logs still recorded with audible: false (AC 55)', () => {
  for (const factory of [() => { throw new Error('blocked'); }, () => null, undefined]) {
    const audio = createAudio({ createContext: factory, setInterval: () => 1, clearInterval: () => {} });
    assert.doesNotThrow(() => {
      audio.unlock();
      audio.handleEvent('start');
      audio.handleEvent('hit');
      audio.toggleMute();
      audio.startMusic();
      audio.stopMusic();
    });
    assert.equal(audio.status().unlocked, true);
    assert.equal(audio.status().musicPlaying, false);
    assert.deepEqual(audio.getLog().map((e) => [e.sound, e.audible]), [['meow', false], ['woof', false], ['hiss', false]]);
  }
});

test('the log keeps the last 200 entries; clearLog empties it', () => {
  const { audio } = setup();
  for (let i = 0; i < 250; i++) audio.play('blip', 'fish');
  assert.equal(audio.getLog().length, 200);
  audio.clearLog();
  assert.equal(audio.getLog().length, 0);
});
