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

/** Range of the clip input gain control, in dB. */
export const INPUT_GAIN_RANGE = Object.freeze([-12, 12]);

/**
 * Convert decibels to a linear gain.
 * @param {number} db
 * @returns {number}
 */
export function dbToGain(db) {
  return Math.pow(10, db / 20);
}

/**
 * Convert a linear level to decibels; -Infinity for silence.
 * @param {number} gain
 * @returns {number}
 */
export function gainToDb(gain) {
  return gain > 0 ? 20 * Math.log10(gain) : -Infinity;
}

/**
 * Level applied to the clip: its normalisation gain times the user's input
 * gain, which is clamped to {@link INPUT_GAIN_RANGE}.
 * @param {number} normalGain - From {@link normalizeGain}.
 * @param {number} inputDb
 * @returns {number}
 */
export function clipLevel(normalGain, inputDb) {
  const [lo, hi] = INPUT_GAIN_RANGE;
  return normalGain * dbToGain(Math.min(hi, Math.max(lo, inputDb)));
}

/**
 * Readout for the input control, e.g. "+3 dB · peak -1.2 dBFS".
 * @param {number} inputDb
 * @param {number} peak - Clip peak after all gain.
 * @returns {{ text: string, hot: boolean }} `hot` when the peak is above 0 dBFS.
 */
export function describeInputLevel(inputDb, peak) {
  const gain = `${inputDb > 0 ? '+' : ''}${inputDb} dB`;
  const db = gainToDb(peak);
  if (!Number.isFinite(db)) return { text: `${gain} · silent`, hot: false };
  const hot = db > 0;
  const peakText = `peak ${db > 0 ? '+' : ''}${db.toFixed(1)} dBFS`;
  return { text: `${gain} · ${peakText}${hot ? ' (hot)' : ''}`, hot };
}
