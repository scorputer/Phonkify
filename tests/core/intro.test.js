import { describe, it, expect } from 'vitest';
import {
  planIntro,
  pickIntroHit,
  creepSong,
  INTRO_DEFAULTS,
  INTRO_HIT_VOL,
} from '../../src/core/intro.js';
import { generateSong } from '../../src/core/pattern.js';
import { BASS_ROOT_MIDI, MELODY_ROOT_MIDI } from '../../src/core/styles.js';

const SR = 1000;
const SLICES = [
  { start: 0, end: 500 },
  { start: 500, end: 1500 },
];
/** 120 BPM: a sixteenth is 0.125 s, so the 32-step creep-in is 4 s. */
const STEP = 0.125;
const song = generateSong({ style: 'phonk', sliceCount: 2, seed: 7, bpm: 120 });

function plan(overrides = {}, options = {}) {
  return planIntro({ duration: 1.5, slices: SLICES, sampleRate: SR, song, ...overrides }, options);
}

describe('planIntro timeline', () => {
  it('plays the clip, hits, then plays the clip again after the hit rings', () => {
    const p = plan();
    expect(p.hit.time).toBe(1.5);
    expect(p.hit.duration).toBeCloseTo(INTRO_DEFAULTS.hitGapSteps * STEP);
    expect(p.secondPlay).toBeCloseTo(1.5 + INTRO_DEFAULTS.hitGapSteps * STEP);
  });

  it('creeps the beat in halfway through the second play, for half a loop', () => {
    const p = plan();
    expect(p.creepStart).toBeCloseTo(p.secondPlay + 0.75);
    expect(p.creepSteps).toBe(32);
    expect(p.riserStart).toBe(p.creepStart);
    expect(p.creepCutoff).toBe(INTRO_DEFAULTS.creepCutoff);
    expect(p.creepLevel).toBe(INTRO_DEFAULTS.creepLevel);
  });

  it('drops on a bar line of the creep-in', () => {
    const p = plan();
    const bars = (p.beatStart - p.creepStart) / (16 * STEP);
    expect(bars).toBeCloseTo(2);
    expect(Number.isInteger(Math.round(bars * 1e9) / 1e9)).toBe(true);
  });

  it('warps a short clip on its last syllable', () => {
    const p = plan();
    expect(p.warpTime).toBeCloseTo(p.secondPlay + (500 + 1000 * INTRO_DEFAULTS.warpFraction) / SR);
    expect(p.tapeStopDuration).toBeCloseTo(INTRO_DEFAULTS.tapeStopSteps * STEP);
    expect(p.tapeStopRate).toBe(INTRO_DEFAULTS.tapeStopRate);
  });

  it('tape-stops a long clip right into the drop', () => {
    const long = [{ start: 0, end: 20000 }];
    const p = plan({ duration: 20, slices: long });
    expect(p.warpTime + p.tapeStopDuration).toBeCloseTo(p.beatStart);
  });

  it('never warps before the second play starts', () => {
    const p = plan({}, { creepAt: 0, creepSteps: 1 });
    expect(p.warpTime).toBe(p.secondPlay);
  });

  it('honours and clamps options', () => {
    const p = plan({}, { creepAt: 2, creepSteps: 16, warpFraction: -1, hitGapSteps: 8 });
    expect(p.secondPlay).toBeCloseTo(1.5 + 8 * STEP);
    expect(p.creepStart).toBeCloseTo(p.secondPlay + 1.5);
    expect(p.beatStart - p.creepStart).toBeCloseTo(16 * STEP);
  });

  it('returns null for Original or when there is nothing to play', () => {
    const original = generateSong({ style: 'original', sliceCount: 2, seed: 1 });
    expect(plan({ song: original })).toBeNull();
    expect(plan({ song: null })).toBeNull();
    expect(plan({ duration: 0 })).toBeNull();
    expect(plan({ slices: [] })).toBeNull();
    expect(plan({ sampleRate: 0 })).toBeNull();
  });
});

describe('pickIntroHit', () => {
  it('picks one of the song’s own voices, at its first note, loud', () => {
    const hit = pickIntroHit(song);
    expect(['melody', 'bass', 'layer']).toContain(hit.lane);
    expect(hit.voice).toBe(song.voices[hit.lane]);
    expect(hit.vol).toBe(INTRO_HIT_VOL[hit.lane]);
    expect(Number.isFinite(hit.note)).toBe(true);
  });

  it('is reproducible from the seed, and varies across seeds', () => {
    const lanes = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const s = generateSong({ style: 'funk', sliceCount: 3, seed });
      expect(pickIntroHit(s)).toEqual(pickIntroHit(s));
      lanes.add(pickIntroHit(s).lane);
    }
    expect(lanes.has('melody')).toBe(true);
    expect(lanes.has('bass')).toBe(true);
  });

  it('only picks the layer when the song has one', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = generateSong({ style: 'phonk', sliceCount: 3, seed });
      const noLayer = { ...s, voices: { ...s.voices, layer: 'none' } };
      expect(pickIntroHit(noLayer).lane).not.toBe('layer');
    }
  });

  it('falls back to the root notes when a lane is silent', () => {
    const silent = {
      ...song,
      voices: { ...song.voices, layer: 'choir' },
      lanes: { ...song.lanes, melody: [], bass: [], layer: [] },
    };
    for (let seed = 0; seed < 30; seed++) {
      const hit = pickIntroHit({ ...silent, seed });
      expect(hit.note).toBe(hit.lane === 'bass' ? BASS_ROOT_MIDI : MELODY_ROOT_MIDI);
    }
  });

  it('reads bass notes from their event objects', () => {
    const bassOnly = { ...song, lanes: { ...song.lanes, bass: [null, { note: 33 }] } };
    for (let seed = 0; seed < 30; seed++) {
      const hit = pickIntroHit({ ...bassOnly, seed });
      if (hit.lane === 'bass') expect(hit.note).toBe(33);
    }
  });
});

describe('creepSong', () => {
  it('drops the vocal chops and keeps everything else', () => {
    const creep = creepSong(song);
    expect(song.lanes.chop.some(Boolean)).toBe(true);
    expect(creep.lanes.chop.every((c) => c === null)).toBe(true);
    expect(creep.lanes.chop).toHaveLength(song.lanes.chop.length);
    expect(creep.lanes.kick).toBe(song.lanes.kick);
    expect(creep.voices).toBe(song.voices);
    expect(song.lanes.chop.some(Boolean)).toBe(true);
  });
});
