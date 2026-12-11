import { describe, it, expect } from 'vitest';
import {
  BPM_MIN,
  BPM_MAX,
  BPM_PRESETS,
  presetForBpm,
  presetsForStyle,
} from '../../src/core/tempo.js';
import { STYLES, STYLE_IDS } from '../../src/core/styles.js';
import { getSkin } from '../../src/core/skins.js';
import { transposeInScale, MINOR_SCALE, PHRYGIAN_DOMINANT } from '../../src/core/music.js';

describe('BPM presets', () => {
  it('are sorted, labelled, inside the tempo limits and for real genres', () => {
    const bpms = BPM_PRESETS.map((p) => p.bpm);
    expect(bpms).toEqual([...bpms].sort((a, b) => a - b));
    for (const p of BPM_PRESETS) {
      expect(p.label.length).toBeGreaterThan(0);
      expect(p.bpm).toBeGreaterThanOrEqual(BPM_MIN);
      expect(p.bpm).toBeLessThanOrEqual(BPM_MAX);
      for (const s of p.styles ?? []) expect(STYLE_IDS).toContain(s);
    }
  });

  it('offer each genre unique tempos', () => {
    for (const id of STYLE_IDS) {
      const bpms = presetsForStyle(id).map((p) => p.bpm);
      expect(new Set(bpms).size, id).toBe(bpms.length);
    }
  });

  it('include a preset inside each beat genre range', () => {
    for (const id of STYLE_IDS.filter((s) => s !== 'original')) {
      const [lo, hi] = STYLES[id].bpmRange;
      expect(
        presetsForStyle(id).some((p) => p.bpm >= lo && p.bpm <= hi),
        id,
      ).toBe(true);
    }
  });

  it('never name another genre inside a genre', () => {
    expect(presetForBpm(120, 'house').label).toBe('Classic house');
    expect(presetForBpm(120, 'phonk').label).toBe('Memphis phonk');
    expect(presetForBpm(140, 'deathmetal')).toBeNull();
    expect(presetForBpm(165, 'deathmetal').label).toBe('Death metal');
    expect(presetForBpm(124, 'country')).toBeNull();
    // Genre-free speeds are everywhere.
    for (const id of STYLE_IDS) expect(presetForBpm(80, id).label).toBe('Slowed');
  });

  it('keep the Phonkify list as it was in 7.6', () => {
    for (const id of getSkin('phonkify').styles.filter((s) => s !== 'original')) {
      expect(presetsForStyle(id).map((p) => `${p.bpm} ${p.label}`)).toEqual([
        '80 Slowed',
        '120 Memphis phonk',
        '130 Brazilian funk',
        '140 Drift phonk',
        '150 Hard drift',
        '160 Sped up',
        '175 Nightcore',
      ]);
    }
  });

  it('finds a preset only for an exact tempo', () => {
    expect(presetForBpm(130, 'funk')).toEqual(
      BPM_PRESETS.find((p) => p.label === 'Brazilian funk'),
    );
    expect(presetForBpm(131, 'funk')).toBeNull();
  });
});

describe('transposeInScale', () => {
  const root = 65;

  it('moves notes by scale steps, crossing octaves', () => {
    // F minor: F G Ab Bb C Db Eb
    expect(transposeInScale(65, root, MINOR_SCALE, 2)).toBe(68); // F -> Ab
    expect(transposeInScale(68, root, MINOR_SCALE, 2)).toBe(72); // Ab -> C
    expect(transposeInScale(75, root, MINOR_SCALE, 2)).toBe(79); // Eb -> G above
    expect(transposeInScale(77, root, MINOR_SCALE, 4)).toBe(84); // F5 -> C6
  });

  it('works below the root and with negative steps', () => {
    expect(transposeInScale(63, root, MINOR_SCALE, 2)).toBe(67); // Eb4 -> G4
    expect(transposeInScale(65, root, MINOR_SCALE, -1)).toBe(63);
  });

  it('follows the scale shape (Phrygian dominant third from the root is major)', () => {
    expect(transposeInScale(65, root, PHRYGIAN_DOMINANT, 2)).toBe(69);
  });

  it('leaves notes outside the scale unchanged', () => {
    expect(transposeInScale(66, root, MINOR_SCALE, 2)).toBe(66);
  });
});
