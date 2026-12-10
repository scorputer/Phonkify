import { describe, it, expect } from 'vitest';
import { peakOf, normalizeGain } from '../../src/core/level.js';
import { planIntro, INTRO_DEFAULTS } from '../../src/core/intro.js';
import { makeSafetyCurve } from '../../src/core/distortion.js';
import {
  applyVocalBreak,
  generateSong,
  generateChops,
  stepsUntilNextBass,
  SECTIONS,
  BREAK_BAR,
  emptyLanes,
} from '../../src/core/pattern.js';
import { getStyle, STEPS_PER_BAR } from '../../src/core/styles.js';
import { createRng } from '../../src/core/random.js';

describe('level', () => {
  it('finds the peak across channels', () => {
    expect(peakOf([new Float32Array([0.1, -0.5]), new Float32Array([0.25])])).toBe(0.5);
    expect(peakOf([])).toBe(0);
  });

  it('normalises quiet clips up and loud clips down', () => {
    expect(normalizeGain(0.25)).toBeCloseTo(3.8);
    expect(normalizeGain(1.9)).toBeCloseTo(0.5);
    expect(normalizeGain(0.5, { target: 1 })).toBe(2);
  });

  it('caps the boost and ignores silence', () => {
    expect(normalizeGain(0.001)).toBe(16);
    expect(normalizeGain(0.001, { maxGain: 4 })).toBe(4);
    expect(normalizeGain(0)).toBe(1);
    expect(normalizeGain(NaN)).toBe(1);
  });
});

describe('planIntro', () => {
  const sr = 1000;
  const slices = [
    { start: 0, end: 500 },
    { start: 500, end: 1500 },
  ];

  it('warps part-way through the last slice', () => {
    const plan = planIntro({ slices, sampleRate: sr, bpm: 120 });
    expect(plan.lastSlice).toBe(1);
    expect(plan.warpTime).toBeCloseTo((500 + 1000 * INTRO_DEFAULTS.warpFraction) / sr);
    expect(plan.riserStart).toBe(plan.warpTime);
  });

  it('times the tape stop, stutters and drop on the sixteenth grid', () => {
    const plan = planIntro({ slices, sampleRate: sr, bpm: 120 });
    const step = 0.125;
    expect(plan.tapeStopDuration).toBeCloseTo(INTRO_DEFAULTS.tapeStopSteps * step);
    expect(plan.stutters).toHaveLength(INTRO_DEFAULTS.stutterSteps);
    expect(plan.stutters[0].time).toBeCloseTo(plan.warpTime + plan.tapeStopDuration);
    expect(plan.stutters[1].time - plan.stutters[0].time).toBeCloseTo(step);
    expect(plan.beatStart).toBeCloseTo(plan.stutters.at(-1).time + step);
  });

  it('stutters fall in pitch into the drop', () => {
    const pitches = planIntro({ slices, sampleRate: sr, bpm: 140 }).stutters.map((s) => s.pitch);
    expect(pitches).toEqual([...pitches].sort((a, b) => b - a));
    expect(pitches.at(-1)).toBe(-12);
  });

  it('honours options, clamping the warp fraction and cycling pitches', () => {
    const plan = planIntro(
      { slices, sampleRate: sr, bpm: 120 },
      { warpFraction: 2, stutterSteps: 3, stutterPitches: [5, 7] },
    );
    expect(plan.warpTime).toBeCloseTo(1.5);
    expect(plan.stutters.map((s) => s.pitch)).toEqual([5, 7, 5]);
  });

  it('returns null without slices or a valid sample rate', () => {
    expect(planIntro({ slices: [], sampleRate: sr, bpm: 120 })).toBeNull();
    expect(planIntro({ slices, sampleRate: 0, bpm: 120 })).toBeNull();
  });
});

describe('vocal break', () => {
  it('defines the song form with one break bar', () => {
    expect(SECTIONS).toEqual(['hook', 'groove', 'break', 'climb']);
    expect(BREAK_BAR).toBe(2);
  });

  it('clears the beat except a downbeat kick, keeping chops and other bars', () => {
    const song = generateSong({ style: 'funk', sliceCount: 4, seed: 5 });
    const raw = song.lanes;
    const out = applyVocalBreak(raw, 1);
    const from = STEPS_PER_BAR;
    const bar = (lane) => lane.slice(from, from + STEPS_PER_BAR);
    expect(bar(out.kick)).toEqual([1, ...new Array(15).fill(0)]);
    for (const lane of ['snare', 'hat', 'perc']) {
      expect(bar(out[lane]).every((v) => v === 0)).toBe(true);
    }
    for (const lane of ['bass', 'melody']) {
      expect(bar(out[lane]).every((v) => v === null)).toBe(true);
    }
    expect(out.chop).toEqual(raw.chop);
    expect(out.chop).not.toBe(raw.chop);
    expect(out.kick.slice(0, from)).toEqual(raw.kick.slice(0, from));
  });

  it('is applied to generated songs that have slices', () => {
    const song = generateSong({ style: 'phonk', sliceCount: 3, seed: 9 });
    const from = BREAK_BAR * STEPS_PER_BAR;
    expect(song.sections).toEqual(SECTIONS);
    expect(song.lanes.hat.slice(from, from + STEPS_PER_BAR).every((v) => v === 0)).toBe(true);
    expect(song.lanes.bass.slice(from, from + STEPS_PER_BAR).every((v) => v === null)).toBe(true);
  });

  it('is not applied when there is no clip to fill the gap', () => {
    const song = generateSong({ style: 'phonk', sliceCount: 0, seed: 9 });
    const from = BREAK_BAR * STEPS_PER_BAR;
    expect(song.lanes.hat.slice(from, from + STEPS_PER_BAR).some((v) => v === 1)).toBe(true);
  });

  it('fills the break with the hook slices in order on every eighth note', () => {
    const chops = generateChops(getStyle('phonk'), 5, createRng(3));
    const bar = chops.slice(BREAK_BAR * STEPS_PER_BAR, (BREAK_BAR + 1) * STEPS_PER_BAR);
    bar.forEach((ev, i) => expect(Boolean(ev)).toBe(i % 2 === 0));
    const firstLoop = bar
      .filter(Boolean)
      .slice(0, 4)
      .map((e) => e.slice);
    expect(firstLoop).toEqual([...firstLoop].sort((a, b) => a - b));
    expect(bar.filter(Boolean).every((e) => e.pitch === 0 && !e.reverse)).toBe(true);
  });

  it('stops 808 notes at the next kick so they do not ring through the break', () => {
    const lanes = emptyLanes();
    lanes.bass[0] = { note: 29, glide: false };
    lanes.kick[0] = 1;
    lanes.kick[6] = 1;
    expect(stepsUntilNextBass(lanes.bass, 0)).toBe(64);
    expect(stepsUntilNextBass(lanes.bass, 0, lanes.kick)).toBe(6);
  });
});

describe('makeSafetyCurve', () => {
  it('is unity below the knee and never exceeds the ceiling', () => {
    const c = makeSafetyCurve(0.98, 0.85, 2001);
    expect(c[1000]).toBeCloseTo(0);
    expect(c[1500]).toBeCloseTo(0.5, 2);
    expect(Math.max(...c)).toBeLessThanOrEqual(0.98);
    expect(Math.min(...c)).toBeGreaterThanOrEqual(-0.98);
    expect(c[2000]).toBeGreaterThan(0.95);
  });

  it('is monotonic', () => {
    const c = makeSafetyCurve();
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]);
  });
});
