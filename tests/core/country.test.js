import { describe, it, expect } from 'vitest';
import {
  generateSong,
  generateBass,
  generateRolls,
  pickMelodyPattern,
  ROLL_ORDERS,
} from '../../src/core/pattern.js';
import {
  getStyle,
  STEPS_PER_BAR,
  MELODY_ROOT_MIDI,
  BASS_ROOT_MIDI,
} from '../../src/core/styles.js';
import { MAJOR_SCALE, scaleDegree } from '../../src/core/music.js';
import { createRng } from '../../src/core/random.js';
import { encodeBeatCode, decodeBeatCode, settingsForCode } from '../../src/core/beatcode.js';
import { getSkin } from '../../src/core/skins.js';
import { presetForBpm, presetsForStyle } from '../../src/core/tempo.js';

const country = getStyle('country');
/** Bars outside the vocal break (bar 3), where the beat plays in full. */
const FULL_BARS = [0, 1, 3];

/** Steps of a lane with a value, within one bar. */
function hitsInBar(lane, bar) {
  const out = [];
  for (let i = 0; i < STEPS_PER_BAR; i++) {
    const v = lane[bar * STEPS_PER_BAR + i];
    if (v != null && v !== 0) out.push(i);
  }
  return out;
}

/** The first seed whose song uses the given melody pattern. */
function songWith(pattern) {
  for (let seed = 1; seed < 500; seed++) {
    const song = generateSong({ style: 'country', sliceCount: 4, seed });
    if (song.melodyPattern === pattern) return song;
  }
  throw new Error(`no ${pattern} song`);
}

describe('Country style', () => {
  it('is a major-key genre at 100-118 BPM with a brush snare and the letter C', () => {
    expect(country.label).toBe('Country');
    expect(country.codeLetter).toBe('C');
    expect(country.scale).toBe(MAJOR_SCALE);
    expect(country.clapSnare).toBeFalsy();
    for (let seed = 0; seed < 40; seed++) {
      const song = generateSong({ style: 'country', sliceCount: 0, seed });
      expect(song.bpm).toBeGreaterThanOrEqual(100);
      expect(song.bpm).toBeLessThanOrEqual(118);
      expect(song.clapSnare).toBe(false);
      expect(song.boomOnOne).toBe(false);
    }
  });

  it('plays boom-chick: kick and bass on 1 and 3, snare on 2 and 4', () => {
    for (let seed = 0; seed < 30; seed++) {
      const song = generateSong({ style: 'country', sliceCount: 4, seed });
      for (const bar of FULL_BARS) {
        const kick = hitsInBar(song.lanes.kick, bar);
        expect([
          [0, 8],
          [0, 8, 14],
        ]).toContainEqual(kick);
        expect(hitsInBar(song.lanes.bass, bar)).toEqual(kick);
        expect(hitsInBar(song.lanes.snare, bar).slice(0, 2)).toEqual([4, 12]);
      }
    }
  });

  it('alternates the bass root and fifth, walking up through the third', () => {
    const progression = [0, 3, 4, 0];
    const kick = Array.from({ length: 4 * STEPS_PER_BAR }, (_, i) =>
      [0, 8, 14].includes(i % STEPS_PER_BAR) ? 1 : 0,
    );
    const bass = generateBass(country, kick, createRng(2), progression);
    for (let bar = 0; bar < 4; bar++) {
      const at = (s) => bass[bar * STEPS_PER_BAR + s];
      const note = (steps) => BASS_ROOT_MIDI + scaleDegree(MAJOR_SCALE, progression[bar] + steps);
      expect(at(0).note).toBe(note(0));
      expect(at(8).note).toBe(note(4));
      expect(at(14).note).toBe(note(2));
      expect([at(0).glide, at(8).glide, at(14).glide]).toEqual([false, false, false]);
    }
  });

  it('mostly picks rolls, sometimes a motif', () => {
    const counts = { roll: 0, motif: 0 };
    const rng = createRng(4);
    for (let i = 0; i < 400; i++) counts[pickMelodyPattern(country, rng)]++;
    expect(counts.roll + counts.motif).toBe(400);
    expect(counts.roll).toBeGreaterThan(counts.motif * 2);
  });

  it('rolls eighth notes through each bar chord in one order', () => {
    const progression = [0, 3, 4, 0];
    const rolls = generateRolls(country, progression, createRng(7));
    const orders = ROLL_ORDERS.map((o) => [...o]);
    let used = null;
    for (let bar = 0; bar < 4; bar++) {
      const notes = [];
      for (let s = 0; s < STEPS_PER_BAR; s++) {
        const n = rolls[bar * STEPS_PER_BAR + s];
        if (s % 2) expect(n).toBeNull();
        else notes.push(n);
      }
      const tones = [0, 2, 4, 7].map(
        (v) => MELODY_ROOT_MIDI + scaleDegree(MAJOR_SCALE, progression[bar] + v),
      );
      const order = notes.map((n) => tones.indexOf(n));
      expect(orders).toContainEqual(order);
      used ??= order;
      expect(order).toEqual(used);
    }
  });

  it('builds roll songs from the same chords as the bass', () => {
    const song = songWith('roll');
    for (const bar of FULL_BARS) {
      const bassRoot = song.lanes.bass[bar * STEPS_PER_BAR].note;
      const first = song.lanes.melody.slice(bar * STEPS_PER_BAR, (bar + 1) * STEPS_PER_BAR);
      // Every roll note is the bass's chord root, third, fifth or octave (mod 12).
      const pcs = new Set(
        [0, 2, 4].map((v) => {
          const deg = MAJOR_SCALE.indexOf((bassRoot - BASS_ROOT_MIDI + 120) % 12);
          return (scaleDegree(MAJOR_SCALE, deg + v) + 1200) % 12;
        }),
      );
      for (const n of first.filter((x) => x != null)) {
        expect(pcs.has((n - MELODY_ROOT_MIDI + 1200) % 12)).toBe(true);
      }
    }
  });

  it('draws the recorded guitar, banjo, harmonica and upright bass for most seeds', () => {
    let melody = 0;
    let bass = 0;
    for (let seed = 0; seed < 200; seed++) {
      const { voices } = generateSong({ style: 'country', sliceCount: 0, seed });
      if (['twang', 'banjo', 'harmonica'].includes(voices.melody)) melody++;
      if (voices.bass === 'upright') bass++;
    }
    expect(melody).toBeGreaterThan(100);
    expect(bass).toBeGreaterThan(100);
  });

  it('shares beat codes with the letter C', () => {
    const song = generateSong({ style: 'country', sliceCount: 4, seed: 0xc0de });
    const code = encodeBeatCode(song);
    expect(code).toMatch(/^C1-/);
    const decoded = decodeBeatCode(code);
    expect(decoded.style).toBe('country');
    const again = generateSong({ ...settingsForCode(decoded, 4), sliceCount: 4 });
    expect(again.lanes).toEqual(song.lanes);
    expect(again.voices).toEqual(song.voices);
  });

  it('is offered by Musinity as genre 6, not by the Phonkify skin', () => {
    expect(getSkin('musinity').styles.indexOf('country')).toBe(5);
    expect(getSkin('phonkify').styles).not.toContain('country');
  });

  it('has its own tempo preset, and no other genre preset, inside its range', () => {
    expect(presetForBpm(112, 'country').label).toBe('Country');
    const [lo, hi] = country.bpmRange;
    const inRange = presetsForStyle('country').filter((p) => p.bpm >= lo && p.bpm <= hi);
    expect(inRange.map((p) => p.label)).toEqual(['Country']);
  });
});
