// Pixel-art data. Pure data: no DOM access, safe to import from Node.
//
// Every sprite is { palette, rows }:
//   palette: char -> CSS colour ('.' is always transparent and never listed)
//   rows:    array of equal-length strings, one char per pixel
// render.js turns these into offscreen canvases once at start-up.
// The game loads no image files; this file is the only source of its art.

// ---------------------------------------------------------------------------
// Calico cat (16x16, side view, facing right; render.js mirrors it for left).
// White base with large solid orange and black patches and a dark plum outline,
// so it reads as a calico even at 1x. Patches: orange ear + forehead + back
// saddle + hip; black ear + cheek + tail + shoulder + flank.
// ---------------------------------------------------------------------------
export const CAT_ROLES = Object.freeze({ base: 'w', orange: 'o', black: 'b', outline: 'k' });

const cat = {
  palette: {
    k: '#3d2a4f', // outline (dark plum, so black patches stay visible against it)
    w: '#f6f2ea', // white base
    o: '#ec8a2e', // orange patches
    b: '#18161c', // black patches
    g: '#8fe05a', // eyes (green, catch the moonlight)
    p: '#f29bb0', // nose
  },
  rows: [
    '................',
    '..........k...k.',
    '.k.......kok.kbk',
    'kbk......kooobbk',
    'kbk......kogwgbk',
    'kbk......kwwpwwk',
    '.kbkkkkkkkwwwwk.',
    '..kbbbwoooooowk.',
    '..kbbwwooooowwk.',
    '..kwwwwwwwwbbwk.',
    '..kwooowwwbbbwk.',
    '..kooooowwbbbwk.',
    '..kwwwwwwwwwwwk.',
    '..kwkwk...kwkwk.',
    '..kwkwk...kwkwk.',
    '..kkkkk...kkkkk.',
  ],
};

// ---------------------------------------------------------------------------
// Dog (16x16, side view, facing right).
// ---------------------------------------------------------------------------
const dog = {
  palette: {
    k: '#1a1210', // outline
    n: '#8a5a2b', // brown coat
    t: '#c89a5a', // tan muzzle / belly
    d: '#4a2e17', // dark ear
    e: '#f5e6c8', // eye glint
    x: '#000000', // nose
    r: '#d13b3b', // red collar
  },
  rows: [
    '................',
    '................',
    '.........kkkk...',
    '........kddnnk..',
    '........kddnenkk',
    '........kdnnnnnx',
    'k.......knnntttk',
    'nk.kkkkkkrrkkkk.',
    'knknnnnnnrrnk...',
    '.knnnnnnnnnnk...',
    '.knttttttnnnk...',
    '.knnnnnnnnnnk...',
    '.knnkkkkknnnk...',
    '.knk.....knk....',
    '.knk.....knk....',
    '.kkk.....kkk....',
  ],
};

// ---------------------------------------------------------------------------
// Collectibles (12x12, same size as the item hitbox).
// ---------------------------------------------------------------------------
const fish = {
  palette: {
    k: '#0e2a3d', // outline
    b: '#5fb8e8', // body
    l: '#c4ecfa', // light belly
    f: '#3a86b8', // tail fin
    e: '#0b0a24', // eye
  },
  rows: [
    '............',
    '............',
    '......kkk...',
    'k...kkbbbk..',
    'kk.kbbbbbbk.',
    'kfkbbbbbbebk',
    'kffbbllllbbk',
    'kfkbllllllk.',
    'kk.kkllllk..',
    'k....kkkk...',
    '............',
    '............',
  ],
};

const yarn = {
  palette: {
    k: '#4a1838', // outline
    p: '#e86fa8', // pink yarn
    l: '#f7b4d2', // highlight strands
    d: '#b8407a', // shadow strands / loose end
  },
  rows: [
    '............',
    '...kkkkk....',
    '..kplpdpk...',
    '.kplpdplpk..',
    '.klpdplpdk..',
    '.kpdplpdpk..',
    '.kdplpdpdk..',
    '.kplpdpdpk..',
    '..kpdpdpk...',
    '...kkkkkddd.',
    '..........d.',
    '............',
  ],
};

