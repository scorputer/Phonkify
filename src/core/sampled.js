/**
 * Recorded instruments and their zones (see core/samplemap.js). Files live
 * in samples/ and are listed, with their licence, in samples/manifest.json.
 * Zone notes are the measured pitch of each recording (MIDI, C4 = 60), not
 * the source library's file names, whose octave numbering differs.
 */

/**
 * @typedef {{
 *   label: string, zones: readonly import('./samplemap.js').SampleZone[],
 *   gain: number, range: readonly [number, number], drive?: number
 * }} SampledInstrument
 * `drive` sends the instrument through distortion and a speaker filter (see
 * audio/voices.js); higher is dirtier.
 */

/**
 * Frozen zones for files `<folder>/<name>.wav`.
 * @param {string} folder
 * @param {[number, string][]} notes - [MIDI note, file name] pairs.
 */
function zonesIn(folder, notes) {
  return Object.freeze(
    notes.map(([midi, name]) => Object.freeze({ midi, url: `${folder}/${name}.wav` })),
  );
}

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
  'electric-guitar': Object.freeze({
    label: 'Electric guitar, clean (Karoryfer Emilyguitar)',
    range: Object.freeze([41, 87]),
    gain: 0.8,
    zones: zonesIn('karoryfer/electric-guitar', [
      [45, 'a2'],
      [54, 'fs3'],
      [63, 'ds4'],
      [72, 'c5'],
      [81, 'a5'],
    ]),
  }),
  banjo: Object.freeze({
    label: 'Banjo (itsclipping Ganjo)',
    range: Object.freeze([41, 77]),
    gain: 0.85,
    zones: zonesIn('ganjo', [
      [43, 'g2'],
      [50, 'd3'],
      [57, 'a3'],
      [70, 'as4'],
    ]),
  }),
  harmonica: Object.freeze({
    label: 'Harmonica (VCSL, Hohner Special 20 in C)',
    range: Object.freeze([65, 103]),
    gain: 0.6,
    zones: zonesIn('vcsl/harmonica', [
      [72, 'c5'],
      [79, 'g5'],
      [84, 'c6'],
      [91, 'g6'],
      [96, 'c7'],
    ]),
  }),
  'tenor-sax': Object.freeze({
    label: 'Tenor saxophone (VCSL, non-vibrato)',
    range: Object.freeze([53, 86]),
    gain: 0.8,
    zones: zonesIn('vcsl/tenor-sax', [
      [60, 'c4'],
      [66, 'fs4'],
      [72, 'c5'],
      [78, 'fs5'],
      [84, 'c6'],
    ]),
  }),
  vibraphone: Object.freeze({
    label: 'Vibraphone (VCSL, soft mallets)',
    range: Object.freeze([53, 89]),
    gain: 0.8,
    zones: zonesIn('vcsl/vibraphone', [
      [53, 'f3'],
      [60, 'c4'],
      [67, 'g4'],
      [74, 'd5'],
      [81, 'a5'],
      [88, 'e6'],
    ]),
  }),
  'double-bass': Object.freeze({
    label: 'Double bass, pizzicato (D. Smolken)',
    range: Object.freeze([24, 52]),
    gain: 1,
    zones: zonesIn('smolken/double-bass', [
      [24, 'c1'],
      [31, 'g1'],
      [38, 'd2'],
      [45, 'a2'],
    ]),
  }),
  'black-guitar': Object.freeze({
    label: 'Guitar, staccato, through distortion (Karoryfer Black And Green Guitars)',
    range: Object.freeze([40, 82]),
    gain: 0.7,
    // Recorded clean; the amp is ours.
    drive: 60,
    zones: zonesIn('karoryfer/black-guitar', [
      [40, 'e2'],
      [47, 'b2'],
      [54, 'fs3'],
      [61, 'cs4'],
      [68, 'gs4'],
      [75, 'ds5'],
    ]),
  }),
  'dark-bass': Object.freeze({
    label: 'Electric bass, picked staccato (Karoryfer Black And Blue Basses)',
    range: Object.freeze([24, 51]),
    gain: 1,
    drive: 4,
    zones: zonesIn('karoryfer/dark-bass', [
      [23, 'b0'],
      [30, 'fs1'],
      [37, 'cs2'],
      [44, 'gs2'],
    ]),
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
 * Move a chord by whole octaves, all notes together, until it fits the range
 * (or as close as it can), so its intervals never change.
 * @param {number[]} notes
 * @param {readonly [number, number]} range
 * @returns {number[]}
 */
export function foldChordIntoRange(notes, [low, high]) {
  let shift = 0;
  const top = () => Math.max(...notes) + shift;
  const bottom = () => Math.min(...notes) + shift;
  while (top() > high && bottom() - 12 >= low) shift -= 12;
  while (bottom() < low && top() + 12 <= high) shift += 12;
  return notes.map((n) => n + shift);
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
