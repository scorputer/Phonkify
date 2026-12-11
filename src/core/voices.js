/**
 * Instrument ("voice") catalogue and weighted picking.
 *
 * Each remix picks one voice per lane. Weights lean towards each style's
 * signature sound but leave plenty of room for crossover picks, which is the
 * flavour of the phonk/funk edits popular on YouTube and TikTok.
 */

/**
 * Lanes whose sound is chosen per remix, in draw order. New lanes go at the
 * end so existing seeds keep their earlier picks.
 */
export const VOICE_LANES = Object.freeze(['melody', 'bass', 'perc', 'layer']);

/**
 * @typedef {{ id: string, label: string, weights: Record<string, number>, pattern?: readonly number[],
 *   sampled?: string, chordSteps?: readonly number[],
 *   chordSemitones?: readonly number[] }} Voice
 */

/**
 * Percussion voices carry their own one-bar pattern (velocities 0..1), because
 * a clave or a conga only sounds right in its own rhythm.
 * @type {Readonly<Record<string, readonly Voice[]>>}
 */
const MELODY_VOICES = Object.freeze([
  {
    id: 'cowbell',
    label: 'Cowbell',
    weights: {
      phonk: 3,
      funk: 1,
      polka: 0.5,
      house: 0.3,
      country: 0.2,
      deathmetal: 0.1,
      trance: 0.1,
      kpop: 0.2,
      jazz: 0.1,
    },
  },
  {
    id: 'brass',
    label: 'Warp brass',
    weights: {
      phonk: 1,
      funk: 3,
      polka: 0.5,
      house: 0.3,
      country: 0.2,
      deathmetal: 0.3,
      trance: 0.3,
      kpop: 2,
      jazz: 0.5,
    },
  },
  {
    id: 'accordion',
    label: 'Accordion',
    weights: {
      phonk: 2,
      funk: 2.5,
      polka: 12,
      house: 0.2,
      country: 0.5,
      deathmetal: 0.1,
      trance: 0.1,
      kpop: 0.1,
      jazz: 0.1,
    },
  },
  {
    id: 'trumpet',
    label: 'Mariachi trumpet',
    weights: {
      phonk: 1.5,
      funk: 2.5,
      polka: 1,
      house: 0.3,
      country: 0.3,
      deathmetal: 0.1,
      trance: 0.1,
      kpop: 0.3,
      jazz: 1,
    },
  },
  {
    id: 'marimba',
    label: 'Marimba',
    weights: {
      phonk: 2,
      funk: 1.5,
      polka: 0.3,
      house: 0.5,
      country: 0.3,
      deathmetal: 0.1,
      trance: 0.3,
      kpop: 1,
      jazz: 0.5,
    },
  },
  {
    id: 'siren',
    label: 'Siren lead',
    weights: {
      phonk: 1.5,
      funk: 2,
      polka: 0.3,
      house: 0.2,
      country: 0.1,
      deathmetal: 0.5,
      trance: 0.5,
      kpop: 0.5,
      jazz: 0,
    },
  },
  {
    id: 'musicbox',
    label: 'Music box',
    weights: {
      phonk: 2,
      funk: 1,
      polka: 0.3,
      house: 0.3,
      country: 0.2,
      deathmetal: 0.2,
      trance: 0.5,
      kpop: 1,
      jazz: 0.2,
    },
  },
  {
    id: 'panflute',
    label: 'Pan flute',
    weights: {
      phonk: 1.5,
      funk: 2,
      polka: 0.3,
      house: 0.3,
      country: 0.5,
      deathmetal: 0.1,
      trance: 0.5,
      kpop: 0.5,
      jazz: 0.3,
    },
  },
  {
    id: 'pluck',
    label: 'Synth pluck',
    weights: {
      phonk: 2,
      funk: 1.5,
      polka: 0.3,
      house: 1.5,
      country: 1,
      deathmetal: 0.3,
      trance: 4,
      kpop: 3,
      jazz: 0.3,
    },
  },
  {
    id: 'kalimba',
    label: 'Kalimba',
    weights: {
      phonk: 1.5,
      funk: 1.5,
      polka: 0.3,
      house: 0.5,
      country: 0.3,
      deathmetal: 0.1,
      trance: 0.3,
      kpop: 1,
      jazz: 0.2,
    },
  },
  {
    id: 'choir',
    label: 'Choir',
    weights: {
      phonk: 2,
      funk: 1.5,
      polka: 0.5,
      house: 1,
      country: 0.3,
      deathmetal: 1,
      trance: 1.5,
      kpop: 1,
      jazz: 0.3,
    },
  },
  // Recorded instruments (see core/sampled.js), playing triads: the note and
  // the scale steps below it. Weight 0 in the older genres keeps their seeds
  // and beat codes unchanged; they can still be picked by hand there.
  {
    id: 'piano',
    label: 'House piano',
    sampled: 'upright-piano',
    chordSteps: [0, -2, -4],
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 10,
      country: 1,
      deathmetal: 0.2,
      trance: 1,
      kpop: 2,
      jazz: 6,
    },
  },
  {
    id: 'fmkeys',
    label: 'FM stab',
    sampled: 'fm-piano',
    chordSteps: [0, -2, -4],
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 6,
      country: 0.2,
      deathmetal: 0.1,
      trance: 1,
      kpop: 2,
      jazz: 1,
    },
  },
  {
    id: 'twang',
    label: 'Twang guitar',
    sampled: 'electric-guitar',
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 0,
      country: 8,
      deathmetal: 0.3,
      trance: 0,
      kpop: 0.3,
      jazz: 0.5,
    },
  },
  {
    id: 'banjo',
    label: 'Banjo',
    sampled: 'banjo',
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 0,
      country: 8,
      deathmetal: 0.1,
      trance: 0,
      kpop: 0,
      jazz: 0,
    },
  },
  {
    id: 'harmonica',
    label: 'Harmonica',
    sampled: 'harmonica',
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 0,
      country: 4,
      deathmetal: 0.1,
      trance: 0,
      kpop: 0,
      jazz: 0.3,
    },
  },
  // Distorted power chords: the note and a fifth above.
  {
    id: 'metalguitar',
    label: 'Metal guitar',
    sampled: 'black-guitar',
    chordSemitones: [0, 7],
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 0,
      country: 0,
      deathmetal: 14,
      trance: 0,
      kpop: 0,
      jazz: 0,
    },
  },
  // Seven detuned saws: the trance lead. Weight 0 in the older genres keeps
  // their seeds and beat codes unchanged.
  {
    id: 'supersaw',
    label: 'Supersaw',
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 0,
      country: 0,
      deathmetal: 0,
      trance: 12,
      kpop: 2,
      jazz: 0,
    },
  },
  // A whistled hook (K-pop). Weight 0 in the older genres keeps their seeds.
  {
    id: 'whistle',
    label: 'Whistle',
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 0,
      country: 0,
      deathmetal: 0,
      trance: 0,
      kpop: 6,
      jazz: 0.3,
    },
  },
  // Recorded jazz voices (see core/sampled.js). Weight 0 in the older
  // genres keeps their seeds and beat codes unchanged.
  {
    id: 'sax',
    label: 'Tenor sax',
    sampled: 'tenor-sax',
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 0,
      country: 0,
      deathmetal: 0,
      trance: 0,
      kpop: 0,
      jazz: 8,
    },
  },
  {
    id: 'vibes',
    label: 'Vibraphone',
    sampled: 'vibraphone',
    chordSteps: [0, -2, -4],
    weights: {
      phonk: 0,
      funk: 0,
      polka: 0,
      house: 0,
      country: 0,
      deathmetal: 0,
      trance: 0,
      kpop: 0,
      jazz: 5,
    },
  },
]);

