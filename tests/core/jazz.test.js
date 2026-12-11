import { describe, it, expect } from 'vitest';
import {
  generateSong,
  generateComp,
  generateLine,
  generateWalkingBass,
  toggleDrumStep,
  COMP_RHYTHMS,
} from '../../src/core/pattern.js';
import {
  getStyle,
  STEPS_PER_BAR,
  BASS_ROOT_MIDI,
  MELODY_ROOT_MIDI,
} from '../../src/core/styles.js';
import { MAJOR_SCALE, scaleDegree, swingOffset } from '../../src/core/music.js';
import { createRng } from '../../src/core/random.js';
import { encodeBeatCode, decodeBeatCode, settingsForCode } from '../../src/core/beatcode.js';
import { getSkin, styleForKey, styleKeysHtml } from '../../src/core/skins.js';
import { getVoice, pickVoice } from '../../src/core/voices.js';
import { getSampledInstrument } from '../../src/core/sampled.js';
import { DRUM_KITS } from '../../src/core/drumkits.js';
import { presetForBpm, presetsForStyle } from '../../src/core/tempo.js';
import { voicedNotes } from '../../src/audio/scheduler.js';

const jazz = getStyle('jazz');
const PROGRESSION = [1, 4, 0, 0];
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

/** MIDI note of a scale degree from a root. */
const note = (root, degree) => root + scaleDegree(MAJOR_SCALE, degree);

