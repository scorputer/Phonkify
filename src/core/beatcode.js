/**
 * Beat codes: a short, shareable string that reproduces a song's beat,
 * instruments and tempo on anyone's copy of the app, e.g. "P1-0839031b-140-30271".
 *
 * Format: `<style><version>-<seed, 8 hex>-<bpm>-<voice indices><interval index>`.
 * Voice and interval indices are positions in the catalogues (base 36), in
 * {@link VOICE_LANES} order. Catalogues are therefore append-only: reordering
 * them would change the meaning of codes already shared (a test pins this).
 * The chops follow each person's own clip, so they differ by design.
 */
import { VOICES, VOICE_LANES, LAYER_INTERVALS } from './voices.js';
import { BPM_MIN, BPM_MAX } from './tempo.js';
import { generateSong } from './pattern.js';
import { STYLES } from './styles.js';

export const BEAT_CODE_VERSION = 1;

/** Style id → beat-code letter, from each style's `codeLetter`. */
export const STYLE_LETTERS = Object.freeze(
  Object.fromEntries(
    Object.values(STYLES)
      .filter((s) => s.codeLetter)
      .map((s) => [s.id, s.codeLetter]),
  ),
);
const LETTER_STYLES = Object.freeze(
  Object.fromEntries(Object.entries(STYLE_LETTERS).map(([id, letter]) => [letter, id])),
);

/** An example code, for hints and error messages. */
export const BEAT_CODE_EXAMPLE = 'P1-0839031b-140-30271';

/**
 * @typedef {{
 *   style: string, seed: number, bpm: number,
 *   voices: import('./pattern.js').Voices, layerInterval: string
 * }} BeatCode
 */

/**
 * Encode a song's beat as a code.
 * @param {import('./pattern.js').Song} song
 * @returns {string}
 */
export function encodeBeatCode(song) {
  const letter = STYLE_LETTERS[song.style];
  if (!letter) throw new RangeError(`Style "${song.style}" has no beat to share`);
  const voices = VOICE_LANES.map((lane) => indexOf(VOICES[lane], song.voices[lane], lane));
  const interval = indexOf(LAYER_INTERVALS, song.layerInterval, 'layer interval');
  const seed = (song.seed >>> 0).toString(16).padStart(8, '0');
  const digits = [...voices, interval].map((i) => i.toString(36)).join('');
  return `${letter}${BEAT_CODE_VERSION}-${seed}-${song.bpm}-${digits}`;
}

/**
 * Decode a beat code. Accepts any letter case and surrounding spaces.
 * @param {string} text
 * @returns {BeatCode}
 * @throws {RangeError} With a message fit to show the user.
 */
export function decodeBeatCode(text) {
  const m = /^([a-z])(\d+)-([0-9a-f]{8})-(\d{2,3})-([0-9a-z]+)$/i.exec(String(text).trim());
  if (!m) {
    throw new RangeError(`That is not a beat code. They look like ${BEAT_CODE_EXAMPLE}.`);
  }
  const [, letter, version, seedHex, bpmText, digits] = m;
  const style = LETTER_STYLES[letter.toUpperCase()];
  if (!style) throw new RangeError(`Unknown style "${letter}" in beat code.`);
  if (Number(version) !== BEAT_CODE_VERSION) {
    throw new RangeError(
      `Beat code version ${version} is not supported by this version of the app.`,
    );
  }
  const bpm = Number(bpmText);
  if (bpm < BPM_MIN || bpm > BPM_MAX) {
    throw new RangeError(`Tempo ${bpm} BPM in beat code is outside ${BPM_MIN}–${BPM_MAX}.`);
  }
  if (digits.length !== VOICE_LANES.length + 1) {
    throw new RangeError('The instruments part of the beat code is the wrong length.');
  }
  const index = digits
    .toLowerCase()
    .split('')
    .map((d) => parseInt(d, 36));
  const voices = {};
  VOICE_LANES.forEach((lane, i) => {
    const voice = VOICES[lane][index[i]];
    if (!voice) throw new RangeError(`Unknown ${lane} instrument in beat code.`);
    voices[lane] = voice.id;
  });
  const interval = LAYER_INTERVALS[index.at(-1)];
  if (!interval) throw new RangeError('Unknown layer interval in beat code.');
  return {
    style,
    seed: parseInt(seedHex, 16) >>> 0,
    bpm,
    voices: /** @type {import('./pattern.js').Voices} */ (voices),
    layerInterval: interval.id,
  };
}

/**
 * App settings that reproduce a decoded code. Only what differs from the
 * seed's own picks is locked (tempo, voices, layer interval), so Remix after
 * loading behaves as usual for everything else.
 * @param {BeatCode} code
 * @param {number} sliceCount
 * @returns {{
 *   style: string, seed: number, bpmOverride: number | null,
 *   lockedVoices: Partial<import('./pattern.js').Voices>, layerInterval: string | null
 * }}
 */
export function settingsForCode(code, sliceCount) {
  const { style, seed } = code;
  const natural = generateSong({ style, sliceCount, seed });
  const lockedVoices = {};
  for (const lane of VOICE_LANES) {
    if (code.voices[lane] !== natural.voices[lane]) lockedVoices[lane] = code.voices[lane];
  }
  const withVoices = generateSong({ style, sliceCount, seed, lockedVoices });
  let layerInterval = null;
  if (withVoices.layerInterval !== code.layerInterval) {
    layerInterval = code.layerInterval;
    // The interval is locked together with the layer voice, as in the UI.
    lockedVoices.layer = code.voices.layer;
  }
  return {
    style,
    seed,
    bpmOverride: code.bpm === natural.bpm ? null : code.bpm,
    lockedVoices,
    layerInterval,
  };
}

/**
 * Position of an id in a catalogue.
 * @param {ReadonlyArray<{ id: string }>} list
 * @param {string} id
 * @param {string} what
 * @returns {number}
 */
function indexOf(list, id, what) {
  const i = list.findIndex((v) => v.id === id);
  if (i < 0) throw new RangeError(`Unknown ${what} "${id}"`);
  return i;
}
