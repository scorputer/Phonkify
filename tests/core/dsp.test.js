import { describe, it, expect } from 'vitest';
import {
  makeSoftClipCurve,
  makeHardClipCurve,
  makeBitcrushCurve,
} from '../../src/core/distortion.js';
import { encodeWav } from '../../src/core/wav.js';
import {
  generateDemoClip,
  renderSyllable,
  resonator,
  DEMO_SYLLABLES,
} from '../../src/core/demo.js';
import { sliceAudio } from '../../src/core/slicer.js';

describe('distortion curves', () => {
  it('soft clip is odd-symmetric and peaks at 1', () => {
    const c = makeSoftClipCurve(4, 101);
    expect(c[0]).toBeCloseTo(-1);
    expect(c[100]).toBeCloseTo(1);
    expect(c[50]).toBeCloseTo(0);
  });

  it('hard clip saturates more as drive rises', () => {
    const gentle = makeHardClipCurve(0, 101);
    const hot = makeHardClipCurve(30, 101);
    expect(Math.abs(hot[60])).toBeGreaterThan(Math.abs(gentle[60]));
    expect(Math.max(...hot)).toBeLessThanOrEqual(1);
    expect(Math.min(...hot)).toBeGreaterThanOrEqual(-1);
  });

  it('negative drive is treated as zero', () => {
    expect(makeHardClipCurve(-5, 11)).toEqual(makeHardClipCurve(0, 11));
  });

  it('bitcrush quantises to 2^(bits-1) levels per side', () => {
    const c = makeBitcrushCurve(2, 201);
    const unique = new Set(Array.from(c).map((v) => v.toFixed(3)));
    expect(unique.size).toBe(5);
  });
});

describe('encodeWav', () => {
  it('writes a valid header', () => {
    const buf = encodeWav([new Float32Array([0, 1, -1]), new Float32Array([0, 0.5, -0.5])], 44100);
    const view = new DataView(buf);
    const text = (o) => String.fromCharCode(...new Uint8Array(buf, o, 4));
    expect(text(0)).toBe('RIFF');
    expect(text(8)).toBe('WAVE');
    expect(text(36)).toBe('data');
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(40, true)).toBe(3 * 2 * 2);
    expect(buf.byteLength).toBe(44 + 12);
  });

  it('interleaves and clamps samples', () => {
    const buf = encodeWav([new Float32Array([2]), new Float32Array([-2])], 8000);
    const view = new DataView(buf);
    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(-32768);
  });

  it('rejects bad input', () => {
    expect(() => encodeWav([], 8000)).toThrow(RangeError);
    expect(() => encodeWav([new Float32Array(2), new Float32Array(3)], 8000)).toThrow(RangeError);
  });
});

describe('demo clip', () => {
  it('resonator responds most near its centre frequency', () => {
    const sr = 8000;
    const tone = (f) =>
      new Float32Array(sr / 2).map((_, i) => Math.sin((2 * Math.PI * f * i) / sr));
    const energy = (a) => a.reduce((s, v) => s + v * v, 0);
    expect(energy(resonator(tone(800), 800, 80, sr))).toBeGreaterThan(
      energy(resonator(tone(2500), 800, 80, sr)),
    );
  });

  it('renders syllables of the requested length, falling back for unknown vowels', () => {
    expect(renderSyllable('a', 200, 0.1, 8000)).toHaveLength(800);
    expect(renderSyllable('zz', 200, 0.1, 8000)).toHaveLength(800);
  });

  it('is normalised to 0.9 and slices into several pieces', () => {
    const sr = 16000;
    const clip = generateDemoClip(sr);
    const peak = clip.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak).toBeCloseTo(0.9);
    const slices = sliceAudio(clip, sr);
    expect(slices.length).toBeGreaterThanOrEqual(3);
    expect(slices.length).toBeLessThanOrEqual(DEMO_SYLLABLES.length + 1);
  });
});
