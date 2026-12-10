/**
 * Onset detection and slicing for recorded audio.
 *
 * Works on a mono Float32Array so it can run (and be tested) without Web Audio.
 * A slice is `{ start, end }` in sample indices, end exclusive.
 */

/**
 * @typedef {{ start: number, end: number }} Slice
 */

/** Default analysis settings. */
export const DEFAULT_SLICER_OPTIONS = Object.freeze({
  frameSize: 1024,
  hopSize: 512,
  sensitivity: 0.5,
  minSliceSeconds: 0.08,
  maxSlices: 16,
  silenceThreshold: 0.01,
});

/**
 * Mix a list of channels down to a single mono channel.
 * @param {Float32Array[]} channels
 * @returns {Float32Array}
 */
export function toMono(channels) {
  if (!channels.length) return new Float32Array(0);
  if (channels.length === 1) return channels[0];
  const length = channels[0].length;
  const out = new Float32Array(length);
  for (const ch of channels) {
    for (let i = 0; i < length; i++) out[i] += ch[i] / channels.length;
  }
  return out;
}

/**
 * RMS energy per analysis frame.
 * @param {Float32Array} samples
 * @param {number} frameSize
 * @param {number} hopSize
 * @returns {Float32Array}
 */
export function frameEnergies(samples, frameSize, hopSize) {
  if (frameSize <= 0 || hopSize <= 0) throw new RangeError('frameSize and hopSize must be > 0');
  if (samples.length === 0) return new Float32Array(0);
  const count = Math.max(1, Math.floor((samples.length - frameSize) / hopSize) + 1);
  const out = new Float32Array(count);
  for (let f = 0; f < count; f++) {
    const offset = f * hopSize;
    const end = Math.min(samples.length, offset + frameSize);
    let sum = 0;
    for (let i = offset; i < end; i++) sum += samples[i] * samples[i];
    out[f] = Math.sqrt(sum / Math.max(1, end - offset));
  }
  return out;
}

/**
 * Find the first and last sample above the silence threshold.
 * @param {Float32Array} samples
 * @param {number} threshold - Absolute amplitude.
 * @returns {Slice} The whole buffer when it is entirely silent.
 */
export function trimSilence(samples, threshold) {
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < threshold) start++;
  while (end > start && Math.abs(samples[end - 1]) < threshold) end--;
  if (start >= end) return { start: 0, end: samples.length };
  return { start, end };
}

/**
 * Detect note/syllable onsets using a rising-energy heuristic.
 *
 * A frame is an onset when its energy rises sharply above the recent average.
 * Higher `sensitivity` (0..1) produces more onsets.
 *
 * @param {Float32Array} samples - Mono audio.
 * @param {number} sampleRate
 * @param {Partial<typeof DEFAULT_SLICER_OPTIONS>} [options]
 * @returns {number[]} Sorted sample indices of onsets.
 */
export function detectOnsets(samples, sampleRate, options = {}) {
  const opts = { ...DEFAULT_SLICER_OPTIONS, ...options };
  const energies = frameEnergies(samples, opts.frameSize, opts.hopSize);
  const minGapFrames = Math.max(1, Math.round((opts.minSliceSeconds * sampleRate) / opts.hopSize));
  // Sensitivity 0 => needs a 4x jump, 1 => needs a 1.25x jump.
  const ratio = 4 - Math.min(1, Math.max(0, opts.sensitivity)) * 2.75;
  const history = 8;
  const onsets = [];
  let lastOnset = -Infinity;

  for (let f = 1; f < energies.length; f++) {
    const from = Math.max(0, f - history);
    let avg = 0;
    for (let k = from; k < f; k++) avg += energies[k];
    avg /= f - from;
    const e = energies[f];
    const rising = e > energies[f - 1];
    if (
      rising &&
      e > opts.silenceThreshold &&
      e > avg * ratio + 1e-6 &&
      f - lastOnset >= minGapFrames
    ) {
      onsets.push(f * opts.hopSize);
      lastOnset = f;
    }
  }
  return onsets;
}

/**
 * Split a range into `count` equal slices.
 * @param {number} start
 * @param {number} end
 * @param {number} count
 * @returns {Slice[]}
 */
export function equalSlices(start, end, count) {
  if (!(count >= 1)) throw new RangeError(`equalSlices: count must be >= 1, got ${count}`);
  const length = end - start;
  const slices = [];
  for (let i = 0; i < count; i++) {
    slices.push({
      start: start + Math.round((length * i) / count),
      end: start + Math.round((length * (i + 1)) / count),
    });
  }
  return slices.filter((s) => s.end > s.start);
}

/**
 * Convert boundary points into slices, merging any shorter than `minLength`
 * into their neighbour.
 * @param {number[]} boundaries - Sorted, including the start and end points.
 * @param {number} minLength - In samples.
 * @returns {Slice[]}
 */
export function boundariesToSlices(boundaries, minLength) {
  const slices = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i];
    const end = boundaries[i + 1];
    if (end <= start) continue;
    const prev = slices[slices.length - 1];
    if (prev && end - start < minLength) {
      prev.end = end;
    } else {
      slices.push({ start, end });
    }
  }
  // A short first slice could not merge backwards; merge it forwards.
  if (slices.length > 1 && slices[0].end - slices[0].start < minLength) {
    slices[1].start = slices[0].start;
    slices.shift();
  }
  return slices;
}

/**
 * Reduce the number of slices by repeatedly merging the shortest one into
 * its shorter neighbour.
 * @param {Slice[]} slices
 * @param {number} maxSlices
 * @returns {Slice[]} A new array.
 */
export function limitSlices(slices, maxSlices) {
  const out = slices.map((s) => ({ ...s }));
  while (out.length > Math.max(1, maxSlices)) {
    let shortest = 0;
    for (let i = 1; i < out.length; i++) {
      if (out[i].end - out[i].start < out[shortest].end - out[shortest].start) shortest = i;
    }
    const left = out[shortest - 1];
    const right = out[shortest + 1];
    const mergeLeft = left && (!right || left.end - left.start <= right.end - right.start);
    if (mergeLeft) {
      left.end = out[shortest].end;
    } else {
      right.start = out[shortest].start;
    }
    out.splice(shortest, 1);
  }
  return out;
}

/**
 * Slice a recording: trim silence, detect onsets, and fall back to equal
 * slices when too few onsets are found.
 *
 * @param {Float32Array} samples - Mono audio.
 * @param {number} sampleRate
 * @param {Partial<typeof DEFAULT_SLICER_OPTIONS> & { fallbackSlices?: number }} [options]
 * @returns {Slice[]}
 */
export function sliceAudio(samples, sampleRate, options = {}) {
  const opts = { ...DEFAULT_SLICER_OPTIONS, fallbackSlices: 8, ...options };
  if (samples.length === 0) return [];
  const { start, end } = trimSilence(samples, opts.silenceThreshold);
  const minLength = Math.round(opts.minSliceSeconds * sampleRate);
  const onsets = detectOnsets(samples.subarray(start, end), sampleRate, opts)
    .map((o) => o + start)
    .filter((o) => o - start >= minLength && end - o >= minLength);

  let slices;
  if (onsets.length < 2) {
    const maxBySize = Math.max(1, Math.floor((end - start) / Math.max(1, minLength)));
    slices = equalSlices(start, end, Math.min(opts.fallbackSlices, maxBySize));
  } else {
    slices = boundariesToSlices([start, ...onsets, end], minLength);
  }
  return limitSlices(slices, opts.maxSlices);
}
