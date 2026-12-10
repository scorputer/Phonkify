import { describe, it, expect } from 'vitest';
import {
  BREAK_DISTORTIONS,
  breakDistortionCurve,
  makeHardClipCurve,
  makeSoftClipCurve,
  makeBitcrushCurve,
} from '../../src/core/distortion.js';
import {
  makeBreakFx,
  BREAK_DRIFT_RANGE,
  MIN_BREAK_DRIFT,
  generateChops,
  generateSong,
  BREAK_BAR,
} from '../../src/core/pattern.js';
import { getStyle, STEPS_PER_BAR } from '../../src/core/styles.js';
import { createRng } from '../../src/core/random.js';

describe('breakDistortionCurve', () => {
  it('builds each distortion type from the matching curve', () => {
    expect(breakDistortionCurve('clip', 1)).toEqual(makeHardClipCurve(25));
    expect(breakDistortionCurve('fuzz', 1)).toEqual(makeSoftClipCurve(12));
    expect(breakDistortionCurve('crush', 1)).toEqual(makeBitcrushCurve(2));
    expect(breakDistortionCurve('crush', 0)).toEqual(makeBitcrushCurve(8));
  });

  it('gets harsher as the amount rises', () => {
    const at = (type, a) => breakDistortionCurve(type, a)[600]; // an input of about 0.17
    expect(at('clip', 0.9)).toBeGreaterThan(at('clip', 0.2));
    expect(at('fuzz', 0.9)).toBeGreaterThan(at('fuzz', 0.2));
    const levels = (a) => new Set(breakDistortionCurve('crush', a)).size;
    expect(levels(0.9)).toBeLessThan(levels(0.2));
  });

  it('caches curves per quantised amount and clamps the amount', () => {
    expect(breakDistortionCurve('clip', 0.5)).toBe(breakDistortionCurve('clip', 0.51));
    expect(breakDistortionCurve('fuzz', 3)).toBe(breakDistortionCurve('fuzz', 1));
    expect(breakDistortionCurve('fuzz', -1)).toBe(breakDistortionCurve('fuzz', 0));
  });

  it('keeps every curve inside [-1, 1]', () => {
    for (const type of BREAK_DISTORTIONS) {
      for (const a of [0, 0.5, 1]) {
        const c = breakDistortionCurve(type, a);
        expect(Math.max(...c.map(Math.abs))).toBeLessThanOrEqual(1);
      }
    }
  });

  it('rejects unknown types', () => {
    expect(() => breakDistortionCurve('flanger', 0.5)).toThrow(RangeError);
  });
});

describe('makeBreakFx', () => {
  const draws = (() => {
    const rng = createRng(17);
    return Array.from({ length: 500 }, () => makeBreakFx(rng));
  })();

  it('keeps drift inside its range, mostly downward', () => {
    const [lo, hi] = BREAK_DRIFT_RANGE;
    for (const { drift } of draws) {
      expect(drift).toBeGreaterThanOrEqual(lo);
      expect(drift).toBeLessThanOrEqual(hi);
    }
    for (const { drift } of draws) {
      if (drift !== 0) expect(Math.abs(drift)).toBeGreaterThanOrEqual(MIN_BREAK_DRIFT);
      if (drift < 0) expect(drift).toBeLessThanOrEqual(-1);
    }
    const down = draws.filter((d) => d.drift < 0).length;
    const up = draws.filter((d) => d.drift > 0).length;
    expect(down).toBeGreaterThan(up);
  });

  it('is random: some hits stay clean, and every distortion type appears', () => {
    expect(draws.some((d) => d.drift === 0)).toBe(true);
    expect(draws.some((d) => d.distortion === null)).toBe(true);
    const types = new Set(draws.filter((d) => d.distortion).map((d) => d.distortion.type));
    expect([...types].sort()).toEqual([...BREAK_DISTORTIONS].sort());
    for (const { distortion } of draws) {
      if (!distortion) continue;
      expect(distortion.amount).toBeGreaterThanOrEqual(0.35);
      expect(distortion.amount).toBeLessThanOrEqual(1);
    }
  });

  it('is deterministic for a seed', () => {
    expect(makeBreakFx(createRng(3))).toEqual(makeBreakFx(createRng(3)));
  });
});

describe('vocal break chops', () => {
  const from = BREAK_BAR * STEPS_PER_BAR;
  const bar = (chops, b) => chops.slice(b * STEPS_PER_BAR, (b + 1) * STEPS_PER_BAR);

  it('keeps the first hit clean and gives the rest drift or distortion', () => {
    let effected = 0;
    for (let seed = 0; seed < 20; seed++) {
      const chops = generateChops(getStyle('phonk'), 4, createRng(seed));
      expect(chops[from]).toMatchObject({ drift: 0, distortion: null });
      for (const ev of bar(chops, BREAK_BAR).slice(1).filter(Boolean)) {
        expect(ev).toHaveProperty('drift');
        expect(ev).toHaveProperty('distortion');
        if (ev.drift !== 0 || ev.distortion) effected++;
      }
    }
    expect(effected).toBeGreaterThan(100);
  });

  it('leaves every other bar without break effects', () => {
    const chops = generateChops(getStyle('funk'), 4, createRng(5));
    for (const b of [0, 1, 3]) {
      for (const ev of bar(chops, b).filter(Boolean)) {
        expect(ev.drift).toBeUndefined();
        expect(ev.distortion).toBeUndefined();
      }
    }
  });

  it('still plays the hook in order on every eighth note', () => {
    const song = generateSong({ style: 'phonk', sliceCount: 3, seed: 4 });
    const hits = bar(song.lanes.chop, BREAK_BAR);
    hits.forEach((ev, i) => expect(Boolean(ev)).toBe(i % 2 === 0));
    expect(hits.every((ev) => !ev || ev.pitch === 0)).toBe(true);
  });
});
