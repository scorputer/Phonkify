import { describe, it, expect } from 'vitest';
import {
  generateSong,
  generateRiff,
  toggleDrumStep,
  RIFF_CELLS,
  RIFF_ROOT_MIDI,
} from '../../src/core/pattern.js';
import { getStyle, STEPS_PER_BAR, BASS_ROOT_MIDI } from '../../src/core/styles.js';
import { PHRYGIAN, scaleDegree } from '../../src/core/music.js';
import { createRng } from '../../src/core/random.js';
import { encodeBeatCode, decodeBeatCode, settingsForCode } from '../../src/core/beatcode.js';
import { getSkin } from '../../src/core/skins.js';
import { foldChordIntoRange } from '../../src/core/sampled.js';
import { presetForBpm, presetsForStyle } from '../../src/core/tempo.js';

const metal = getStyle('deathmetal');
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

describe('Death metal style', () => {
  it('is a Phrygian genre at 140-180 BPM with a click kick and the letter D', () => {
    expect(metal.label).toBe('Death metal');
    expect(metal.codeLetter).toBe('D');
    expect(metal.scale).toBe(PHRYGIAN);
    expect(metal.swing).toBe(0);
    for (let seed = 0; seed < 40; seed++) {
      const song = generateSong({ style: 'deathmetal', sliceCount: 0, seed });
      expect(song.bpm).toBeGreaterThanOrEqual(140);
      expect(song.bpm).toBeLessThanOrEqual(180);
      expect(song.clickKick).toBe(true);
    }
    expect(generateSong({ style: 'phonk', sliceCount: 0, seed: 1 }).clickKick).toBe(false);
  });

  it('plays double kick, gallops or blast eighths, and eighth-note bass', () => {
    const kicks = new Set();
    for (let seed = 0; seed < 60; seed++) {
      const song = generateSong({ style: 'deathmetal', sliceCount: 4, seed });
      for (const bar of FULL_BARS) {
        kicks.add(hitsInBar(song.lanes.kick, bar).join(','));
        expect(hitsInBar(song.lanes.bass, bar)).toEqual([0, 2, 4, 6, 8, 10, 12, 14]);
      }
    }
    expect([...kicks].sort()).toEqual(
      metal.kickPatterns.map((p) => hitsInBar(p, 0).join(',')).sort(),
    );
  });

  it('keeps the bass on the bar root, an octave under the riff', () => {
    const song = generateSong({ style: 'deathmetal', sliceCount: 0, seed: 21 });
    for (let bar = 0; bar < 4; bar++) {
      const notes = new Set(
        song.lanes.bass
          .slice(bar * STEPS_PER_BAR, (bar + 1) * STEPS_PER_BAR)
          .filter(Boolean)
          .map((b) => b.note),
      );
      expect(notes.size).toBe(1);
      const [note] = notes;
      expect(PHRYGIAN).toContain((note - BASS_ROOT_MIDI + 120) % 12);
    }
  });

  it('leaves the bass alone when a kick is toggled', () => {
    const song = generateSong({ style: 'deathmetal', sliceCount: 0, seed: 3 });
    const step = song.lanes.kick.findIndex((v) => !v);
    const toggled = toggleDrumStep(song, 'kick', step >= 0 ? step : 1);
    expect(toggled.lanes.bass).toEqual(song.lanes.bass);
  });

  it('riffs low on the guitar, one cell on each bar root', () => {
    const progression = [0, 1, 0, 5];
    const riff = generateRiff(metal, progression, createRng(5));
    const cells = RIFF_CELLS.map((c) => [...c]);
    let used = null;
    for (let bar = 0; bar < 4; bar++) {
      const root = RIFF_ROOT_MIDI + scaleDegree(PHRYGIAN, progression[bar]);
      const steps = riff.slice(bar * STEPS_PER_BAR, (bar + 1) * STEPS_PER_BAR).map((n) => {
        if (n == null) return null;
        // In the key (Phrygian on the riff root), measured from the bar's chord.
        return PHRYGIAN.includes((n - RIFF_ROOT_MIDI + 120) % 12) ? n - root : 'x';
      });
      expect(steps).not.toContain('x');
      // The chug (root) is the most common note.
      const chugs = steps.filter((s) => s === 0).length;
      expect(chugs).toBeGreaterThanOrEqual(steps.filter((s) => s != null && s !== 0).length);
      const shape = steps.map((s) => (s == null ? null : s === 0 ? 0 : 1));
      used ??= shape;
      expect(shape).toEqual(used);
    }
    expect(
      cells.some((c) => c.map((s) => (s == null ? null : s === 0 ? 0 : 1)).join() === used.join()),
    ).toBe(true);
    expect(Math.min(...riff.filter((n) => n != null))).toBeGreaterThanOrEqual(RIFF_ROOT_MIDI);
    expect(RIFF_ROOT_MIDI).toBe(41);
  });

  it('draws the recorded metal guitar and bass for most seeds, and rarely a layer', () => {
    let guitar = 0;
    let bass = 0;
    let layers = 0;
    for (let seed = 0; seed < 300; seed++) {
      const { voices } = generateSong({ style: 'deathmetal', sliceCount: 0, seed });
      if (voices.melody === 'metalguitar') guitar++;
      if (voices.bass === 'metalbass') bass++;
      if (voices.layer !== 'none') layers++;
    }
    expect(guitar).toBeGreaterThan(200);
    expect(bass).toBeGreaterThan(120);
    expect(layers).toBeLessThan(150);
  });

  it('shares beat codes with the letter D', () => {
    const song = generateSong({ style: 'deathmetal', sliceCount: 4, seed: 0xdead });
    const code = encodeBeatCode(song);
    expect(code).toMatch(/^D1-/);
    const decoded = decodeBeatCode(code);
    expect(decoded.style).toBe('deathmetal');
    const again = generateSong({ ...settingsForCode(decoded, 4), sliceCount: 4 });
    expect(again.lanes).toEqual(song.lanes);
    expect(again.voices).toEqual(song.voices);
  });

  it('is offered by Musinity as genre 7, not by the Phonkify skin', () => {
    expect(getSkin('musinity').styles.indexOf('deathmetal')).toBe(6);
    expect(getSkin('phonkify').styles).not.toContain('deathmetal');
  });

  it('lists its own preset and no phonk names', () => {
    const labels = presetsForStyle('deathmetal').map((p) => p.label);
    expect(labels).toContain('Death metal');
    expect(labels.some((l) => /phonk|drift|funk|house|country/i.test(l))).toBe(false);
    expect(presetForBpm(165, 'deathmetal').label).toBe('Death metal');
  });
});

describe('foldChordIntoRange', () => {
  it('keeps a chord that fits', () => {
    expect(foldChordIntoRange([45, 52], [40, 82])).toEqual([45, 52]);
  });

  it('moves a chord by whole octaves, as one', () => {
    expect(foldChordIntoRange([80, 87], [40, 82])).toEqual([68, 75]);
    expect(foldChordIntoRange([30, 37], [40, 82])).toEqual([42, 49]);
    expect(foldChordIntoRange([36, 33, 31], [53, 98])).toEqual([60, 57, 55]);
  });

  it('stays put rather than break a chord wider than the range', () => {
    expect(foldChordIntoRange([40, 60], [45, 50])).toEqual([40, 60]);
  });
});
