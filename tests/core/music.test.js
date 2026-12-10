import { describe, it, expect } from 'vitest';
import {
  clamp,
  midiToFreq,
  semitonesToRatio,
  scaleDegree,
  sixteenthDuration,
  swingOffset,
  MINOR_SCALE,
  PHRYGIAN_DOMINANT,
} from '../../src/core/music.js';

describe('clamp', () => {
  it('limits values to the range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });
});

describe('midiToFreq', () => {
  it('maps A4 to 440 Hz and octaves to doublings', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(81)).toBeCloseTo(880);
    expect(midiToFreq(57)).toBeCloseTo(220);
  });
});

describe('semitonesToRatio', () => {
  it('returns 1 for unison and 2 for an octave', () => {
    expect(semitonesToRatio(0)).toBe(1);
    expect(semitonesToRatio(12)).toBeCloseTo(2);
    expect(semitonesToRatio(-12)).toBeCloseTo(0.5);
  });
});

describe('scaleDegree', () => {
  it('reads degrees within the first octave', () => {
    expect(scaleDegree(MINOR_SCALE, 0)).toBe(0);
    expect(scaleDegree(MINOR_SCALE, 2)).toBe(3);
  });

  it('wraps upward and downward by octaves', () => {
    expect(scaleDegree(MINOR_SCALE, 7)).toBe(12);
    expect(scaleDegree(MINOR_SCALE, 8)).toBe(14);
    expect(scaleDegree(MINOR_SCALE, -1)).toBe(-2);
    expect(scaleDegree(PHRYGIAN_DOMINANT, -7)).toBe(-12);
  });
});

describe('sixteenthDuration', () => {
  it('is a quarter of a beat', () => {
    expect(sixteenthDuration(120)).toBeCloseTo(0.125);
  });

  it('rejects non-positive tempos', () => {
    expect(() => sixteenthDuration(0)).toThrow(RangeError);
    expect(() => sixteenthDuration(NaN)).toThrow(RangeError);
  });
});

describe('swingOffset', () => {
  it('only delays odd steps', () => {
    expect(swingOffset(0, 0.1, 1)).toBe(0);
    expect(swingOffset(1, 0.1, 1)).toBeCloseTo(0.05);
  });

  it('clamps swing into 0..1', () => {
    expect(swingOffset(1, 0.1, 5)).toBeCloseTo(0.05);
    expect(swingOffset(1, 0.1, -1)).toBe(0);
  });
});