// ---------------------------------------------------------------------------
// HUD icons.
// ---------------------------------------------------------------------------
const HEART_ROWS = [
  '.kk.kk.',
  'khrkrrk',
  'krrrrrk',
  '.krrrk.',
  '..krk..',
  '...k...',
];
const heart = {
  palette: { k: '#3a0d1a', r: '#e8364f', h: '#ff9aa8' },
  rows: HEART_ROWS,
};
// A lost life: same shape, dim colours.
const heartEmpty = {
  palette: { k: '#2a2340', r: '#3a3258', h: '#3a3258' },
  rows: HEART_ROWS,
};

const moon = {
  palette: {
    m: '#f5f0c8', // moon surface
    s: '#d6cc98', // craters
    g: '#fffcea', // bright rim
  },
  rows: [
    '....mmmm....',
    '..mmggmmmm..',
    '.mggmmmsmmm.',
    '.mgmmmmmmmm.',
    'mgmmsmmmmsmm',
    'mmmssmmmmmmm',
    'mmmmmmmssmmm',
    'mmsmmmmssmmm',
    '.mmmmmmmmsm.',
    '.mmmsmmmmmm.',
    '..mmmmmmmm..',
    '....mmmm....',
  ],
};

// ---------------------------------------------------------------------------
// Garden tiles (16x16). Night-tinted: the grass is a dark blue-green.
// ---------------------------------------------------------------------------
const grass = {
  palette: {
    g: '#14263f', // base (dark night blue)
    l: '#1f3d55', // lit blades
    d: '#0e1b30', // shadow blades
  },
  rows: [
    'gggggggggggggggg',
    'gggggggggggggdgg',
    'ggglggggggggglgg',
    'ggglgdgggggggggg',
    'gggggggggggggggg',
    'gggggggggldggggg',
    'gdgggggggglggggg',
    'gggggggggggggggg',
    'gggggggggggggggg',
    'ggggglgggggggggg',
    'gggggldgggggggdg',
    'ggggggggggggggdg',
    'gggggggggggggggg',
    'gldgggggggglgggg',
    'gglggggggggldggg',
    'gggggggggggggggg',
  ],
};

const bush = {
  palette: {
    k: '#081812', // outline
    d: '#123527', // shadow leaves
    m: '#1d4a36', // leaves
    l: '#2e6a4c', // moonlit leaves
  },
  rows: [
    '................',
    '................',
    '.....kkkkk......',
    '...kkmmmmmkk....',
    '..kmmlmmmmmmk...',
    '.kmmllmmdmmmmk..',
    '.kmmmmmmmmlmmk..',
    'kmmdmmmmmllmmmk.',
    'kmmmmmlmmmmmdmk.',
    'kmdmmllmmdmmmmmk',
    'kmmmmmmmmmmmmdmk',
    'kddmmmdmmmmmmddk',
    '.kdddmmmmdddddk.',
    '..kkdddddddkkk..',
    '....kkkkkkk.....',
    '................',
  ],
};

const fence = {
  palette: {
    k: '#120d1c', // outline
    w: '#4a3a52', // wood
    l: '#6a5677', // moonlit edge
    d: '#2e2338', // shadowed wood
  },
  rows: [
    '..kk......kk....',
    '.kllk....kllk...',
    '.klwk....klwk...',
    '.klwk....klwk...',
    '.klwk....klwk...',
    'kkkkkkkkkkkkkkkk',
    'llllllllllllllll',
    'dddddddddddddddd',
    'kkkkkkkkkkkkkkkk',
    '.klwk....klwk...',
    '.klwk....klwk...',
    '.klwk....klwk...',
    'kkkkkkkkkkkkkkkk',
    'wwwwwwwwwwwwwwww',
    'dddddddddddddddd',
    'kkkkkkkkkkkkkkkk',
  ],
};

