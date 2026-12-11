import { describe, it, expect } from 'vitest';
import {
  generateSong,
  generateBass,
  generateStabs,
  toggleDrumStep,
  STAB_RHYTHMS,
} from '../../src/core/pattern.js';
import {
  getStyle,
  STEPS_PER_BAR,
  MELODY_ROOT_MIDI,
  BASS_ROOT_MIDI,
} from '../../src/core/styles.js';
import { DORIAN, scaleDegree } from '../../src/core/music.js';
import { createRng } from '../../src/core/random.js';
import { encodeBeatCode, decodeBeatCode, settingsForCode } from '../../src/core/beatcode.js';
import { getSkin } from '../../src/core/skins.js';

const house = getStyle('house');
const song = generateSong({ style: 'house', sliceCount: 4, seed: 0xbeef });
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

describe('House style', () => {
  it('is a Dorian genre at 120-126 BPM with a clap and the letter H', () => {
    expect(house.label).toBe('House');
    expect(house.codeLetter).toBe('H');
    expect(house.scale).toBe(DORIAN);
    expect(house.clapSnare).toBe(true);
    expect(song.clapSnare).toBe(true);
    for (let seed = 0; seed < 40; seed++) {
      const { bpm } = generateSong({ style: 'house', sliceCount: 0, seed });
      expect(bpm).toBeGreaterThanOrEqual(120);
      expect(bpm).toBeLessThanOrEqual(126);
    }
  });

  it('keeps the kick four on the floor, the clap on 2 and 4', () => {
    for (const bar of FULL_BARS) {
      expect(hitsInBar(song.lanes.kick, bar)).toEqual([0, 4, 8, 12]);
      expect(hitsInBar(song.lanes.snare, bar)).toEqual([4, 12]);
    }
  });

  it('puts the hats and the bass on the offbeats, between the kicks', () => {
    for (const bar of FULL_BARS) {
      const hats = hitsInBar(song.lanes.hat, bar);
      expect(hats).toEqual(expect.arrayContaining([2, 6, 10, 14]));
      expect(hitsInBar(song.lanes.bass, bar)).toEqual([2, 6, 10, 14]);
    }
  });

  it('bounces the bass from the root up an octave on the second and fourth offbeat', () => {
    const progression = [0, 3, 5, 4];
    const kick = Array.from({ length: 4 * STEPS_PER_BAR }, (_, i) => (i % 4 === 0 ? 1 : 0));
    const bass = generateBass(house, kick, createRng(1), progression);
    for (let bar = 0; bar < 4; bar++) {
      const root = BASS_ROOT_MIDI + scaleDegree(DORIAN, progression[bar]);
      const at = (s) => bass[bar * STEPS_PER_BAR + s].note;
      expect(at(2)).toBe(root);
      expect(at(6)).toBe(root + 12);
      expect(at(10)).toBe(root);
      expect(at(14)).toBe(root + 12);
    }
  });

  it('leaves the bass alone when a kick is toggled (its rhythm is its own)', () => {
    const toggled = toggleDrumStep(song, 'kick', 2);
    expect(toggled.lanes.kick[2]).toBeTruthy();
    expect(toggled.lanes.bass).toEqual(song.lanes.bass);
    // Other genres still put a bass note under a new kick.
    const phonk = generateSong({ style: 'phonk', sliceCount: 0, seed: 3 });
    const step = phonk.lanes.kick.findIndex((v, i) => !v && i % 2 === 1);
    expect(toggleDrumStep(phonk, 'kick', step).lanes.bass[step]).not.toBeNull();
  });

  it('plays piano chord stabs in one rhythm through the loop', () => {
    expect(song.melodyPattern).toBe('stab');
    const rhythms = FULL_BARS.map((bar) => hitsInBar(song.lanes.melody, bar));
    expect(STAB_RHYTHMS.map((r) => [...r])).toContainEqual(rhythms[0]);
    expect(rhythms[1]).toEqual(rhythms[0]);
  });

  it('builds each stab on the bar chord, sharing the progression with the bass', () => {
    const progression = [0, 5, 3, 4];
    const stabs = generateStabs(house, progression, createRng(9));
    for (let bar = 0; bar < 4; bar++) {
      const notes = new Set(
        stabs.slice(bar * STEPS_PER_BAR, (bar + 1) * STEPS_PER_BAR).filter((n) => n != null),
      );
      expect(notes.size).toBe(1);
      const top = [...notes][0];
      const chordTones = [2, 4, 7].map(
        (v) => MELODY_ROOT_MIDI + scaleDegree(DORIAN, progression[bar] + v),
      );
      expect(chordTones).toContain(top);
    }
  });

  it('draws the recorded piano or FM keys for most seeds', () => {
    let recorded = 0;
    for (let seed = 0; seed < 200; seed++) {
      const { voices } = generateSong({ style: 'house', sliceCount: 0, seed });
      if (voices.melody === 'piano' || voices.melody === 'fmkeys') recorded++;
    }
    expect(recorded).toBeGreaterThan(80);
  });

  it('shares beat codes with the letter H', () => {
    const code = encodeBeatCode(song);
    expect(code).toMatch(/^H1-/);
    const decoded = decodeBeatCode(code);
    expect(decoded.style).toBe('house');
    const again = generateSong({ ...settingsForCode(decoded, 4), sliceCount: 4 });
    expect(again.lanes).toEqual(song.lanes);
    expect(again.voices).toEqual(song.voices);
  });

  it('is offered by Musinity, not by the Phonkify skin', () => {
    expect(getSkin('musinity').styles).toContain('house');
    expect(getSkin('phonkify').styles).not.toContain('house');
  });
});
