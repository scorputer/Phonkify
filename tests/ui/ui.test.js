import { describe, it, expect } from 'vitest';
import { computePeaks, sliceColor, SLICE_COLORS } from '../../src/ui/waveform.js';
import {
  cellInfo,
  GRID_ROWS,
  noteName,
  describeMelodyNote,
  rowLabel,
  isEditable,
  describeVoices,
} from '../../src/ui/grid.js';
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
    expect(GRID_ROWS.map((r) => r.id)).toEqual([
      'chop',
      'melody',
      'layer',
      'perc',
      'kick',
      'snare',
      'hat',
    ]);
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

  it('lists break drift and distortion in chop tooltips', () => {
    const chop = [
      {
        slice: 0,
        pitch: 0,
        reverse: false,
        stutter: 1,
        gain: 1,
        drift: -2.5,
        distortion: { type: 'crush', amount: 0.7 },
      },
      { slice: 1, pitch: 0, reverse: false, stutter: 1, gain: 1, drift: 1.2, distortion: null },
      { slice: 2, pitch: 0, reverse: false, stutter: 1, gain: 1, drift: 0, distortion: null },
    ];
    const custom = { ...song, lanes: { ...song.lanes, chop } };
    expect(cellInfo(custom, 'chop', 0).title).toBe('Slice 1 (drift -2.5st, crush)');
    expect(cellInfo(custom, 'chop', 1).title).toBe('Slice 2 (drift +1.2st)');
    expect(cellInfo(custom, 'chop', 2).title).toBe('Slice 3');
  });

  it('reports melody cells with the voice and note', () => {
    const step = song.lanes.melody.findIndex((n) => n != null);
    const info = cellInfo(song, 'melody', step);
    expect(info.on).toBe(true);
    expect(info.title).toBe(describeMelodyNote(song, step));
    const rest = song.lanes.melody.findIndex((n) => n == null);
    expect(cellInfo(song, 'melody', rest)).toMatchObject({ on: false, title: '' });
  });

  it('reports layer cells with the layer voice', () => {
    const s = {
      ...song,
      voices: { ...song.voices, layer: 'kalimba' },
      lanes: { ...song.lanes, layer: [77, null] },
    };
    expect(cellInfo(s, 'layer', 0)).toMatchObject({ on: true, title: 'Kalimba F5' });
    expect(cellInfo(s, 'layer', 1).on).toBe(false);
  });

  it('reports percussion cells like drums', () => {
    const custom = { ...song, lanes: { ...song.lanes, perc: [0.6, 0] } };
    expect(cellInfo(custom, 'perc', 0)).toMatchObject({ on: true, title: 'Click to remove' });
    expect(cellInfo(custom, 'perc', 1)).toMatchObject({ on: false, title: 'Click to add' });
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

  it('describes melody notes with the voice label', () => {
    const song = generateSong({ style: 'phonk', sliceCount: 2, seed: 1 });
    const lanes = { ...song.lanes, melody: [65, 70] };
    expect(
      describeMelodyNote({ ...song, lanes, voices: { ...song.voices, melody: 'cowbell' } }, 0),
    ).toBe('Cowbell F4');
    expect(
      describeMelodyNote({ ...song, lanes, voices: { ...song.voices, melody: 'trumpet' } }, 1),
    ).toBe('Mariachi trumpet A#4');
  });
});

describe('rowLabel / isEditable', () => {
  const base = generateSong({ style: 'phonk', sliceCount: 3, seed: 2 });
  const withVoices = (voices) => ({ ...base, voices: { ...base.voices, ...voices } });
  const row = (id) => GRID_ROWS.find((r) => r.id === id);

  it('names the song voices on the melody, perc and kick rows', () => {
    const s = withVoices({ melody: 'accordion', bass: 'tuba', perc: 'guiro' });
    expect(rowLabel(s, row('melody'))).toBe('Accordion');
    expect(rowLabel(s, row('perc'))).toBe('Güiro');
    expect(rowLabel(s, row('kick'))).toBe('Kick + Tuba oom-pah');
    expect(rowLabel(s, row('snare'))).toBe('Snare / Clap');
    expect(rowLabel(s, row('chop'))).toBe('Chops');
  });

  it('names the layer voice and interval, or says it is off', () => {
    const s = { ...withVoices({ layer: 'choir' }), layerInterval: 'third' };
    expect(rowLabel(s, row('layer'))).toBe('Choir (third above)');
    expect(rowLabel(withVoices({ layer: 'none' }), row('layer'))).toBe('Layer (off)');
  });

  it('summarises the voices, joining melody and layer', () => {
    expect(
      describeVoices(
        withVoices({ melody: 'accordion', layer: 'kalimba', bass: 'tuba', perc: 'clave' }),
      ),
    ).toBe('Accordion + Kalimba · Tuba oom-pah · Clave');
    expect(
      describeVoices(withVoices({ melody: 'choir', layer: 'none', bass: '808', perc: 'none' })),
    ).toBe('Choir · 808');
  });

  it('says when percussion is off', () => {
    expect(rowLabel(withVoices({ perc: 'none' }), row('perc'))).toBe('Percussion (off)');
  });

  it('uses the plain labels in Original mode', () => {
    const orig = generateSong({ style: 'original', sliceCount: 3, seed: 2 });
    expect(GRID_ROWS.map((r) => rowLabel(orig, r))).toEqual(GRID_ROWS.map((r) => r.label));
  });

  it('allows editing drum lanes, and percussion only when a voice plays it', () => {
    const s = withVoices({ perc: 'conga' });
    expect(['kick', 'snare', 'hat', 'perc'].every((id) => isEditable(s, id))).toBe(true);
    expect(isEditable(s, 'melody')).toBe(false);
    expect(isEditable(s, 'chop')).toBe(false);
    expect(isEditable(withVoices({ perc: 'none' }), 'perc')).toBe(false);
    expect(isEditable({ ...s, original: true }, 'kick')).toBe(false);
  });
});
