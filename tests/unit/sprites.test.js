// Sprite data checks (T4.2) and the calico check (AC 25 a-c), plus the pixel font.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { SPRITES, CAT_ROLES, FONT, FONT_WIDTH, FONT_HEIGHT, textWidth, glyphWidth } from '../../src/sprites.js';

function rgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  assert.ok(m, `not a #rrggbb colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Hue in degrees (0-360) of an rgb triple. */
function hue([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

// Colour classes used by the calico check.
const isWhite = (c) => Math.min(...c) >= 200 && Math.max(...c) - Math.min(...c) <= 40;
const isOrange = (c) => hue(c) >= 15 && hue(c) <= 45 && c[0] >= 180 && c[0] - c[2] >= 100;
const isBlack = (c) => Math.max(...c) <= 50;

/** Count of each palette char among the sprite's pixels ('.' excluded). */
function pixelCounts(sprite) {
  const counts = {};
  for (const row of sprite.rows) for (const ch of row) if (ch !== '.') counts[ch] = (counts[ch] || 0) + 1;
  return counts;
}

describe('sprite data (T4.2, AC 26)', () => {
  const required = ['cat', 'dog', 'fish', 'yarn', 'heart', 'moon', 'grass', 'bush', 'fence', 'alert', 'goldenFish', 'goldenFishShine', 'speakerOn', 'speakerOff'];

  test('every required sprite exists', () => {
    for (const name of required) assert.ok(SPRITES[name], name);
  });

  for (const [name, sprite] of Object.entries(SPRITES)) {
    test(`${name}: rows are non-empty and all the same length`, () => {
      assert.ok(sprite.rows.length > 0);
      const w = sprite.rows[0].length;
      assert.ok(w > 0);
      sprite.rows.forEach((row, i) => assert.equal(row.length, w, `row ${i}`));
    });

    test(`${name}: every char is in the palette ('.' = transparent) and every colour is valid`, () => {
      assert.ok(!('.' in sprite.palette), "'.' must not be in the palette");
      for (const row of sprite.rows) {
        for (const ch of row) if (ch !== '.') assert.ok(ch in sprite.palette, `char '${ch}' not in palette`);
      }
      for (const colour of Object.values(sprite.palette)) rgb(colour);
    });
  }

  test('sizes: cat and dog 16x16, tiles 16x16, items 12x12', () => {
    const size = (s) => [s.rows[0].length, s.rows.length];
    for (const name of ['cat', 'dog', 'grass', 'bush', 'fence']) assert.deepEqual(size(SPRITES[name]), [16, 16], name);
    for (const name of ['fish', 'yarn', 'goldenFish', 'goldenFishShine']) assert.deepEqual(size(SPRITES[name]), [12, 12], name);
  });

  test('tiles have no transparent pixels where they must cover the ground', () => {
    assert.ok(SPRITES.grass.rows.every((row) => !row.includes('.')));
  });
});

describe('calico cat (AC 25 a-c)', () => {
  const cat = SPRITES.cat;
  const colour = (role) => rgb(cat.palette[CAT_ROLES[role]]);

  test('(a) the palette has a white, an orange and a black tone', () => {
    assert.ok(isWhite(colour('base')), `base ${cat.palette[CAT_ROLES.base]} is not white`);
    assert.ok(isOrange(colour('orange')), `orange ${cat.palette[CAT_ROLES.orange]} is not orange`);
    assert.ok(isBlack(colour('black')), `black ${cat.palette[CAT_ROLES.black]} is not black`);
    // The outline is a separate colour from the black patches.
    assert.notEqual(cat.palette[CAT_ROLES.outline], cat.palette[CAT_ROLES.black]);
  });

  test('(b) white is the most common non-transparent, non-outline colour', () => {
    const counts = pixelCounts(cat);
    delete counts[CAT_ROLES.outline];
    const [top] = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    assert.equal(top[0], CAT_ROLES.base, `most common is '${top[0]}'`);
  });

  test('(c) orange and black each fill at least 10% of the non-transparent pixels', () => {
    const counts = pixelCounts(cat);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    for (const role of ['orange', 'black']) {
      const share = counts[CAT_ROLES[role]] / total;
      assert.ok(share >= 0.1, `${role} is ${(share * 100).toFixed(1)}%`);
    }
  });
});

describe('pixel font', () => {
  test('covers A-Z, 0-9 and the punctuation used on screen', () => {
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 /:.!-') assert.ok(FONT[ch], `missing '${ch}'`);
  });

  test(`every glyph is ${FONT_HEIGHT} rows of equal width (${FONT_WIDTH}-5 px) using only '#' and '.'`, () => {
    for (const [ch, glyph] of Object.entries(FONT)) {
      assert.equal(glyph.length, FONT_HEIGHT, ch);
      const w = glyph[0].length;
      assert.ok(w >= FONT_WIDTH && w <= 5, ch);
      for (const row of glyph) assert.match(row, new RegExp(`^[#.]{${w}}$`), ch);
    }
  });

  test('no two glyphs are identical (H1)', () => {
    const seen = new Map();
    for (const [ch, glyph] of Object.entries(FONT)) {
      if (ch === ' ') continue;
      const key = glyph.join('/');
      assert.ok(!seen.has(key), `'${ch}' looks exactly like '${seen.get(key)}'`);
      seen.set(key, ch);
    }
  });

  test('P has a closed bowl and differs from F in the right-hand column of rows 0-2 (H1)', () => {
    const right = (g) => [0, 1, 2].map((r) => g[r][g[r].length - 1]).join('');
    assert.equal(right(FONT.P), '###', 'P bowl must be closed on the right');
    assert.notEqual(right(FONT.P), right(FONT.F));
    assert.equal(FONT.P[0], FONT.R[0], 'R has the same top as P (H3)');
  });

  test('O is a rounded 4-wide letter, different from the digit 0 (H2)', () => {
    assert.equal(FONT.O[0].length, 4);
    assert.notDeepEqual(FONT.O, FONT[0]);
  });

  test('textWidth counts glyphs plus 1 px gaps', () => {
    assert.equal(textWidth(''), 0);
    assert.equal(textWidth('A'), 3);
    assert.equal(textWidth('AB'), 7);
    assert.equal(textWidth('am'), 3 + 1 + glyphWidth('M'));
    assert.equal(glyphWidth('?'), 0, 'unknown characters take no space');
  });
});
