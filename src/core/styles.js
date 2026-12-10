/**
 * Style definitions for the three meme formats: Original, Phonk and Funk.
 *
 * Drum patterns are one bar of 16 sixteenth-note steps (1 = hit, 0 = rest).
 */
import { MINOR_SCALE, PHRYGIAN_DOMINANT } from './music.js';

/** @typedef {'original' | 'phonk' | 'funk'} StyleId */

export const STEPS_PER_BAR = 16;
export const BARS = 4;
export const SONG_STEPS = STEPS_PER_BAR * BARS;

/** F1: the root of the 808 bass line. */
export const BASS_ROOT_MIDI = 29;

/** F4: the root of the melody lane. */
export const MELODY_ROOT_MIDI = 65;

export const STYLES = Object.freeze({
  original: Object.freeze({
    id: 'original',
    label: 'Original',
    description: 'The clip as recorded, no beat.',
    bpmRange: [120, 120],
  }),
  phonk: Object.freeze({
    id: 'phonk',
    label: 'Phonk',
    description: 'Drift phonk: busy 16th-note melody, sliding bass, chopped and pitched hook.',
    bpmRange: [130, 150],
    swing: 0.12,
    scale: MINOR_SCALE,
    // Bass scale degrees, one per bar.
    progressions: [
      [0, 0, 5, 4],
      [0, 5, 3, 4],
      [0, -2, 0, 4],
    ],
    kickPatterns: [
      [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      [1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    ],
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    ],
    hatPatterns: [
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1],
    ],
    // Chance of each melody rhythm: a busy 16th-note motif or off-beat stabs.
    melodyPatterns: { motif: 0.75, offbeat: 0.25 },
    chopSteps: [0, 3, 6, 8, 10, 12, 14],
    chopDensity: 0.65,
    chopPitches: [0, 0, 0, -12, 12, 7, -5, 5],
    stutterChance: 0.25,
    reverseChance: 0.12,
  }),
  funk: Object.freeze({
    id: 'funk',
    label: 'Funk',
    description: 'Brazilian funk: tresillo kick, blown-out bass, off-beat stabs, stutter chops.',
    bpmRange: [128, 135],
    swing: 0.04,
    scale: PHRYGIAN_DOMINANT,
    progressions: [
      [0, 0, 1, 0],
      [0, 1, 0, -3],
      [0, 0, 3, 1],
    ],
    kickPatterns: [
      [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0],
    ],
    snarePatterns: [
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
    ],
    hatPatterns: [
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
    ],
    melodyPatterns: { motif: 0.25, offbeat: 0.75 },
    chopSteps: [0, 2, 4, 6, 8, 10, 12, 14],
    chopDensity: 0.7,
    chopPitches: [0, 0, 12, 5, 7, -12, 3],
    stutterChance: 0.45,
    reverseChance: 0.1,
  }),
});

/** @type {StyleId[]} */
export const STYLE_IDS = Object.freeze(Object.keys(STYLES));

/**
 * Look up a style, throwing on unknown ids.
 * @param {string} id
 * @returns {(typeof STYLES)[keyof typeof STYLES]}
 */
export function getStyle(id) {
  const style = STYLES[id];
  if (!style) throw new RangeError(`Unknown style "${id}"`);
  return style;
}
