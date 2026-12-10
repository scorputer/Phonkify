import { describe, it, expect } from 'vitest';
import { createRng, randomSeed, randInt, pick, chance, shuffle } from '../../src/core/random.js';

describe('createRng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());
  });

  it('differs between seeds', () => {
    expect(createRng(1)()).not.toBe(createRng(2)());
  });

  it('returns values in [0, 1)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('randomSeed', () => {
  it('maps the source into an unsigned 32-bit integer', () => {
    expect(randomSeed(() => 0)).toBe(0);
    expect(randomSeed(() => 0.5)).toBe(2147483648);
    expect(randomSeed(() => 0.9999999999)).toBeLessThanOrEqual(4294967295);
  });

  it('defaults to Math.random', () => {
    expect(Number.isInteger(randomSeed())).toBe(true);
  });
});

describe('randInt', () => {
  it('stays inside the inclusive range', () => {
    const rng = createRng(3);
    const seen = new Set();
    for (let i = 0; i < 500; i++) {
      const v = randInt(rng, -2, 2);
      expect(v).toBeGreaterThanOrEqual(-2);
      expect(v).toBeLessThanOrEqual(2);
      seen.add(v);
    }
    expect(seen.size).toBe(5);
  });

  it('throws when max < min', () => {
    expect(() => randInt(createRng(1), 3, 1)).toThrow(RangeError);
  });
});

describe('pick', () => {
  it('returns an element of the array', () => {
    const items = ['a', 'b', 'c'];
    expect(items).toContain(pick(createRng(9), items));
  });

  it('throws on empty arrays', () => {
    expect(() => pick(createRng(1), [])).toThrow(RangeError);
  });
});

describe('chance', () => {
  it('respects 0 and 1 probabilities', () => {
    const rng = createRng(5);
    for (let i = 0; i < 50; i++) {
      expect(chance(rng, 0)).toBe(false);
      expect(chance(rng, 1)).toBe(true);
    }
  });
});

describe('shuffle', () => {
  it('returns a permutation without mutating the input', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = shuffle(createRng(11), input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...out].sort()).toEqual(input);
  });

  it('handles empty and single arrays', () => {
    expect(shuffle(createRng(1), [])).toEqual([]);
    expect(shuffle(createRng(1), [7])).toEqual([7]);
  });
});
