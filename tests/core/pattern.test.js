import { describe, it, expect } from 'vitest';
import {
  emptyLanes,
  repeatBar,
  hatRoll,
  generateDrums,
  generateBass,
  generateMotif,
  generateOffbeat,
  pickMelodyPattern,
  generatePerc,
  generateLayer,
  generateChops,
  generateSong,
  toggleDrumStep,
  stepsUntilNextBass,
  DRUM_LANES,
} from '../../src/core/pattern.js';
import { createRng } from '../../src/core/random.js';
import {
  STYLES,
  SONG_STEPS,
  STEPS_PER_BAR,
  BASS_ROOT_MIDI,
  getStyle,
  STYLE_IDS,
  MELODY_ROOT_MIDI,
} from '../../src/core/styles.js';
import { VOICES, DEFAULT_VOICES } from '../../src/core/voices.js';

describe('styles', () => {
  it('exposes the genres, in button order', () => {
    expect(STYLE_IDS).toEqual([
      'original',
      'phonk',
      'funk',
      'polka',
      'house',
      'country',
      'deathmetal',
      'trance',
      'kpop',
      'jazz',
    ]);
  });

  it('has 16-step patterns everywhere', () => {
    for (const id of ['phonk', 'funk', 'polka']) {
      const s = STYLES[id];
      for (const p of [...s.kickPatterns, ...s.snarePatterns, ...s.hatPatterns]) {
        expect(p).toHaveLength(STEPS_PER_BAR);
      }
      expect(s.bpmRange[0]).toBeLessThanOrEqual(s.bpmRange[1]);
    }
  });

  it('getStyle throws on unknown ids', () => {
    expect(() => getStyle('polkadot')).toThrow(RangeError);
  });
});

describe('emptyLanes', () => {
  it('creates full-length empty lanes', () => {
    const l = emptyLanes();
    for (const lane of Object.values(l)) expect(lane).toHaveLength(SONG_STEPS);
    expect(l.kick.every((v) => v === 0)).toBe(true);
    expect(l.chop.every((v) => v === null)).toBe(true);
  });
});

describe('repeatBar / hatRoll', () => {
  it('repeats a bar four times', () => {
    const bar = Array.from({ length: 16 }, (_, i) => i);
    const out = repeatBar(bar);
    expect(out).toHaveLength(SONG_STEPS);
    expect(out.slice(48)).toEqual(bar);
  });

  it('uses the replacement for the last bar', () => {
    const out = repeatBar(new Array(16).fill(0), new Array(16).fill(1));
    expect(out.slice(0, 48).every((v) => v === 0)).toBe(true);
    expect(out.slice(48).every((v) => v === 1)).toBe(true);
  });

  it('hatRoll fills the second half only', () => {
    const out = hatRoll(new Array(16).fill(0));
    expect(out.slice(0, 8).every((v) => v === 0)).toBe(true);
    expect(out.slice(8).every((v) => v === 1)).toBe(true);
  });
});

describe('generateDrums', () => {
  it('uses the style patterns', () => {
    const style = getStyle('funk');
    const d = generateDrums(style, createRng(1));
    expect(style.kickPatterns).toContainEqual(d.kick.slice(0, 16));
    expect(d.snare).toHaveLength(SONG_STEPS);
  });
});

describe('generateBass', () => {
  it('places a note on every kick and nowhere else', () => {
    const style = getStyle('phonk');
    const kick = repeatBar(style.kickPatterns[0]);
    const bass = generateBass(style, kick, createRng(2));
    kick.forEach((k, i) => expect(Boolean(bass[i])).toBe(Boolean(k)));
    expect(bass[0].note).toBe(BASS_ROOT_MIDI);
  });
});

describe('generateMotif', () => {
  it('produces four bars with repeating motif as MIDI notes', () => {
    const c = generateMotif(getStyle('phonk'), createRng(3));
    expect(c).toHaveLength(SONG_STEPS);
    expect(c.slice(0, 16)).toEqual(c.slice(32, 48));
    const notes = c.filter((n) => n != null);
    expect(notes.length).toBeGreaterThan(0);
    for (const n of notes) {
      expect(n).toBeGreaterThanOrEqual(MELODY_ROOT_MIDI - 2);
      expect(n).toBeLessThanOrEqual(MELODY_ROOT_MIDI + 24);
    }
  });
});

