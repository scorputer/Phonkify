import { describe, it, expect } from 'vitest';
import {
  emptyLanes,
  repeatBar,
  hatRoll,
  generateDrums,
  generateBass,
  generateCowbell,
  generateStabs,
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
} from '../../src/core/styles.js';

describe('styles', () => {
  it('exposes the three meme formats', () => {
    expect(STYLE_IDS).toEqual(['original', 'phonk', 'funk']);
  });

  it('has 16-step patterns everywhere', () => {
    for (const id of ['phonk', 'funk']) {
      const s = STYLES[id];
      for (const p of [...s.kickPatterns, ...s.snarePatterns, ...s.hatPatterns]) {
        expect(p).toHaveLength(STEPS_PER_BAR);
      }
      expect(s.bpmRange[0]).toBeLessThanOrEqual(s.bpmRange[1]);
    }
  });

  it('getStyle throws on unknown ids', () => {
    expect(() => getStyle('polka')).toThrow(RangeError);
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

describe('generateCowbell', () => {
  it('produces four bars with repeating motif', () => {
    const c = generateCowbell(getStyle('phonk'), createRng(3));
    expect(c).toHaveLength(SONG_STEPS);
    expect(c.slice(0, 16)).toEqual(c.slice(32, 48));
  });
});

describe('generateStabs', () => {
  it('only plays on off-beat eighths', () => {
    const s = generateStabs(getStyle('funk'), createRng(4));
    s.forEach((n, i) => {
      if (n != null) expect(i % 4).toBe(2);
    });
    expect(s.some((n) => n != null)).toBe(true);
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

  it('Original has no beat', () => {
    const s = generateSong({ style: 'original', sliceCount: 5, seed: 1 });
    expect(s.original).toBe(true);
    expect(s.lanes.kick.every((v) => v === 0)).toBe(true);
    expect(s.lanes.chop.every((v) => v === null)).toBe(true);
  });

  it('Phonk has cowbell and no stabs; Funk the reverse', () => {
    const p = generateSong({ style: 'phonk', sliceCount: 4, seed: 3 });
    const f = generateSong({ style: 'funk', sliceCount: 4, seed: 3 });
    expect(p.lanes.cowbell.some((v) => v != null)).toBe(true);
    expect(p.lanes.stab.every((v) => v == null)).toBe(true);
    expect(f.lanes.stab.some((v) => v != null)).toBe(true);
    expect(f.lanes.cowbell.every((v) => v == null)).toBe(true);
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
    expect(() => toggleDrumStep(song, 'kick', 64)).toThrow(RangeError);
    expect(DRUM_LANES).toEqual(['kick', 'snare', 'hat']);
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
