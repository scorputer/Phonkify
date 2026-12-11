/**
 * Recorded instruments and their zones (see core/samplemap.js). Files live
 * in samples/ and are listed, with their licence, in samples/manifest.json.
 * Zone notes are the measured pitch of each recording (MIDI, C4 = 60), not
 * the source library's file names, whose octave numbering differs.
 */

/**
 * @typedef {{
 *   label: string, zones: readonly import('./samplemap.js').SampleZone[],
 *   gain: number, range: readonly [number, number]
 * }} SampledInstrument
 */

/** @type {Readonly<Record<string, SampledInstrument>>} */
export const SAMPLED_INSTRUMENTS = Object.freeze({
  'upright-piano': Object.freeze({
    label: 'Upright piano (VCSL, Yamaha)',
    // Notes outside this range are folded into it by octaves.
    range: Object.freeze([53, 98]),
    gain: 0.9,
    zones: Object.freeze(
      [
        [60, 'c4'],
        [67, 'g4'],
        [72, 'c5'],
        [79, 'g5'],
        [84, 'c6'],
        [91, 'g6'],
      ].map(([midi, name]) => Object.freeze({ midi, url: `vcsl/upright-piano/${name}.wav` })),
    ),
  }),
  'fm-piano': Object.freeze({
    label: 'FM piano (VCSL, Yamaha TX81Z)',
    range: Object.freeze([41, 87]),
    gain: 0.7,
    zones: Object.freeze(
      [
        [48, 'c3'],
        [56, 'gs3'],
        [64, 'e4'],
        [72, 'c5'],
        [80, 'gs5'],
      ].map(([midi, name]) => Object.freeze({ midi, url: `vcsl/fm-piano/${name}.wav` })),
    ),
  }),
});

/**
 * Move a note by whole octaves into an instrument's range, so a recording is
 * never stretched past its zones (an octave-up layer over a high melody, say).
 * @param {number} note - MIDI note.
 * @param {readonly [number, number]} range - At least an octave wide.
 * @returns {number}
 */
export function foldIntoRange(note, [low, high]) {
  let n = note;
  while (n < low) n += 12;
  while (n > high) n -= 12;
  return n;
}

/**
 * Look up a recorded instrument, throwing on unknown ids.
 * @param {string} id
 * @returns {SampledInstrument}
 */
export function getSampledInstrument(id) {
  const inst = SAMPLED_INSTRUMENTS[id];
  if (!inst) throw new RangeError(`Unknown sampled instrument "${id}"`);
  return inst;
}
