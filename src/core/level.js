/**
 * Level helpers for loaded clips.
 */

/**
 * Absolute peak of a set of channels.
 * @param {Float32Array[]} channels
 * @returns {number}
 */
export function peakOf(channels) {
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
  }
  return peak;
}

/**
 * Gain that brings a clip's peak to `target`, so quiet mic recordings sit as
 * loud as the beat. Capped at `maxGain` so near-silent input is not turned
 * into pure noise. Returns 1 for silent input.
 * @param {number} peak - Current absolute peak (0..).
 * @param {{ target?: number, maxGain?: number }} [opts]
 * @returns {number}
 */
export function normalizeGain(peak, { target = 0.95, maxGain = 16 } = {}) {
  if (!(peak > 0)) return 1;
  return Math.min(maxGain, target / peak);
}