describe('Jazz style', () => {
  it('swings eighths in a major key at 112-168 BPM, with the letter J', () => {
    expect(jazz.label).toBe('Jazz');
    expect(jazz.codeLetter).toBe('J');
    expect(jazz.scale).toBe(MAJOR_SCALE);
    expect(jazz.swingEighths).toBe(true);
    expect(jazz.swing).toBeGreaterThan(0.5);
    for (let seed = 0; seed < 40; seed++) {
      const song = generateSong({ style: 'jazz', sliceCount: 0, seed });
      expect(song.bpm).toBeGreaterThanOrEqual(112);
      expect(song.bpm).toBeLessThanOrEqual(168);
    }
  });

  it('plays the ride on the hat lane without rolls, brushes on 2 and 4, kick on every beat', () => {
    for (let seed = 0; seed < 40; seed++) {
      const song = generateSong({ style: 'jazz', sliceCount: 4, seed });
      for (const bar of [0, 1, 2, 3]) {
        if (bar === 2) continue;
        expect(hitsInBar(song.lanes.hat, bar)).toEqual([0, 4, 6, 8, 12, 14]);
        expect(hitsInBar(song.lanes.kick, bar)).toEqual([0, 4, 8, 12]);
        expect(hitsInBar(song.lanes.snare, bar).slice(0, 2)).toEqual([4, 12]);
      }
    }
  });

  it('walks the bass in quarter notes from each chord root', () => {
    for (let seed = 0; seed < 40; seed++) {
      const song = generateSong({ style: 'jazz', sliceCount: 4, seed });
      for (const bar of FULL_BARS) {
        expect(hitsInBar(song.lanes.bass, bar)).toEqual([0, 4, 8, 12]);
      }
      expect(song.lanes.bass.filter(Boolean).every((b) => !b.glide)).toBe(true);
    }
  });

  it('keeps time on a recorded ride, with brushes and a feathered kick', () => {
    expect(jazz.drumKit).toBe('jazz');
    const kit = DRUM_KITS.jazz.pieces;
    expect(kit.hat.hard).toMatch(/ride/);
    expect(kit.snare.hard).toMatch(/brush/);
    expect(kit.kick.gain).toBeLessThan(DRUM_KITS.country.pieces.kick.gain);
    // A sidechain pump would be wrong under a jazz kick.
    expect(jazz.duck).toBe(false);
  });

  it('comps and plays lines about equally', () => {
    const counts = { comp: 0, line: 0 };
    for (let seed = 0; seed < 300; seed++) {
      counts[generateSong({ style: 'jazz', sliceCount: 0, seed }).melodyPattern]++;
    }
    expect(counts.comp + counts.line).toBe(300);
    expect(counts.comp).toBeGreaterThan(100);
    expect(counts.line).toBeGreaterThan(100);
  });

  it('draws the sax, piano, vibes and upright bass', () => {
    const rng = createRng(2);
    const melody = {};
    const bass = {};
    for (let i = 0; i < 600; i++) {
      const m = pickVoice('melody', 'jazz', rng);
      const b = pickVoice('bass', 'jazz', rng);
      melody[m] = (melody[m] ?? 0) + 1;
      bass[b] = (bass[b] ?? 0) + 1;
    }
    for (const id of ['sax', 'piano', 'vibes']) expect(melody[id], id).toBeGreaterThan(60);
    expect(bass.upright).toBeGreaterThan(400);
    for (const id of ['supersaw', 'metalguitar', 'banjo', 'siren']) {
      expect(melody[id], id).toBeUndefined();
    }
  });

  it('records the sax and vibes at their measured pitch and folds into their range', () => {
    expect(getVoice('melody', 'sax').sampled).toBe('tenor-sax');
    expect(getVoice('melody', 'vibes').chordSteps).toEqual([0, -2, -4]);
    expect(getSampledInstrument('tenor-sax').zones.map((z) => z.midi)).toEqual([
      60, 66, 72, 78, 84,
    ]);
    expect(getSampledInstrument('vibraphone').range).toEqual([53, 89]);
  });

  it('has its own tempo preset and lists none of the other genres', () => {
    expect(presetForBpm(132, 'jazz')?.label).toBe('Medium swing');
    expect(presetsForStyle('jazz').map((p) => p.label)).toEqual([
      'Slowed',
      'Medium swing',
      'Sped up',
      'Nightcore',
    ]);
  });

  it('is the tenth Musinity genre, on key 0', () => {
    const musinity = getSkin('musinity');
    expect(musinity.styles.indexOf('jazz')).toBe(9);
    expect(styleForKey(musinity, '0')).toBe('jazz');
    expect(getSkin('phonkify').styles).not.toContain('jazz');
  });

  it('round-trips its beat codes', () => {
    const song = generateSong({ style: 'jazz', sliceCount: 0, seed: 777 });
    const code = encodeBeatCode(song);
    expect(code.startsWith('J1-')).toBe(true);
    const again = generateSong({ ...settingsForCode(decodeBeatCode(code), 0), sliceCount: 0 });
    expect(again.lanes).toEqual(song.lanes);
    expect(again.voices).toEqual(song.voices);
  });

  it('leaves the walking bass alone when a kick is toggled', () => {
    const song = generateSong({ style: 'jazz', sliceCount: 0, seed: 7 });
    const toggled = toggleDrumStep(song, 'kick', 2);
    expect(toggled.lanes.kick[2]).toBe(1);
    expect(toggled.lanes.bass).toEqual(song.lanes.bass);
  });
});

describe('swung eighths', () => {
  it('delays only the and of each beat, towards the last triplet', () => {
    const d = 0.1;
    expect(swingOffset(2, d, 1, true)).toBeCloseTo((2 / 3) * d, 12);
    expect(swingOffset(6, d, 0.5, true)).toBeCloseTo((1 / 3) * d, 12);
    for (const step of [0, 1, 3, 4, 5, 7]) expect(swingOffset(step, d, 1, true)).toBe(0);
  });

  it('leaves sixteenth swing as it was', () => {
    expect(swingOffset(1, 0.1, 1)).toBeCloseTo(0.05, 12);
    expect(swingOffset(2, 0.1, 1)).toBe(0);
  });
});

