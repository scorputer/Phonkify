// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { renderGrid, setPlayhead, GRID_ROWS } from '../../src/ui/grid.js';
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
    renderGrid(el, song, onToggle);
    expect(el.querySelectorAll('button.cell')).toHaveLength(3 * song.steps);
    expect(el.querySelectorAll('div.cell.row-chop')).toHaveLength(song.steps);
    el.querySelector('button.row-snare[data-step="5"]').click();
    expect(onToggle).toHaveBeenCalledWith('snare', 5);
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
