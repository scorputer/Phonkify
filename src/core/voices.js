/**
 * Instrument ("voice") catalogue and weighted picking.
 *
 * Each remix picks one voice per lane. Weights lean towards each style's
 * signature sound but leave plenty of room for crossover picks, which is the
 * flavour of the phonk/funk edits popular on YouTube and TikTok.
 */

/** Lanes whose sound is chosen per remix. */
export const VOICE_LANES = Object.freeze(['melody', 'bass', 'perc']);

/**
 * @typedef {{ id: string, label: string, weights: { phonk: number, funk: number }, pattern?: readonly number[] }} Voice
 */

/**
 * Percussion voices carry their own one-bar pattern (velocities 0..1), because
 * a clave or a conga only sounds right in its own rhythm.
 * @type {Readonly<Record<string, readonly Voice[]>>}
 */
export const VOICES = Object.freeze({
  melody: Object.freeze([
    { id: 'cowbell', label: 'Cowbell', weights: { phonk: 3, funk: 1 } },
    { id: 'brass', label: 'Warp brass', weights: { phonk: 1, funk: 3 } },
    { id: 'accordion', label: 'Accordion', weights: { phonk: 2, funk: 2.5 } },
    { id: 'trumpet', label: 'Mariachi trumpet', weights: { phonk: 1.5, funk: 2.5 } },
    { id: 'marimba', label: 'Marimba', weights: { phonk: 2, funk: 1.5 } },
    { id: 'siren', label: 'Siren lead', weights: { phonk: 1.5, funk: 2 } },
    { id: 'musicbox', label: 'Music box', weights: { phonk: 2, funk: 1 } },
  ]),
  bass: Object.freeze([
    { id: '808', label: '808', weights: { phonk: 3, funk: 2.5 } },
    { id: 'tuba', label: 'Tuba oom-pah', weights: { phonk: 1.5, funk: 2.5 } },
    { id: 'reese', label: 'Reese', weights: { phonk: 2, funk: 1.5 } },
    { id: 'saw', label: 'Distorted saw', weights: { phonk: 1.5, funk: 2 } },
  ]),
  perc: Object.freeze([
    {
      id: 'none',
      label: 'None',
      weights: { phonk: 1, funk: 0.5 },
      pattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    {
      id: 'clave',
      label: 'Clave',
      weights: { phonk: 1.5, funk: 2.5 },
      // Son clave, 3-2.
      pattern: [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0],
    },
    {
      id: 'shaker',
      label: 'Shaker',
      weights: { phonk: 2, funk: 2 },
      pattern: [0.5, 0.3, 1, 0.3, 0.5, 0.3, 1, 0.3, 0.5, 0.3, 1, 0.3, 0.5, 0.3, 1, 0.3],
    },
    {
      id: 'conga',
      label: 'Conga',
      weights: { phonk: 1, funk: 2.5 },
      // Tumbao: slap on 2-and-a, open tones on the 4.
      pattern: [0, 0, 0.6, 1, 0, 0, 0.8, 0.8, 0, 0, 0.6, 1, 0, 0, 0.8, 0.8],
    },
    {
      id: 'openhat',
      label: 'Open hat',
      weights: { phonk: 2.5, funk: 1.5 },
      pattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    },
    {
      id: 'guiro',
      label: 'Güiro',
      weights: { phonk: 1, funk: 2 },
      // Long-short-short scrapes.
      pattern: [1, 0, 0.6, 0.6, 1, 0, 0.6, 0.6, 1, 0, 0.6, 0.6, 1, 0, 0.6, 0.6],
    },
  ]),
});

/** Default voice per lane (used for Original and as a fallback). */
export const DEFAULT_VOICES = Object.freeze({ melody: 'cowbell', bass: '808', perc: 'none' });

/**
 * Look up a voice, throwing on unknown lanes or ids.
 * @param {string} lane
 * @param {string} id
 * @returns {Voice}
 */
export function getVoice(lane, id) {
  const list = VOICES[lane];
  if (!list) throw new RangeError(`Unknown voice lane "${lane}"`);
  const voice = list.find((v) => v.id === id);
  if (!voice) throw new RangeError(`Unknown ${lane} voice "${id}"`);
  return voice;
}

/**
 * Pick one voice for a lane, weighted by style.
 * @param {string} lane
 * @param {string} style - 'phonk' or 'funk'; anything else weighs all voices equally.
 * @param {() => number} rng
 * @returns {string} Voice id.
 */
export function pickVoice(lane, style, rng) {
  const list = VOICES[lane];
  if (!list) throw new RangeError(`Unknown voice lane "${lane}"`);
  const weights = list.map((v) => v.weights[style] ?? 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r < 0) return list[i].id;
  }
  return list[list.length - 1].id;
}

/**
 * Pick voices for every lane, keeping any `locked` choices.
 * @param {string} style
 * @param {() => number} rng
 * @param {Partial<Record<'melody' | 'bass' | 'perc', string>>} [locked]
 * @returns {{ melody: string, bass: string, perc: string }}
 */
export function pickVoices(style, rng, locked = {}) {
  const out = {};
  for (const lane of VOICE_LANES) {
    // Always draw, so a lock on one lane does not change the others' picks.
    const drawn = pickVoice(lane, style, rng);
    out[lane] = locked[lane] != null ? getVoice(lane, locked[lane]).id : drawn;
  }
  return out;
}