export const VOICES = Object.freeze({
  melody: MELODY_VOICES,
  bass: Object.freeze([
    {
      id: '808',
      label: '808',
      weights: {
        phonk: 3,
        funk: 2.5,
        polka: 0.5,
        house: 1.5,
        country: 0.3,
        deathmetal: 1,
        trance: 0.3,
        kpop: 4,
        jazz: 0.1,
      },
    },
    {
      id: 'tuba',
      label: 'Tuba oom-pah',
      weights: {
        phonk: 1.5,
        funk: 2.5,
        polka: 12,
        house: 0.2,
        country: 0.5,
        deathmetal: 0.1,
        trance: 0.1,
        kpop: 0.1,
        jazz: 0.2,
      },
    },
    {
      id: 'reese',
      label: 'Reese',
      weights: {
        phonk: 2,
        funk: 1.5,
        polka: 0.2,
        house: 2,
        country: 0.1,
        deathmetal: 1.5,
        trance: 2,
        kpop: 1,
        jazz: 0,
      },
    },
    {
      id: 'saw',
      label: 'Distorted saw',
      weights: {
        phonk: 1.5,
        funk: 2,
        polka: 0.3,
        house: 1,
        country: 0.2,
        deathmetal: 2,
        trance: 4,
        kpop: 1,
        jazz: 0,
      },
    },
    {
      id: 'sub',
      label: 'Sub sine',
      weights: {
        phonk: 2.5,
        funk: 1.5,
        polka: 0.3,
        house: 5,
        country: 1,
        deathmetal: 0.5,
        trance: 3,
        kpop: 2,
        jazz: 0.3,
      },
    },
    {
      id: 'wobble',
      label: 'Wobble',
      weights: {
        phonk: 1.5,
        funk: 1.5,
        polka: 0.2,
        house: 1,
        country: 0.1,
        deathmetal: 0.5,
        trance: 0.5,
        kpop: 0.5,
        jazz: 0,
      },
    },
    {
      id: 'slap',
      label: 'Slap bass',
      weights: {
        phonk: 1,
        funk: 2.5,
        polka: 0.5,
        house: 1.5,
        country: 2,
        deathmetal: 0.2,
        trance: 0.2,
        kpop: 1,
        jazz: 0.5,
      },
    },
    {
      id: 'upright',
      label: 'Upright bass',
      sampled: 'double-bass',
      weights: {
        phonk: 0,
        funk: 0,
        polka: 0,
        house: 0,
        country: 10,
        deathmetal: 0.2,
        trance: 0,
        kpop: 0,
        jazz: 12,
      },
    },
    {
      id: 'metalbass',
      label: 'Metal bass',
      sampled: 'dark-bass',
      weights: {
        phonk: 0,
        funk: 0,
        polka: 0,
        house: 0,
        country: 0,
        deathmetal: 10,
        trance: 0,
        kpop: 0,
        jazz: 0,
      },
    },
  ]),
  // A second melody voice playing the same notes (at an interval); any melody
  // voice, or none.
  layer: Object.freeze([
    {
      id: 'none',
      label: 'None',
      weights: {
        phonk: 3,
        funk: 3,
        polka: 10,
        house: 8,
        country: 6,
        deathmetal: 30,
        trance: 4,
        kpop: 3,
        jazz: 8,
      },
    },
    ...MELODY_VOICES,
  ]),
  perc: Object.freeze([
    {
      id: 'none',
      label: 'None',
      weights: {
        phonk: 1,
        funk: 0.5,
        polka: 3,
        house: 1,
        country: 2,
        deathmetal: 6,
        trance: 2,
        kpop: 1.5,
        jazz: 4,
      },
      pattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    {
      id: 'clave',
      label: 'Clave',
      weights: {
        phonk: 1.5,
        funk: 2.5,
        polka: 0.3,
        house: 0.5,
        country: 0.5,
        deathmetal: 0.1,
        trance: 0.1,
        kpop: 0.3,
        jazz: 0.3,
      },
      // Son clave, 3-2.
      pattern: [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0],
    },
    {
      id: 'shaker',
      label: 'Shaker',
      weights: {
        phonk: 2,
        funk: 2,
        polka: 1,
        house: 3,
        country: 2,
        deathmetal: 0.1,
        trance: 1,
        kpop: 2,
        jazz: 0.5,
      },
      pattern: [0.5, 0.3, 1, 0.3, 0.5, 0.3, 1, 0.3, 0.5, 0.3, 1, 0.3, 0.5, 0.3, 1, 0.3],
    },
    {
      id: 'conga',
      label: 'Conga',
      weights: {
        phonk: 1,
        funk: 2.5,
        polka: 0.2,
        house: 1,
        country: 0.3,
        deathmetal: 0.1,
        trance: 0.1,
        kpop: 0.3,
        jazz: 0.5,
      },
      // Tumbao: slap on 2-and-a, open tones on the 4.
      pattern: [0, 0, 0.6, 1, 0, 0, 0.8, 0.8, 0, 0, 0.6, 1, 0, 0, 0.8, 0.8],
    },
    {
      id: 'openhat',
      label: 'Open hat',
      weights: {
        phonk: 2.5,
        funk: 1.5,
        polka: 0.5,
        house: 3,
        country: 0.5,
        deathmetal: 0.5,
        trance: 4,
        kpop: 2,
        jazz: 0.1,
      },
      pattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    },
    {
      id: 'guiro',
      label: 'Güiro',
      weights: {
        phonk: 1,
        funk: 2,
        polka: 0.3,
        house: 0.3,
        country: 0.3,
        deathmetal: 0.1,
        trance: 0.1,
        kpop: 0.1,
        jazz: 0.1,
      },
      // Long-short-short scrapes.
      pattern: [1, 0, 0.6, 0.6, 1, 0, 0.6, 0.6, 1, 0, 0.6, 0.6, 1, 0, 0.6, 0.6],
    },
    {
      id: 'tambourine',
      label: 'Tambourine',
      weights: {
        phonk: 1.5,
        funk: 2.5,
        polka: 2,
        house: 2,
        country: 2,
        deathmetal: 0.1,
        trance: 1,
        kpop: 1,
        jazz: 0.2,
      },
      pattern: [0, 0, 1, 0.4, 0, 0, 1, 0, 0, 0, 1, 0.4, 0, 0, 1, 0.6],
    },
    {
      id: 'timbales',
      label: 'Timbales',
      weights: {
        phonk: 1,
        funk: 2.5,
        polka: 0.3,
        house: 0.3,
        country: 0.2,
        deathmetal: 0.5,
        trance: 0.1,
        kpop: 0.2,
        jazz: 0.3,
      },
      // A hit on the one and a fill into the next bar.
      pattern: [1, 0, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, 0, 1, 0.6, 0.8, 0.6],
    },
    {
      id: 'snap',
      label: 'Finger snap',
      weights: {
        phonk: 2,
        funk: 1.5,
        polka: 1,
        house: 0.5,
        country: 1,
        deathmetal: 0.1,
        trance: 0.2,
        kpop: 3,
        jazz: 2,
      },
      pattern: [0, 0, 0, 0, 1, 0, 0, 0.6, 0, 0, 0, 0, 1, 0, 0, 0],
    },
  ]),
});

/** Default voice per lane (used for Original and as a fallback). */
export const DEFAULT_VOICES = Object.freeze({
  melody: 'cowbell',
  bass: '808',
  perc: 'none',
  layer: 'none',
});

/**
 * Intervals the layer can play at, relative to the melody. `semitones` is a
 * fixed shift; `steps` moves along the style's scale (a diatonic interval).
 * @type {ReadonlyArray<{ id: string, label: string, weight: number, semitones?: number, steps?: number }>}
 */
export const LAYER_INTERVALS = Object.freeze([
  Object.freeze({ id: 'unison', label: 'Unison', weight: 1.5, semitones: 0 }),
  Object.freeze({ id: 'octave', label: 'Octave up', weight: 3, semitones: 12 }),
  Object.freeze({ id: 'octdown', label: 'Octave down', weight: 1.5, semitones: -12 }),
  Object.freeze({ id: 'third', label: 'Third above', weight: 3, steps: 2 }),
  Object.freeze({ id: 'fifth', label: 'Fifth above', weight: 2, steps: 4 }),
]);

/**
 * Look up a layer interval.
 * @param {string} id
 * @returns {(typeof LAYER_INTERVALS)[number]}
 */
export function getLayerInterval(id) {
  const interval = LAYER_INTERVALS.find((i) => i.id === id);
  if (!interval) throw new RangeError(`Unknown layer interval "${id}"`);
  return interval;
}

/**
 * Weighted pick of a layer interval.
 * @param {() => number} rng
 * @returns {string}
 */
export function pickLayerInterval(rng) {
  const total = LAYER_INTERVALS.reduce((s, i) => s + i.weight, 0);
  let r = rng() * total;
  for (const interval of LAYER_INTERVALS) {
    r -= interval.weight;
    if (r < 0) return interval.id;
  }
  return LAYER_INTERVALS.at(-1).id;
}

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
 * @param {string} style - A style id; a style with no weight for a voice weighs it 1.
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
  // Rounding can leave r a hair above 0: take the last voice that can be drawn.
  return list[weights.findLastIndex((w) => w > 0)]?.id ?? list[list.length - 1].id;
}

/**
 * Pick voices for every lane, keeping any `locked` choices.
 * @param {string} style
 * @param {() => number} rng
 * @param {Partial<Record<'melody' | 'bass' | 'perc' | 'layer', string>>} [locked]
 * @returns {{ melody: string, bass: string, perc: string, layer: string }}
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
