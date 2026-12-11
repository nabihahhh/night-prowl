// v2 (M8): sound recipes, event mapping and music data (AC 51, 52, 53, 55).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS, EVENT_SOUNDS, MUSIC, SFX_GAIN, MUSIC_GAIN, soundDuration, musicLoopSeconds, midiToHz } from '../../src/sounds.js';

const WAVES = ['sine', 'square', 'triangle', 'sawtooth', 'noise'];

test('every recipe is valid: waves, 20-12000 Hz, durations > 0, envelopes fit, <= 2.5 s', () => {
  for (const [name, recipe] of Object.entries(SOUNDS)) {
    assert.ok(recipe.voices.length > 0, name);
    for (const v of recipe.voices) {
      assert.ok(WAVES.includes(v.wave), `${name}: wave ${v.wave}`);
      assert.ok(v.dur > 0 && (v.start ?? 0) >= 0, name);
      assert.ok(v.gain > 0 && v.gain <= 1, name);
      assert.ok(v.attack >= 0 && v.release >= 0 && v.attack + v.release <= v.dur + 1e-9, `${name}: envelope`);
      if (v.wave !== 'noise') {
        for (const [t, hz] of v.freq) {
          assert.ok(hz >= 20 && hz <= 12000, `${name}: ${hz} Hz`);
          assert.ok(t >= 0 && t <= v.dur + 1e-9, `${name}: curve time ${t}`);
        }
      }
      if (v.filter) assert.ok(v.filter.freq >= 20 && v.filter.freq <= 12000, name);
      if (v.pulse) assert.ok(v.pulse >= 1 && v.pulse <= 25, name);
    }
    assert.ok(soundDuration(name) <= 2.5, `${name} lasts ${soundDuration(name)} s`);
  }
});

test('the event mapping matches the plan table exactly (AC 51)', () => {
  const names = (event) => EVENT_SOUNDS[event].map((e) => e.sound);
  assert.deepEqual(Object.keys(EVENT_SOUNDS).sort(), ['fish', 'gameover', 'hit', 'levelup', 'sprinterWarn', 'start', 'win', 'yarn']);
  assert.deepEqual(names('start'), ['meow']);
  assert.deepEqual(names('fish'), ['blip']);
  assert.deepEqual(names('yarn'), ['sparkle']);
  assert.deepEqual(names('hit'), ['woof', 'hiss']);
  assert.deepEqual(names('levelup'), ['levelup']);
  assert.deepEqual(names('sprinterWarn'), ['alert']);
  assert.deepEqual(names('gameover'), ['gameover']);
  assert.deepEqual(names('win'), ['fanfare', 'purr']);
  for (const list of Object.values(EVENT_SOUNDS)) {
    for (const { sound, delay } of list) {
      assert.ok(SOUNDS[sound], sound);
      assert.ok(delay >= 0);
    }
  }
  // The purr comes after the fanfare.
  const [fanfare, purr] = EVENT_SOUNDS.win;
  assert.ok(purr.delay > fanfare.delay);
});

test('cat sounds (AC 52): meow glides up then down, hiss is noise, purr pulses <= 25 Hz for >= 0.5 s', () => {
  const glide = SOUNDS.meow.voices[0].freq.map(([, hz]) => hz);
  const peak = glide.indexOf(Math.max(...glide));
  assert.ok(peak > 0 && peak < glide.length - 1, 'peak in the middle');
  assert.ok(glide[peak] > glide[0] && glide[peak] > glide[glide.length - 1]);
  assert.ok(SOUNDS.hiss.voices.every((v) => v.wave === 'noise'));
  const rumble = SOUNDS.purr.voices.find((v) => v.pulse);
  assert.ok(rumble && rumble.pulse <= 25 && rumble.dur >= 0.5);
  // The purr also starts with a short rising meow.
  const rise = SOUNDS.purr.voices[0].freq.map(([, hz]) => hz);
  assert.ok(rise[rise.length - 1] > rise[0]);
});

test('music (AC 53): 8 bars, >= 2 voices, notes inside the loop, ~84 BPM, music gain <= half the effects gain', () => {
  assert.equal(MUSIC.bars, 8);
  assert.equal(MUSIC.bpm, 84);
  assert.ok(MUSIC.voices.length >= 2);
  const beats = MUSIC.bars * MUSIC.beatsPerBar;
  for (const voice of MUSIC.voices) {
    assert.ok(voice.notes.length > 0);
    for (const [beat, len, midi] of voice.notes) {
      assert.ok(beat >= 0 && len > 0 && beat + len <= beats + 1e-9, `${voice.name} note at ${beat}`);
      const hz = midiToHz(midi);
      assert.ok(hz >= 20 && hz <= 12000);
    }
  }
  assert.ok(Math.abs(musicLoopSeconds() - (32 * 60) / 84) < 1e-9);
  assert.ok(MUSIC_GAIN <= 0.5 * SFX_GAIN);
});

test('midiToHz: A4 = 440, an octave doubles', () => {
  assert.equal(midiToHz(69), 440);
  assert.ok(Math.abs(midiToHz(81) - 880) < 1e-9);
});
