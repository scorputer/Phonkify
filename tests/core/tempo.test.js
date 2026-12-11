import { describe, it, expect } from 'vitest';
import { BPM_MIN, BPM_MAX, BPM_PRESETS, presetForBpm } from '../../src/core/tempo.js';
import { STYLES } from '../../src/core/styles.js';
import { transposeInScale, MINOR_SCALE, PHRYGIAN_DOMINANT } from '../../src/core/music.js';

describe('BPM presets', () => {
  it('are sorted, unique, labelled and inside the tempo limits', () => {
    const bpms = BPM_PRESETS.map((p) => p.bpm);
    expect(bpms).toEqual([...bpms].sort((a, b) => a - b));
    expect(new Set(bpms).size).toBe(bpms.length);
    for (const p of BPM_PRESETS) {
      expect(p.label.length).toBeGreaterThan(0);
      expect(p.bpm).toBeGreaterThanOrEqual(BPM_MIN);
      expect(p.bpm).toBeLessThanOrEqual(BPM_MAX);
    }
  });

  it('include a tempo inside each style range', () => {
    for (const id of ['phonk', 'funk', 'house']) {
      const [lo, hi] = STYLES[id].bpmRange;
      expect(BPM_PRESETS.some((p) => p.bpm >= lo && p.bpm <= hi)).toBe(true);
    }
  });

  it('name house where its tempos are (not only phonk)', () => {
    expect(presetForBpm(120).label).toMatch(/house/i);
    expect(presetForBpm(124)).toEqual({ bpm: 124, label: 'House' });
  });

  it('finds a preset only for an exact tempo', () => {
    expect(presetForBpm(130)).toEqual({ bpm: 130, label: 'Brazilian funk' });
    expect(presetForBpm(131)).toBeNull();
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
