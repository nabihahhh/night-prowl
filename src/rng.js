// Seedable pseudo-random number generator (mulberry32).
// Pure: no DOM access, safe to import from Node. The same seed always gives the
// same sequence, which makes spawns and dog paths repeatable in tests.

/**
 * Create a seeded RNG.
 * @param {number} seed Any number; it is reduced to an unsigned 32-bit integer.
 * @returns {{ seed:number, next():number, range(a:number,b:number):number, int(a:number,b:number):number }}
 */
export function createRng(seed) {
  const initial = (Number(seed) || 0) >>> 0;
  let s = initial;

  // mulberry32: returns a float in [0, 1).
  function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    seed: initial,
    next,
    /** Float in [a, b). */
    range(a, b) {
      return a + (b - a) * next();
    },
    /** Integer in [a, b], both ends inclusive. */
    int(a, b) {
      return a + Math.floor(next() * (b - a + 1));
    },
  };
}

export default createRng;