describe('generateWalkingBass', () => {
  it('starts each bar on its root and steps into the next one', () => {
    for (let seed = 0; seed < 50; seed++) {
      const bass = generateWalkingBass(jazz, PROGRESSION, createRng(seed));
      for (let bar = 0; bar < 4; bar++) {
        const beats = [0, 4, 8, 12].map((s) => bass[bar * 16 + s].note);
        expect(beats[0]).toBe(note(BASS_ROOT_MIDI, PROGRESSION[bar]));
        const next = note(BASS_ROOT_MIDI, PROGRESSION[(bar + 1) % 4]);
        const approach = [-1, 1].map((d) => note(BASS_ROOT_MIDI, PROGRESSION[(bar + 1) % 4] + d));
        expect(approach, `${seed}/${bar}`).toContain(beats[3]);
        // A scale step: at most a whole tone from the next root.
        expect(Math.abs(beats[3] - next)).toBeLessThanOrEqual(2);
      }
      expect(bass.filter(Boolean)).toHaveLength(16);
    }
  });

  it('stays in the upright bass range', () => {
    const [low, high] = getSampledInstrument('double-bass').range;
    for (let seed = 0; seed < 50; seed++) {
      for (const b of generateWalkingBass(jazz, [6, 5, 4, 2], createRng(seed)).filter(Boolean)) {
        expect(b.note).toBeGreaterThanOrEqual(low);
        expect(b.note).toBeLessThanOrEqual(high);
      }
    }
  });
});

describe('generateComp', () => {
  it('plays each bar seventh in one comping rhythm', () => {
    const seen = new Set();
    for (let seed = 0; seed < 60; seed++) {
      const comp = generateComp(jazz, PROGRESSION, createRng(seed));
      const rhythm = hitsInBar(comp, 0);
      expect(COMP_RHYTHMS.map((r) => r.join())).toContain(rhythm.join());
      seen.add(rhythm.join());
      for (let bar = 0; bar < 4; bar++) {
        expect(hitsInBar(comp, bar)).toEqual(rhythm);
        for (const s of rhythm) {
          expect(comp[bar * 16 + s]).toBe(note(MELODY_ROOT_MIDI, PROGRESSION[bar] + 6));
        }
      }
    }
    expect(seen.size).toBe(COMP_RHYTHMS.length);
  });

  it('voices a ii chord on the piano as a rootless minor seventh', () => {
    // The ii chord's seventh on top, then its fifth and minor third: the root
    // is left to the bass.
    const root = note(MELODY_ROOT_MIDI, 1);
    const chord = voicedNotes('piano', note(MELODY_ROOT_MIDI, 1 + 6), 'jazz');
    const intervals = chord.map((n) => (((n - root) % 12) + 12) % 12).sort((x, y) => x - y);
    expect(intervals).toEqual([3, 7, 10]);
  });
});

describe('generateLine', () => {
  it('plays eighth notes only, and rests at the end of every phrase', () => {
    for (let seed = 0; seed < 50; seed++) {
      const line = generateLine(jazz, createRng(seed));
      line.forEach((n, step) => {
        if (n == null) return;
        expect(step % 2, `${seed}/${step}`).toBe(0);
        expect(step % 32).toBeLessThan(28);
      });
      expect(line.filter((n) => n != null).length).toBeGreaterThan(12);
    }
  });

  it('moves mostly by step through the scale', () => {
    let steps = 0;
    let leaps = 0;
    for (let seed = 0; seed < 50; seed++) {
      const notes = generateLine(jazz, createRng(seed)).filter((n) => n != null);
      for (let i = 1; i < notes.length; i++) {
        if (Math.abs(notes[i] - notes[i - 1]) <= 2) steps++;
        else leaps++;
      }
    }
    expect(steps).toBeGreaterThan(leaps);
  });
});

describe('genre keys', () => {
  const skin = { styles: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] };

  it('map 1-9 to the first nine genres and 0 to the tenth', () => {
    expect(styleForKey(skin, '1')).toBe('a');
    expect(styleForKey(skin, '9')).toBe('i');
    expect(styleForKey(skin, '0')).toBe('j');
  });

  it('pick nothing for other keys or genres the skin lacks', () => {
    expect(styleForKey(skin, 'x')).toBeNull();
    expect(styleForKey(skin, '10')).toBeNull();
    expect(styleForKey({ styles: ['a', 'b'] }, '3')).toBeNull();
    expect(styleForKey({ styles: ['a', 'b'] }, '0')).toBeNull();
  });

  it('are shown as a range, with 0 added for a tenth genre', () => {
    expect(styleKeysHtml(1)).toBe('<kbd>1</kbd>');
    expect(styleKeysHtml(4)).toBe('<kbd>1</kbd>–<kbd>4</kbd>');
    expect(styleKeysHtml(10)).toBe('<kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd>');
  });
});
