/**
 * Recorded drum kits, the pure part: which recording a kit plays for a drum
 * hit. A style names its kit with `drumKit` (see core/styles.js); styles
 * without one keep the synth drums. Files live in samples/ and are listed,
 * with their licence, in samples/manifest.json.
 *
 * Each drum has a soft and a hard recording. The hard one plays on the beat
 * and the soft one between beats, the way a drummer accents. A drum a kit
 * leaves out (the Death metal kick) stays synthesised.
 */

/** Drums a kit may record, in the scheduler's lane names. */
export const DRUM_PIECES = Object.freeze(['kick', 'snare', 'hat']);

/**
 * @typedef {{ soft: string, hard: string, gain: number }} DrumPiece
 * Sample URLs (relative to samples/) and a level matched to the synth drum.
 * @typedef {{ label: string, pieces: Readonly<Partial<Record<string, DrumPiece>>> }} DrumKit
 */

/**
 * Soft and hard files `<prefix>-soft.wav` and `<prefix>-hard.wav`.
 * @param {string} prefix
 * @param {number} gain
 * @returns {Readonly<DrumPiece>}
 */
function piece(prefix, gain) {
  return Object.freeze({ soft: `${prefix}-soft.wav`, hard: `${prefix}-hard.wav`, gain });
}

/**
 * Kits by id. Gains bring each recording to about the loudness of the synth
 * drum it replaces (measured over the first 150 ms of a rendered hit): the
 * recordings peak as high but carry more body.
 * @type {Readonly<Record<string, Readonly<DrumKit>>>}
 */
export const DRUM_KITS = Object.freeze({
  country: Object.freeze({
    label: 'Club kit with brushes (Virtuosity Drums, Karoryfer Frankensnare)',
    pieces: Object.freeze({
      kick: piece('virtuosity/kick', 0.3),
      snare: piece('karoryfer/brush-snare/snare', 0.75),
      hat: piece('virtuosity/hat', 0.45),
    }),
  }),
  metal: Object.freeze({
    label: 'Rock snare and tight hat (Karoryfer Swirly Drums)',
    pieces: Object.freeze({
      snare: piece('karoryfer/swirly/snare', 0.8),
      hat: piece('karoryfer/swirly/hat', 0.5),
    }),
  }),
  // The hat lane plays the ride here: Jazz keeps time on the ride cymbal.
  jazz: Object.freeze({
    label: 'Ride, brushes and a feathered kick (Virtuosity Drums, Karoryfer Frankensnare)',
    pieces: Object.freeze({
      kick: piece('virtuosity/kick', 0.12),
      snare: piece('karoryfer/brush-snare/snare', 0.6),
      hat: piece('virtuosity/ride', 0.25),
    }),
  }),
});

/**
 * A kit by id.
 * @param {string} id
 * @returns {Readonly<DrumKit>}
 */
export function getDrumKit(id) {
  const kit = DRUM_KITS[id];
  if (!kit) throw new RangeError(`Unknown drum kit "${id}"`);
  return kit;
}

/**
 * Every file a kit plays, for preloading. No kit means no files.
 * @param {string | null | undefined} id
 * @returns {string[]}
 */
export function drumKitUrls(id) {
  if (!id) return [];
  return Object.values(getDrumKit(id).pieces).flatMap((p) => [p.soft, p.hard]);
}

/**
 * The recording a kit plays for a drum at a sixteenth step: hard on the
 * beat, soft between beats. Null when there is no kit or it leaves that
 * drum to the synth.
 * @param {string | null | undefined} id
 * @param {string} drum - One of DRUM_PIECES.
 * @param {number} step
 * @returns {{ url: string, gain: number } | null}
 */
export function drumHit(id, drum, step) {
  if (!id) return null;
  const p = getDrumKit(id).pieces[drum];
  if (!p) return null;
  return { url: step % 4 === 0 ? p.hard : p.soft, gain: p.gain };
}