// ---------------------------------------------------------------------------
// v2: the sprinter's "!" warning bubble (7x10), drawn above the dog while it
// winds up for a charge.
// ---------------------------------------------------------------------------
const alert = {
  palette: {
    k: '#3a0d1a', // outline
    w: '#fff6d8', // bubble
    r: '#e8364f', // the "!"
  },
  rows: [
    '.kkkkk.',
    'kwwrwwk',
    'kwwrwwk',
    'kwwrwwk',
    'kwwrwwk',
    'kwwwwwk',
    'kwwrwwk',
    '.kkwkk.',
    '..kwk..',
    '...k...',
  ],
};

// ---------------------------------------------------------------------------
// v2 (M7): the Golden Fish (12x12, same shape as the fish). Two palettes:
// render.js alternates them to make it shimmer.
// ---------------------------------------------------------------------------
const goldenFish = {
  palette: {
    k: '#5a3800', // outline
    b: '#f5c542', // gold body
    l: '#fff1a8', // pale gold belly
    f: '#d9931e', // tail fin
    e: '#2a1800', // eye
  },
  rows: fish.rows,
};
const goldenFishShine = {
  palette: { ...goldenFish.palette, b: '#ffe07a', l: '#ffffff', f: '#f5b43a' },
  rows: fish.rows,
};

// ---------------------------------------------------------------------------
// v2 (M8): HUD speaker icons (8x7): sound on / muted.
// ---------------------------------------------------------------------------
const speakerOn = {
  palette: { w: '#e8e4ff', s: '#9a93c9' },
  rows: [
    '...w....',
    '..ww..s.',
    'wwww.s.s',
    'wwww.s.s',
    'wwww.s.s',
    '..ww..s.',
    '...w....',
  ],
};
const speakerOff = {
  palette: { w: '#9a93c9', r: '#e8364f' },
  rows: [
    '...w....',
    '..ww....',
    'wwww.r.r',
    'wwww..r.',
    'wwww.r.r',
    '..ww....',
    '...w....',
  ],
};

export const SPRITES = Object.freeze({
  cat, dog, fish, yarn, heart, heartEmpty, moon, grass, bush, fence, alert, goldenFish, goldenFishShine,
  speakerOn, speakerOff,
});

// ---------------------------------------------------------------------------
// 5-px-tall pixel font for all on-screen text ('#' = lit). Most glyphs are
// 3 px wide; M, N and W are wider so they stay readable. Lowercase text is
// drawn in uppercase. Unknown characters are skipped.
// ---------------------------------------------------------------------------
export const FONT_WIDTH = 3; // default glyph width; M, N, W are wider
export const FONT_HEIGHT = 5;

export const FONT = Object.freeze({
  A: ['.#.', '#.#', '###', '#.#', '#.#'],
  B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'],
  F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  O: ['.##.', '#..#', '#..#', '#..#', '.##.'],
  P: ['###', '#.#', '###', '#..', '#..'],
  Q: ['.##.', '#..#', '#..#', '#.#.', '.#.#'],
  R: ['###', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
  0: ['###', '#.#', '#.#', '#.#', '###'],
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.#.', '#..', '###'],
  3: ['##.', '..#', '.#.', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '##.', '..#', '##.'],
  6: ['.##', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '##.'],
  ' ': ['...', '...', '...', '...', '...'],
  '/': ['..#', '..#', '.#.', '#..', '#..'],
  ':': ['...', '.#.', '...', '.#.', '...'],
  '.': ['...', '...', '...', '...', '.#.'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'],
  '-': ['...', '...', '###', '...', '...'],
  ',': ['...', '...', '...', '.#.', '#..'],
});

/** Width in pixels of one glyph at scale 1 (unknown characters count as 0). */
export function glyphWidth(ch) {
  const glyph = FONT[String(ch).toUpperCase()];
  return glyph ? glyph[0].length : 0;
}

/** Width in font pixels of `text` at scale 1 (1 px gap between glyphs). */
export function textWidth(text) {
  const chars = [...String(text).toUpperCase()].filter((ch) => FONT[ch]);
  if (chars.length === 0) return 0;
  return chars.reduce((sum, ch) => sum + glyphWidth(ch) + 1, 0) - 1;
}
