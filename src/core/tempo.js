/**
 * Tempo limits and the BPM presets offered in the header.
 */

export const BPM_MIN = 60;
export const BPM_MAX = 200;

/**
 * Popular tempos for the genres, slowest first.
 * @type {ReadonlyArray<{ bpm: number, label: string }>}
 */
export const BPM_PRESETS = Object.freeze([
  Object.freeze({ bpm: 80, label: 'Slowed' }),
  Object.freeze({ bpm: 112, label: 'Country' }),
  Object.freeze({ bpm: 120, label: 'Memphis / house' }),
  Object.freeze({ bpm: 124, label: 'House' }),
  Object.freeze({ bpm: 130, label: 'Brazilian funk' }),
  Object.freeze({ bpm: 140, label: 'Drift phonk' }),
  Object.freeze({ bpm: 150, label: 'Hard drift' }),
  Object.freeze({ bpm: 160, label: 'Sped up' }),
  Object.freeze({ bpm: 175, label: 'Nightcore' }),
]);

/**
 * The preset with exactly this tempo, if any.
 * @param {number} bpm
 * @returns {{ bpm: number, label: string } | null}
 */
export function presetForBpm(bpm) {
  return BPM_PRESETS.find((p) => p.bpm === bpm) ?? null;
}
