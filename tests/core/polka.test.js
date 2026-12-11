import { describe, it, expect } from 'vitest';
import {
  generateSong,
  generateBass,
  generateOompah,
  pickMelodyPattern,
  OOMPAH_STEPS,
} from '../../src/core/pattern.js';
import {
  getStyle,
  STEPS_PER_BAR,
  BASS_ROOT_MIDI,
  MELODY_ROOT_MIDI,
  STYLE_IDS,
} from '../../src/core/styles.js';
import { HARMONIC_MINOR, scaleDegree } from '../../src/core/music.js';
import { VOICES, VOICE_LANES, pickVoice } from '../../src/core/voices.js';
import { createRng } from '../../src/core/random.js';
import { encodeBeatCode, decodeBeatCode, settingsForCode } from '../../src/core/beatcode.js';
import { rowLabel, GRID_ROWS } from '../../src/ui/grid.js';

/** Every genre with a beat (all but Original). */
const BEAT_STYLES = STYLE_IDS.filter((s) => s !== 'original');

const polka = getStyle('polka');
const song = generateSong({ style: 'polka', sliceCount: 4, seed: 0x1234 });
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

describe('Polka style', () => {
  it('is a straight, harmonic-minor style with an 808 boom on the one', () => {
    expect(polka.label).toBe('Polka');
    expect(polka.swing).toBe(0);
    expect(polka.scale).toBe(HARMONIC_MINOR);
    expect(polka.boomOnOne).toBe(true);
    expect(song.boomOnOne).toBe(true);
    expect(generateSong({ style: 'phonk', sliceCount: 4, seed: 1 }).boomOnOne).toBe(false);
  });

  it('puts the oom (kick + tuba) on beats 1 and 3', () => {
    for (const bar of FULL_BARS) {
      expect(hitsInBar(song.lanes.kick, bar)).toEqual([0, 8]);
      expect(hitsInBar(song.lanes.bass, bar)).toEqual([0, 8]);
    }
  });

  it('puts the pah (accordion) on beats 2 and 4, and the pickup on the and of 4', () => {
    expect(song.melodyPattern).toBe('oompah');
    for (const bar of FULL_BARS) expect(hitsInBar(song.lanes.melody, bar)).toEqual([4, 12, 14]);
  });

  it('plays the tuba root on 1 and the fifth on 3, without slides', () => {
    const progression = [0, 3, 4, 0];
    // Four full bars of the Polka kick (no vocal break).
    const kick = Array.from({ length: 4 }, () => polka.kickPatterns[0]).flat();
    const bass = generateBass(polka, kick, createRng(1), progression);
    progression.forEach((degree, bar) => {
      const one = bass[bar * STEPS_PER_BAR];
      const three = bass[bar * STEPS_PER_BAR + 8];
      expect(one.note).toBe(BASS_ROOT_MIDI + scaleDegree(HARMONIC_MINOR, degree));
      expect(three.note).toBe(BASS_ROOT_MIDI + scaleDegree(HARMONIC_MINOR, degree + 4));
      expect(one.glide || three.glide).toBe(false);
    });
  });

  it('plays accordion chord tones, then a pickup near the next chord', () => {
    const progression = [0, 3, 4, 0];
    const melody = generateOompah(polka, progression, createRng(9));
    const note = (d) => MELODY_ROOT_MIDI + scaleDegree(HARMONIC_MINOR, d);
    progression.forEach((chord, bar) => {
      const at = (s) => melody[bar * STEPS_PER_BAR + s];
      const tones = [0, 2, 4].map((d) => note(chord + d));
      expect(tones).toContain(at(OOMPAH_STEPS[0]));
      expect(tones).toContain(at(OOMPAH_STEPS[1]));
      const next = progression[(bar + 1) % progression.length];
      expect([-1, 1, 2, 0].map((d) => note(next + d))).toContain(at(OOMPAH_STEPS[2]));
    });
    expect(melody.filter((n) => n != null)).toHaveLength(12);
  });

  it('shares its chords between the tuba and the accordion', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = generateSong({ style: 'polka', sliceCount: 0, seed });
      for (let bar = 0; bar < 4; bar++) {
        const root = s.lanes.bass[bar * STEPS_PER_BAR].note - BASS_ROOT_MIDI;
        const pah = s.lanes.melody[bar * STEPS_PER_BAR + 4] - MELODY_ROOT_MIDI;
        // The pah is a chord tone above the tuba's root: a unison, third or fifth (mod octave).
        const interval = (((pah - root) % 12) + 12) % 12;
        expect([0, 3, 4, 7]).toContain(interval);
      }
    }
  });

  it('draws accordion and tuba most of the time, but any voice can appear', () => {
    const rng = createRng(5);
    let accordion = 0;
    let tuba = 0;
    const n = 2000;
    for (let i = 0; i < n; i++) {
      if (pickVoice('melody', 'polka', rng) === 'accordion') accordion++;
      if (pickVoice('bass', 'polka', rng) === 'tuba') tuba++;
    }
    expect(accordion / n).toBeGreaterThan(0.65);
    expect(tuba / n).toBeGreaterThan(0.75);
    expect(accordion).toBeLessThan(n);
  });

  it('gives every voice a weight for every beat style', () => {
    for (const lane of VOICE_LANES) {
      for (const voice of VOICES[lane]) {
        for (const style of BEAT_STYLES) {
          // 0 is allowed: the voice is never drawn there, but can be picked by hand.
          expect(voice.weights[style], `${lane}/${voice.id}/${style}`).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('shares beat codes with the letter K', () => {
    const code = encodeBeatCode(song);
    expect(code).toMatch(/^K1-00001234-\d{3}-[0-9a-z]{5}$/);
    const decoded = decodeBeatCode(code.toLowerCase());
    expect(decoded.style).toBe('polka');
    const settings = settingsForCode(decoded, 4);
    const again = generateSong({
      style: settings.style,
      sliceCount: 4,
      seed: settings.seed,
      bpm: settings.bpmOverride ?? undefined,
      lockedVoices: settings.lockedVoices,
      layerInterval: settings.layerInterval,
    });
    expect(again.lanes).toEqual(song.lanes);
    expect(encodeBeatCode(again)).toBe(code);
  });

  it('names the 808 boom in the kick row', () => {
    const kick = GRID_ROWS.find((r) => r.id === 'kick');
    const label = rowLabel(song, kick);
    expect(label).toMatch(/^Kick \+ .+ \+ 808 boom$/);
    const phonk = generateSong({ style: 'phonk', sliceCount: 4, seed: 1 });
    expect(rowLabel(phonk, kick)).not.toMatch(/808 boom/);
  });
});

describe('pickMelodyPattern', () => {
  const fixed = (value) => () => value;

  it('keeps the old two-way split for Phonk and Funk', () => {
    const phonk = getStyle('phonk');
    expect(pickMelodyPattern(phonk, fixed(0.74))).toBe('motif');
    expect(pickMelodyPattern(phonk, fixed(0.75))).toBe('offbeat');
    expect(pickMelodyPattern(getStyle('funk'), fixed(0.24))).toBe('motif');
    expect(pickMelodyPattern(getStyle('funk'), fixed(0.26))).toBe('offbeat');
  });

  it('handles any weights, falling back to the last pattern', () => {
    expect(pickMelodyPattern(polka, fixed(0.99))).toBe('oompah');
    const style = { melodyPatterns: { a: 1, b: 3 } };
    expect(pickMelodyPattern(style, fixed(0.2))).toBe('a');
    expect(pickMelodyPattern(style, fixed(0.5))).toBe('b');
    expect(pickMelodyPattern(style, fixed(1))).toBe('b');
  });
});