describe('generateOffbeat', () => {
  it('only plays on off-beat eighths', () => {
    const s = generateOffbeat(getStyle('funk'), createRng(4));
    s.forEach((n, i) => {
      if (n != null) expect(i % 4).toBe(2);
    });
    expect(s.some((n) => n != null)).toBe(true);
  });
});

describe('pickMelodyPattern', () => {
  const count = (style) => {
    const rng = createRng(11);
    let motif = 0;
    for (let i = 0; i < 400; i++) if (pickMelodyPattern(getStyle(style), rng) === 'motif') motif++;
    return motif;
  };

  it('leans Phonk toward the motif and Funk toward off-beat stabs', () => {
    expect(count('phonk')).toBeGreaterThan(240);
    expect(count('funk')).toBeLessThan(160);
  });

  it('still allows the crossover rhythm in each style', () => {
    expect(count('phonk')).toBeLessThan(400);
    expect(count('funk')).toBeGreaterThan(0);
  });
});

describe('generateLayer', () => {
  const melody = [65, null, 68, null];
  const style = getStyle('phonk');

  it('shifts by semitones or scale steps, keeping rests', () => {
    expect(generateLayer(melody, style, 'unison')).toEqual(melody);
    expect(generateLayer(melody, style, 'octave')).toEqual([77, null, 80, null]);
    expect(generateLayer(melody, style, 'octdown')).toEqual([53, null, 56, null]);
    expect(generateLayer(melody, style, 'third')).toEqual([68, null, 72, null]);
    expect(generateLayer(melody, style, 'fifth')).toEqual([72, null, 75, null]);
  });

  it('rejects unknown intervals', () => {
    expect(() => generateLayer(melody, style, 'ninth')).toThrow(RangeError);
  });
});

describe('generatePerc', () => {
  it('repeats the voice pattern over four bars', () => {
    const out = generatePerc('openhat', createRng(1));
    expect(out).toHaveLength(SONG_STEPS);
    const bar = VOICES.perc.find((v) => v.id === 'openhat').pattern;
    for (let b = 0; b < 4; b++) expect(out.slice(b * 16, b * 16 + 16)).toEqual([...bar]);
  });

  it('only ever drops weak hits, never adds or changes them', () => {
    const { pattern } = VOICES.perc.find((v) => v.id === 'shaker');
    const out = generatePerc('shaker', createRng(2));
    out.forEach((v, i) => {
      const src = pattern[i % 16];
      if (src === 1) expect(v).toBe(1);
      else expect([0, src]).toContain(v);
    });
    expect(out.some((v, i) => v === 0 && pattern[i % 16] > 0)).toBe(true);
  });

  it('is silent for the none voice and rejects unknown voices', () => {
    expect(generatePerc('none', createRng(3)).every((v) => v === 0)).toBe(true);
    expect(() => generatePerc('kazoo', createRng(3))).toThrow(RangeError);
  });
});

describe('generateChops', () => {
  it('is empty with no slices', () => {
    expect(generateChops(getStyle('phonk'), 0, createRng(1)).every((c) => c === null)).toBe(true);
  });

  it('starts every bar-A with an unpitched, forward chop', () => {
    const chops = generateChops(getStyle('phonk'), 6, createRng(5));
    expect(chops[0]).toMatchObject({ pitch: 0, reverse: false });
  });

  it('only references valid slices', () => {
    for (let seed = 0; seed < 20; seed++) {
      const chops = generateChops(getStyle('funk'), 3, createRng(seed));
      for (const c of chops) {
        if (!c) continue;
        expect(c.slice).toBeGreaterThanOrEqual(0);
        expect(c.slice).toBeLessThan(3);
        expect([1, 2, 4]).toContain(c.stutter);
      }
    }
  });

  it('makes the last bar a rising stutter climb', () => {
    const chops = generateChops(getStyle('phonk'), 4, createRng(6)).slice(48);
    const pitches = chops.filter(Boolean).map((c) => c.pitch);
    expect(pitches).toEqual([...pitches].sort((a, b) => a - b));
    expect(chops.filter(Boolean).every((c) => c.stutter >= 2)).toBe(true);
  });

  it('works with a single slice', () => {
    const chops = generateChops(getStyle('phonk'), 1, createRng(7));
    expect(chops.filter(Boolean).every((c) => c.slice === 0)).toBe(true);
  });
});

