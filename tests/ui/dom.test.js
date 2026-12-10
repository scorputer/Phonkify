// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import {
  renderGrid,
  renderSections,
  setPlayhead,
  GRID_ROWS,
  SECTION_LABELS,
} from '../../src/ui/grid.js';
import { drawWaveform } from '../../src/ui/waveform.js';
import { generateSong } from '../../src/core/pattern.js';

describe('renderGrid', () => {
  const song = generateSong({ style: 'phonk', sliceCount: 4, seed: 12 });

  it('renders a label and one cell per step for each row', () => {
    const el = document.createElement('div');
    renderGrid(el, song, () => {});
    expect(el.querySelectorAll('.grid-label')).toHaveLength(GRID_ROWS.length);
    expect(el.querySelectorAll('.cell')).toHaveLength(GRID_ROWS.length * song.steps);
    expect(el.style.getPropertyValue('--steps')).toBe('64');
  });

  it('makes only drum lanes clickable and reports toggles', () => {
    const el = document.createElement('div');
    const onToggle = vi.fn();
    const withPerc = { ...song, voices: { ...song.voices, perc: 'clave' } };
    renderGrid(el, withPerc, onToggle);
    expect(el.querySelectorAll('button.cell')).toHaveLength(4 * song.steps);
    expect(el.querySelectorAll('div.cell.row-chop')).toHaveLength(song.steps);
    expect(el.querySelectorAll('div.cell.row-melody')).toHaveLength(song.steps);
    el.querySelector('button.row-snare[data-step="5"]').click();
    expect(onToggle).toHaveBeenCalledWith('snare', 5);
    el.querySelector('button.row-perc[data-step="7"]').click();
    expect(onToggle).toHaveBeenCalledWith('perc', 7);
    const kick = el.querySelector('button.row-kick[data-step="0"]');
    const labelOf = (id) =>
      el.querySelectorAll('.grid-label')[GRID_ROWS.findIndex((r) => r.id === id)].textContent;
    const kickLabel = labelOf('kick');
    expect(kickLabel).toMatch(/^Kick \+ /);
    expect(kick.getAttribute('aria-label')).toBe(`${kickLabel} step 1`);
  });

  it('gives every row label a tooltip with the full text', () => {
    const el = document.createElement('div');
    const polka = generateSong({ style: 'polka', sliceCount: 4, seed: 3 });
    renderGrid(el, polka, () => {});
    const labels = [...el.querySelectorAll('.grid-label')];
    for (const label of labels) expect(label.title).toBe(label.textContent);
    expect(labels.some((l) => l.title.endsWith('+ 808 boom'))).toBe(true);
  });

  it('locks the percussion row when percussion is off', () => {
    const el = document.createElement('div');
    renderGrid(el, { ...song, voices: { ...song.voices, perc: 'none' } }, () => {});
    expect(el.querySelectorAll('button.row-perc')).toHaveLength(0);
    const percIndex = GRID_ROWS.findIndex((r) => r.id === 'perc');
    expect(el.querySelectorAll('.grid-label')[percIndex].textContent).toBe('Percussion (off)');
  });

  it('labels and colours chop cells', () => {
    const el = document.createElement('div');
    renderGrid(el, song, () => {});
    const first = el.querySelector('.row-chop[data-step="0"]');
    expect(first.classList.contains('on')).toBe(true);
    expect(first.textContent).toBe(String(song.lanes.chop[0].slice + 1));
    expect(first.style.background).not.toBe('');
  });

  it('disables editing in Original mode', () => {
    const el = document.createElement('div');
    renderGrid(el, generateSong({ style: 'original', sliceCount: 2, seed: 1 }), () => {});
    expect(el.querySelectorAll('button.cell')).toHaveLength(0);
  });

  it('moves and clears the playhead', () => {
    const el = document.createElement('div');
    renderGrid(el, song, () => {});
    setPlayhead(el, 3);
    expect(el.querySelectorAll('.playing')).toHaveLength(GRID_ROWS.length);
    setPlayhead(el, 4);
    expect(el.querySelectorAll('.playing[data-step="4"]')).toHaveLength(GRID_ROWS.length);
    setPlayhead(el, null);
    expect(el.querySelectorAll('.playing')).toHaveLength(0);
  });
});

describe('drawWaveform', () => {
  function fakeCanvas(width = 100, height = 40) {
    const g = {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
    };
    return {
      g,
      canvas: { clientWidth: width, clientHeight: height, getContext: () => g },
    };
  }

  it('only clears when there are no samples', () => {
    const { g, canvas } = fakeCanvas();
    drawWaveform(canvas, { samples: new Float32Array(0), slices: [] });
    expect(g.clearRect).toHaveBeenCalled();
    expect(g.fillRect).not.toHaveBeenCalled();
  });

  it('draws slices with numbers and one bar per pixel column', () => {
    const { g, canvas } = fakeCanvas(50, 20);
    const samples = new Float32Array(500).map((_, i) => Math.sin(i / 5));
    drawWaveform(canvas, {
      samples,
      slices: [
        { start: 0, end: 250 },
        { start: 250, end: 500 },
      ],
      activeSlice: 1,
    });
    expect(g.fillText.mock.calls.map((c) => c[0])).toEqual(['1', '2']);
    // 2 slices x (region + marker) + 50 waveform columns
    expect(g.fillRect).toHaveBeenCalledTimes(4 + 50);
    expect(canvas.width).toBe(50);
  });
});

describe('section header', () => {
  it('labels each bar, highlighting the vocal break', () => {
    const el = document.createElement('div');
    renderSections(el, generateSong({ style: 'phonk', sliceCount: 3, seed: 2 }));
    const labels = [...el.querySelectorAll('.section-label')];
    expect(labels.map((l) => l.textContent)).toEqual(['Hook', 'Groove', 'Vocal break', 'Climb']);
    expect(labels[2].classList.contains('section-break')).toBe(true);
    expect(labels[0].style.gridColumn).toBe('span 16');
    expect(SECTION_LABELS.break).toBe('Vocal break');
  });

  it('renders nothing for Original, and falls back to the id for unknown sections', () => {
    const el = document.createElement('div');
    renderSections(el, generateSong({ style: 'original', sliceCount: 3, seed: 2 }));
    expect(el.children).toHaveLength(0);
    renderSections(el, { steps: 16, sections: ['outro'] });
    expect(el.querySelector('.section-label').textContent).toBe('outro');
  });

  it('is part of the rendered grid', () => {
    const el = document.createElement('div');
    renderGrid(el, generateSong({ style: 'funk', sliceCount: 3, seed: 2 }), () => {});
    expect(el.querySelectorAll('.section-label')).toHaveLength(4);
  });
});
