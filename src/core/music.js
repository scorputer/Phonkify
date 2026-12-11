/**
 * Small, pure music-theory helpers.
 */

/** Natural minor scale degrees in semitones. */
export const MINOR_SCALE = Object.freeze([0, 2, 3, 5, 7, 8, 10]);

/** Phrygian dominant: the "Latin / mariachi" flavoured scale used by Funk mode. */
export const PHRYGIAN_DOMINANT = Object.freeze([0, 1, 4, 5, 7, 8, 10]);

/** Major (Ionian): the bright, plain scale of country and folk. */
export const MAJOR_SCALE = Object.freeze([0, 2, 4, 5, 7, 9, 11]);

/** Phrygian: minor with a flat 2nd, the dark half-step of death metal riffs. */
export const PHRYGIAN = Object.freeze([0, 1, 3, 5, 7, 8, 10]);

/** Dorian: minor with a bright 6th, the soulful sound of house chords. */
export const DORIAN = Object.freeze([0, 2, 3, 5, 7, 9, 10]);

/** Harmonic minor: dark, with a raised 7th, so its V chord pulls home (Polka mode). */
export const HARMONIC_MINOR = Object.freeze([0, 2, 3, 5, 7, 8, 11]);

/**
 * Clamp a number into [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Convert a MIDI note number to frequency in Hz (A4 = 69 = 440 Hz).
 * @param {number} midi
 * @returns {number}
 */
export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Convert a semitone offset to a playback-rate ratio.
 * @param {number} semitones
 * @returns {number}
 */
export function semitonesToRatio(semitones) {
  return Math.pow(2, semitones / 12);
}

/**
 * Return the semitone offset of a scale degree, wrapping into higher/lower octaves.
 * @param {readonly number[]} scale - Semitone offsets for one octave.
 * @param {number} degree - Any integer; negative values go below the root.
 * @returns {number}
 */
export function scaleDegree(scale, degree) {
  const n = scale.length;
  const octave = Math.floor(degree / n);
  const index = ((degree % n) + n) % n;
  return scale[index] + octave * 12;
}

/**
 * Move a note a number of steps along a scale, e.g. 2 steps for a diatonic
 * third. Notes that are not in the scale are returned unchanged.
 * @param {number} note - MIDI note.
 * @param {number} root - MIDI note of the scale root.
 * @param {readonly number[]} scale - Semitone offsets within one octave.
 * @param {number} steps
 * @returns {number}
 */
export function transposeInScale(note, root, scale, steps) {
  const rel = note - root;
  const n = scale.length;
  const lowest = (Math.floor(rel / 12) - 1) * n;
  for (let d = lowest; d < lowest + 3 * n; d++) {
    if (scaleDegree(scale, d) === rel) return root + scaleDegree(scale, d + steps);
  }
  return note;
}

/**
 * Duration of one sixteenth note in seconds.
 * @param {number} bpm
 * @returns {number}
 */
export function sixteenthDuration(bpm) {
  if (!(bpm > 0)) throw new RangeError(`sixteenthDuration: bpm must be > 0, got ${bpm}`);
  return 60 / bpm / 4;
}

/**
 * Time offset applied to off-beat sixteenths to create swing.
 * @param {number} step - Step index.
 * @param {number} stepDuration - Seconds per sixteenth.
 * @param {number} swing - 0..1 (0 = straight, 1 = full triplet-ish push).
 * @returns {number} Seconds to delay this step.
 */
export function swingOffset(step, stepDuration, swing, eighths = false) {
  // Swung eighths (jazz): the and of each beat moves towards the last
  // triplet, two thirds of a step late at full swing.
  if (eighths) return step % 4 === 2 ? clamp(swing, 0, 1) * stepDuration * (2 / 3) : 0;
  if (step % 2 === 0) return 0;
  return clamp(swing, 0, 1) * stepDuration * 0.5;
}