describe('generateSong', () => {
  it('is deterministic for a seed', () => {
    const a = generateSong({ style: 'phonk', sliceCount: 5, seed: 99 });
    const b = generateSong({ style: 'phonk', sliceCount: 5, seed: 99 });
    expect(a).toEqual(b);
  });

  it('picks a BPM in the style range unless overridden', () => {
    const s = generateSong({ style: 'funk', sliceCount: 5, seed: 1 });
    expect(s.bpm).toBeGreaterThanOrEqual(STYLES.funk.bpmRange[0]);
    expect(s.bpm).toBeLessThanOrEqual(STYLES.funk.bpmRange[1]);
    expect(generateSong({ style: 'funk', sliceCount: 5, seed: 1, bpm: 99 }).bpm).toBe(99);
  });

  it('Original has no beat and the default voices', () => {
    const s = generateSong({ style: 'original', sliceCount: 5, seed: 1 });
    expect(s.original).toBe(true);
    expect(s.lanes.kick.every((v) => v === 0)).toBe(true);
    expect(s.lanes.perc.every((v) => v === 0)).toBe(true);
    expect(s.lanes.chop.every((v) => v === null)).toBe(true);
    expect(s.voices).toEqual(DEFAULT_VOICES);
    expect(s.melodyPattern).toBeNull();
  });

  it('builds a melody from the picked rhythm and records the voices', () => {
    for (const style of ['phonk', 'funk']) {
      const s = generateSong({ style, sliceCount: 4, seed: 3 });
      expect(['motif', 'offbeat']).toContain(s.melodyPattern);
      expect(s.lanes.melody.some((v) => v != null)).toBe(true);
      for (const lane of ['melody', 'bass', 'perc']) {
        expect(VOICES[lane].map((v) => v.id)).toContain(s.voices[lane]);
      }
    }
  });

  it('varies the instruments across seeds', () => {
    const combos = new Set();
    for (let seed = 0; seed < 30; seed++) {
      const { voices } = generateSong({ style: 'phonk', sliceCount: 4, seed });
      combos.add(`${voices.melody}/${voices.bass}/${voices.perc}`);
    }
    expect(combos.size).toBeGreaterThan(10);
  });

  it('honours locked voices without changing any pattern', () => {
    const free = generateSong({ style: 'funk', sliceCount: 4, seed: 21 });
    const lockedVoices = {
      melody: 'musicbox',
      bass: 'tuba',
      perc: free.voices.perc,
      layer: free.voices.layer,
    };
    const locked = generateSong({
      style: 'funk',
      sliceCount: 4,
      seed: 21,
      lockedVoices,
      layerInterval: free.layerInterval,
    });
    expect(locked.voices).toEqual(lockedVoices);
    expect(locked.lanes).toEqual(free.lanes);
    expect(locked.bpm).toBe(free.bpm);
  });

  it('only changes the percussion lane when the perc voice is locked differently', () => {
    const free = generateSong({ style: 'phonk', sliceCount: 4, seed: 4 });
    const other = free.voices.perc === 'conga' ? 'clave' : 'conga';
    const s = generateSong({
      style: 'phonk',
      sliceCount: 4,
      seed: 4,
      lockedVoices: { perc: other },
    });
    expect(s.voices.perc).toBe(other);
    expect(s.voices.melody).toBe(free.voices.melody);
    expect(s.voices.bass).toBe(free.voices.bass);
    for (const lane of ['kick', 'snare', 'hat', 'bass', 'melody', 'chop']) {
      expect(s.lanes[lane]).toEqual(free.lanes[lane]);
    }
    expect(s.lanes.perc).not.toEqual(free.lanes.perc);
  });

  it('adds a layer that follows the melody rhythm', () => {
    let layered = 0;
    for (let seed = 0; seed < 30; seed++) {
      const s = generateSong({ style: 'phonk', sliceCount: 4, seed });
      if (s.voices.layer === 'none') {
        expect(s.lanes.layer.every((n) => n === null)).toBe(true);
        continue;
      }
      layered++;
      s.lanes.melody.forEach((n, i) => expect(s.lanes.layer[i] == null).toBe(n == null));
    }
    expect(layered).toBeGreaterThan(20);
  });

  it('uses the fixed layer interval and validates it', () => {
    const lockedVoices = { melody: 'kalimba', layer: 'choir' };
    const s = generateSong({
      style: 'phonk',
      sliceCount: 4,
      seed: 2,
      lockedVoices,
      layerInterval: 'octave',
    });
    expect(s.layerInterval).toBe('octave');
    s.lanes.melody.forEach((n, i) => {
      if (n != null) expect(s.lanes.layer[i]).toBe(n + 12);
    });
    expect(() =>
      generateSong({ style: 'phonk', sliceCount: 4, seed: 2, layerInterval: 'ninth' }),
    ).toThrow(RangeError);
  });

  it('never draws a unison when the layer repeats the melody voice', () => {
    for (let seed = 0; seed < 60; seed++) {
      const s = generateSong({
        style: 'funk',
        sliceCount: 4,
        seed,
        lockedVoices: { melody: 'pluck', layer: 'pluck' },
      });
      expect(s.layerInterval).not.toBe('unison');
    }
    const chosen = generateSong({
      style: 'funk',
      sliceCount: 4,
      seed: 1,
      lockedVoices: { melody: 'pluck', layer: 'pluck' },
      layerInterval: 'unison',
    });
    expect(chosen.layerInterval).toBe('unison');
  });

  it('rejects an unknown locked voice', () => {
    expect(() =>
      generateSong({ style: 'phonk', sliceCount: 1, seed: 1, lockedVoices: { bass: 'banjo' } }),
    ).toThrow(RangeError);
  });

  it('keeps every pattern when only the tempo is overridden (regression)', () => {
    // An override used to skip the tempo draw, shifting the random stream, so
    // changing an instrument after a BPM nudge also changed the drums.
    for (const style of ['phonk', 'funk']) {
      const natural = generateSong({ style, sliceCount: 4, seed: 31 });
      const nudged = generateSong({ style, sliceCount: 4, seed: 31, bpm: natural.bpm + 2 });
      expect(nudged.lanes).toEqual(natural.lanes);
      expect(nudged.voices).toEqual(natural.voices);
      expect(nudged.bpm).toBe(natural.bpm + 2);
    }
  });

  it('throws for an unknown style', () => {
    expect(() => generateSong({ style: 'nope', sliceCount: 1, seed: 1 })).toThrow(RangeError);
  });
});

