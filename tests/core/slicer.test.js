import { describe, it, expect } from 'vitest';
import {
  toMono,
  frameEnergies,
  trimSilence,
  detectOnsets,
  equalSlices,
  boundariesToSlices,
  limitSlices,
  sliceAudio,
} from '../../src/core/slicer.js';

const SR = 8000;

/** Silence with short tone bursts starting at the given times (seconds). */
function bursts(times, { length = 1.6, burst = 0.12, freq = 300 } = {}) {
  const out = new Float32Array(Math.round(length * SR));
  for (const t of times) {
    const start = Math.round(t * SR);
    const n = Math.round(burst * SR);
    for (let i = 0; i < n && start + i < out.length; i++) {
      out[start + i] = 0.8 * Math.sin((2 * Math.PI * freq * i) / SR);
    }
  }
  return out;
}

describe('toMono', () => {
  it('returns an empty array for no channels', () => {
    expect(toMono([]).length).toBe(0);
  });

  it('passes a single channel through', () => {
    const ch = new Float32Array([0.1, 0.2]);
    expect(toMono([ch])).toBe(ch);
  });

  it('averages multiple channels', () => {
    const out = toMono([new Float32Array([1, 0]), new Float32Array([0, 1])]);
    expect(Array.from(out)).toEqual([0.5, 0.5]);
  });
});

describe('frameEnergies', () => {
  it('computes RMS per frame', () => {
    const e = frameEnergies(new Float32Array([1, 1, 1, 1, 0, 0, 0, 0]), 4, 4);
    expect(Array.from(e)).toEqual([1, 0]);
  });

  it('handles input shorter than a frame', () => {
    expect(frameEnergies(new Float32Array([0.5]), 4, 2).length).toBe(1);
  });

  it('returns empty for empty input', () => {
    expect(frameEnergies(new Float32Array(0), 4, 2).length).toBe(0);
  });

  it('rejects invalid sizes', () => {
    expect(() => frameEnergies(new Float32Array(4), 0, 1)).toThrow(RangeError);
  });
});

describe('trimSilence', () => {
  it('finds the audible region', () => {
    const s = new Float32Array([0, 0, 0.5, 0.2, 0, 0]);
    expect(trimSilence(s, 0.1)).toEqual({ start: 2, end: 4 });
  });

  it('returns the whole buffer when silent', () => {
    expect(trimSilence(new Float32Array(5), 0.1)).toEqual({ start: 0, end: 5 });
  });
});

describe('detectOnsets', () => {
  it('finds each burst', () => {
    const onsets = detectOnsets(bursts([0.2, 0.6, 1.0]), SR, { frameSize: 256, hopSize: 128 });
    expect(onsets).toHaveLength(3);
    [0.2, 0.6, 1.0].forEach((t, i) => expect(Math.abs(onsets[i] / SR - t)).toBeLessThan(0.04));
  });

  it('finds nothing in silence', () => {
    expect(detectOnsets(new Float32Array(SR), SR)).toEqual([]);
  });

  it('respects the minimum gap', () => {
    const onsets = detectOnsets(bursts([0.2, 0.24]), SR, {
      frameSize: 256,
      hopSize: 128,
      minSliceSeconds: 0.2,
    });
    expect(onsets).toHaveLength(1);
  });
});

describe('equalSlices', () => {
  it('covers the range contiguously', () => {
    const s = equalSlices(10, 110, 4);
    expect(s).toHaveLength(4);
    expect(s[0].start).toBe(10);
    expect(s[3].end).toBe(110);
    for (let i = 1; i < s.length; i++) expect(s[i].start).toBe(s[i - 1].end);
  });

  it('drops empty slices when the range is tiny', () => {
    expect(equalSlices(0, 2, 4).every((s) => s.end > s.start)).toBe(true);
  });

  it('rejects counts below 1', () => {
    expect(() => equalSlices(0, 10, 0)).toThrow(RangeError);
  });
});

describe('boundariesToSlices', () => {
  it('converts boundaries to slices', () => {
    expect(boundariesToSlices([0, 100, 200], 10)).toEqual([
      { start: 0, end: 100 },
      { start: 100, end: 200 },
    ]);
  });

  it('merges short slices into the previous one', () => {
    expect(boundariesToSlices([0, 100, 105, 200], 10)).toEqual([
      { start: 0, end: 105 },
      { start: 105, end: 200 },
    ]);
  });

  it('merges a short first slice forward', () => {
    expect(boundariesToSlices([0, 5, 100], 10)).toEqual([{ start: 0, end: 100 }]);
  });

  it('skips zero-length segments', () => {
    expect(boundariesToSlices([0, 0, 50], 1)).toEqual([{ start: 0, end: 50 }]);
  });
});

describe('limitSlices', () => {
  it('merges the shortest slices until under the limit', () => {
    const slices = [
      { start: 0, end: 100 },
      { start: 100, end: 110 },
      { start: 110, end: 300 },
    ];
    const out = limitSlices(slices, 2);
    expect(out).toEqual([
      { start: 0, end: 110 },
      { start: 110, end: 300 },
    ]);
    expect(slices).toHaveLength(3);
  });

  it('merges right when the shortest is first', () => {
    const out = limitSlices(
      [
        { start: 0, end: 5 },
        { start: 5, end: 100 },
      ],
      1,
    );
    expect(out).toEqual([{ start: 0, end: 100 }]);
  });
});

describe('sliceAudio', () => {
  it('returns [] for empty input', () => {
    expect(sliceAudio(new Float32Array(0), SR)).toEqual([]);
  });

  it('slices at detected onsets', () => {
    const slices = sliceAudio(bursts([0.2, 0.6, 1.0]), SR, { frameSize: 256, hopSize: 128 });
    expect(slices).toHaveLength(3);
    for (let i = 1; i < slices.length; i++) expect(slices[i].start).toBe(slices[i - 1].end);
  });

  it('falls back to equal slices for a steady sound', () => {
    const tone = new Float32Array(SR).map((_, i) => 0.5 * Math.sin(i / 3));
    const slices = sliceAudio(tone, SR, { fallbackSlices: 4 });
    expect(slices).toHaveLength(4);
  });

  it('never exceeds maxSlices', () => {
    const times = Array.from({ length: 12 }, (_, i) => 0.1 + i * 0.12);
    const slices = sliceAudio(bursts(times, { burst: 0.05 }), SR, {
      frameSize: 256,
      hopSize: 64,
      maxSlices: 5,
    });
    expect(slices.length).toBeLessThanOrEqual(5);
  });
});
