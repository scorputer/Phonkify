/**
 * Seeded pseudo-random utilities.
 *
 * Every generator in Phonkify takes an explicit RNG so that a remix can be
 * reproduced exactly from its seed (and so tests are deterministic).
 */

/**
 * Create a Mulberry32 PRNG.
 * @param {number} seed - Any integer; it is coerced to an unsigned 32-bit value.
 * @returns {() => number} Function returning floats in [0, 1).
 */
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a new random seed suitable for {@link createRng}.
 * @param {() => number} [source=Math.random] - Entropy source.
 * @returns {number} Unsigned 32-bit integer.
 */
export function randomSeed(source = Math.random) {
  return Math.floor(source() * 4294967296) >>> 0;
}

/**
 * Integer in the inclusive range [min, max].
 * @param {() => number} rng
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function randInt(rng, min, max) {
  if (max < min) throw new RangeError(`randInt: max (${max}) < min (${min})`);
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Pick one element from a non-empty array.
 * @template T
 * @param {() => number} rng
 * @param {readonly T[]} items
 * @returns {T}
 */
export function pick(rng, items) {
  if (!items.length) throw new RangeError('pick: empty array');
  return items[Math.floor(rng() * items.length)];
}

/**
 * True with the given probability.
 * @param {() => number} rng
 * @param {number} probability - 0..1
 * @returns {boolean}
 */
export function chance(rng, probability) {
  return rng() < probability;
}

/**
 * Return a shuffled copy of an array (Fisher-Yates). The input is not mutated.
 * @template T
 * @param {() => number} rng
 * @param {readonly T[]} items
 * @returns {T[]}
 */
export function shuffle(rng, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