describe('toggleDrumStep', () => {
  const song = generateSong({ style: 'phonk', sliceCount: 4, seed: 10 });

  it('toggles a hat without mutating the original', () => {
    const before = song.lanes.hat[1];
    const next = toggleDrumStep(song, 'hat', 1);
    expect(next.lanes.hat[1]).toBe(before ? 0 : 1);
    expect(song.lanes.hat[1]).toBe(before);
  });

  it('adds and removes 808 notes with the kick', () => {
    const step = song.lanes.kick.findIndex((v, i) => !v && i > 0);
    const added = toggleDrumStep(song, 'kick', step);
    expect(added.lanes.bass[step]).not.toBeNull();
    const removed = toggleDrumStep(added, 'kick', step);
    expect(removed.lanes.bass[step]).toBeNull();
  });

  it('uses the root note when no earlier bass exists', () => {
    const blank = {
      ...song,
      lanes: { ...song.lanes, kick: new Array(64).fill(0), bass: new Array(64).fill(null) },
    };
    expect(toggleDrumStep(blank, 'kick', 5).lanes.bass[5].note).toBe(BASS_ROOT_MIDI);
  });

  it('rejects non-drum lanes and bad steps', () => {
    expect(() => toggleDrumStep(song, 'chop', 0)).toThrow(RangeError);
    expect(() => toggleDrumStep(song, 'melody', 0)).toThrow(RangeError);
    expect(() => toggleDrumStep(song, 'kick', 64)).toThrow(RangeError);
    expect(DRUM_LANES).toEqual(['kick', 'snare', 'hat', 'perc']);
  });

  it('toggles percussion hits without touching the bass', () => {
    const before = song.lanes.perc[3];
    const next = toggleDrumStep(song, 'perc', 3);
    expect(next.lanes.perc[3]).toBe(before ? 0 : 1);
    expect(next.lanes.bass).toBe(song.lanes.bass);
  });
});

describe('stepsUntilNextBass', () => {
  it('counts to the next note or to the end', () => {
    const bass = new Array(8).fill(null);
    bass[0] = { note: 29, glide: false };
    bass[3] = { note: 29, glide: false };
    expect(stepsUntilNextBass(bass, 0)).toBe(3);
    expect(stepsUntilNextBass(bass, 3)).toBe(5);
  });
});
