/**
 * Waveform display with slice regions.
 */

/** Colours cycled across slices; also used by the pattern grid. */
export const SLICE_COLORS = Object.freeze([
  '#f472b6',
  '#a78bfa',
  '#38bdf8',
  '#34d399',
  '#facc15',
  '#fb923c',
  '#f87171',
  '#2dd4bf',
]);

/**
 * Colour for a slice index.
 * @param {number} index
 * @returns {string}
 */
export function sliceColor(index) {
  return SLICE_COLORS[((index % SLICE_COLORS.length) + SLICE_COLORS.length) % SLICE_COLORS.length];
}

/**
 * Min/max peaks per column for drawing.
 * @param {Float32Array} samples
 * @param {number} columns
 * @returns {{ min: Float32Array, max: Float32Array }}
 */
export function computePeaks(samples, columns) {
  const cols = Math.max(1, Math.floor(columns));
  const min = new Float32Array(cols);
  const max = new Float32Array(cols);
  if (!samples.length) return { min, max };
  const per = samples.length / cols;
  for (let c = 0; c < cols; c++) {
    const from = Math.floor(c * per);
    const to = Math.max(from + 1, Math.floor((c + 1) * per));
    let lo = 1;
    let hi = -1;
    for (let i = from; i < to && i < samples.length; i++) {
      if (samples[i] < lo) lo = samples[i];
      if (samples[i] > hi) hi = samples[i];
    }
    min[c] = lo > hi ? 0 : lo;
    max[c] = lo > hi ? 0 : hi;
  }
  return { min, max };
}

/**
 * Draw the waveform and slice regions.
 * @param {HTMLCanvasElement} canvas
 * @param {{ samples: Float32Array, slices: { start: number, end: number }[], activeSlice?: number | null }} data
 */
export function drawWaveform(canvas, { samples, slices, activeSlice = null }) {
  const dpr = globalThis.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, width, height);
  if (!samples.length) return;

  const toX = (sample) => (sample / samples.length) * width;
  slices.forEach((s, i) => {
    g.fillStyle = sliceColor(i);
    g.globalAlpha = i === activeSlice ? 0.38 : 0.12;
    g.fillRect(toX(s.start), 0, toX(s.end) - toX(s.start), height);
    g.globalAlpha = 0.9;
    g.fillRect(toX(s.start), 0, 1, height);
    g.font = '600 10px ui-monospace, monospace';
    g.fillText(String(i + 1), toX(s.start) + 4, 12);
  });
  g.globalAlpha = 1;

  const { min, max } = computePeaks(samples, width);
  const mid = height / 2;
  g.fillStyle = '#e4e4e7';
  for (let x = 0; x < width; x++) {
    const top = mid - max[x] * mid * 0.9;
    const bottom = mid - min[x] * mid * 0.9;
    g.fillRect(x, top, 1, Math.max(1, bottom - top));
  }
}
