import { describe, it, expect } from 'vitest';
import { computePeaks, sliceColor, SLICE_COLORS } from '../../src/ui/waveform.js';
import { cellInfo, GRID_ROWS, noteName, describeMelodyNote } from '../../src/ui/grid.js';
import { generateSong } from '../../src/core/pattern.js';

describe('waveform helpers', () => {
  it('wraps slice colours, including negative indices', () => {
    expect(sliceColor(0)).toBe(SLICE_COLORS[0]);
    expect(sliceColor(SLICE_COLORS.length)).toBe(SLICE_COLORS[0]);
    expect(sliceColor(-1)).toBe(SLICE_COLORS.at(-1));
  });

  it('computes min/max peaks per column', () => {
    const { min, max } = computePeaks(new Float32Array([0.1, -0.5, 0.9, -0.2]), 2);
    expect(Array.from(max).map((v) => +v.toFixed(2))).toEqual([0.1, 0.9]);
    expect(Array.from(min).map((v) => +v.toFixed(2))).toEqual([-0.5, -0.2]);
  });

  it('handles more columns than samples and empty input', () => {
    expect(computePeaks(new Float32Array([0.5]), 4).max.length).toBe(4);
    expect(Array.from(computePeaks(new Float32Array(0), 3).max)).toEqual([0, 0, 0]);
  });
});

describe('grid cellInfo', () => {
  const song = generateSong({ style: 'phonk', sliceCount: 4, seed: 8 });

  it('lists the rows in display order', () => {
    expect(GRID_ROWS.map((r) => r.id)).toEqual(['chop', 'melody', 'kick', 'snare', 'hat']);
  });

  it('labels chop cells with 1-based slice numbers and flags', () => {
    const custom = {
      ...song,
      lanes: {
        ...song.lanes,
        chop: [{ slice: 2, pitch: 7, reverse: true, stutter: 4, gain: 1 }, null],
      },
    };
    const info = cellInfo(custom, 'chop', 0);
    expect(info).toMatchObject({ on: true, text: '3' });
    expect(info.title).toBe('Slice 3 (+7st, rev, x4)');
    expect(cellInfo(custom, 'chop', 1).on).toBe(false);
  });

  it('reports melody cells from cowbell or stab lanes', () => {
    const step = song.lanes.cowbell.findIndex((n) => n != null);
    expect(cellInfo(song, 'melody', step).on).toBe(true);
    const funk = generateSong({ style: 'funk', sliceCount: 4, seed: 8 });
    const s = funk.lanes.stab.findIndex((n) => n != null);
    expect(cellInfo(funk, 'melody', s).on).toBe(true);
  });

  it('reports drum cells', () => {
    const step = song.lanes.kick.findIndex(Boolean);
    expect(cellInfo(song, 'kick', step)).toMatchObject({ on: true, title: 'Click to remove' });
  });
});

describe('note naming', () => {
  it('names MIDI notes with octaves', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(65)).toBe('F4');
    expect(noteName(29)).toBe('F1');
    expect(noteName(70)).toBe('A#4');
  });

  it('describes cowbell offsets and brass notes', () => {
    const song = generateSong({ style: 'phonk', sliceCount: 2, seed: 1 });
    const lanes = { ...song.lanes, cowbell: [3, 0, -2, null], stab: [null, null, null, 65] };
    const s = { ...song, lanes };
    expect(describeMelodyNote(s, 0)).toBe('Cowbell +3 st');
    expect(describeMelodyNote(s, 1)).toBe('Cowbell 0 st');
    expect(describeMelodyNote(s, 2)).toBe('Cowbell -2 st');
    expect(describeMelodyNote(s, 3)).toBe('Brass F4');
  });
});
