/**
 * Song generation: turns a style, a slice count and a seed into a
 * four-bar arrangement. Pure and deterministic for a given seed.
 */
import { createRng, randInt, pick, chance, shuffle } from './random.js';
import { scaleDegree, transposeInScale } from './music.js';
import { BREAK_DISTORTIONS } from './distortion.js';
import {
  getStyle,
  STEPS_PER_BAR,
  BARS,
  SONG_STEPS,
  BASS_ROOT_MIDI,
  MELODY_ROOT_MIDI,
  ORIGINAL_STYLE,
} from './styles.js';
import {
  getVoice,
  pickVoices,
  DEFAULT_VOICES,
  getLayerInterval,
  pickLayerInterval,
} from './voices.js';

/**
 * @typedef {{ type: 'clip' | 'fuzz' | 'crush', amount: number }} ChopDistortion
 * @typedef {{
 *   slice: number, pitch: number, reverse: boolean, stutter: 1 | 2 | 4, gain: number,
 *   drift?: number, distortion?: ChopDistortion | null
 * }} ChopEvent
 * @typedef {{ note: number, glide: boolean }} BassEvent
 * @typedef {{
 *   kick: number[], snare: number[], hat: number[], perc: number[],
 *   bass: (BassEvent | null)[], melody: (number | null)[], layer: (number | null)[],
 *   chop: (ChopEvent | null)[]
 * }} Lanes
 * @typedef {{ melody: string, bass: string, perc: string, layer: string }} Voices
 * @typedef {{
 *   style: string, seed: number, bpm: number, swing: number,
 *   steps: number, original: boolean, sliceCount: number,
 *   sections: string[], voices: Voices, melodyPattern: string | null,
 *   layerInterval: string | null, lanes: Lanes
 * }} Song
 */

/**
 * Song form, one entry per bar. In the `break` bar the beat drops out except
 * for a single kick, so the chopped clip carries the bar.
 */
export const SECTIONS = Object.freeze(['hook', 'groove', 'break', 'climb']);

/** Index of the vocal-break bar in {@link SECTIONS}. */
export const BREAK_BAR = SECTIONS.indexOf('break');

/** Lane names the UI may toggle as simple on/off hits. */
export const DRUM_LANES = Object.freeze(['kick', 'snare', 'hat', 'perc']);

/** Salt mixed into the seed for voice picks, so locking a voice never changes the patterns. */
const VOICE_SEED_SALT = 0x5bd1e995;

/** Salt for the layer interval pick, kept apart from every other stream. */
const LAYER_SEED_SALT = 0x27d4eb2f;

/**
 * Create an array of `SONG_STEPS` copies of a value.
 * @template T
 * @param {T} value
 * @returns {T[]}
 */
function emptyLane(value) {
  return new Array(SONG_STEPS).fill(value);
}

/**
 * Create lanes with nothing in them.
 * @returns {Lanes}
 */
export function emptyLanes() {
  return {
    kick: emptyLane(0),
    snare: emptyLane(0),
    hat: emptyLane(0),
    perc: emptyLane(0),
    bass: emptyLane(null),
    melody: emptyLane(null),
    layer: emptyLane(null),
    chop: emptyLane(null),
  };
}

/**
 * Repeat a one-bar pattern across the song, with an optional fill in the last bar.
 * @param {number[]} bar - 16 steps.
 * @param {number[] | null} lastBar - Optional replacement for bar 4.
 * @returns {number[]}
 */
export function repeatBar(bar, lastBar = null) {
  const out = [];
  for (let b = 0; b < BARS; b++) {
    const src = b === BARS - 1 && lastBar ? lastBar : bar;
    out.push(...src);
  }
  return out;
}

/**
 * Hi-hat fill: turn the last half-bar into a 16th roll.
 * @param {number[]} bar
 * @returns {number[]}
 */
export function hatRoll(bar) {
  return bar.map((v, i) => (i >= 8 ? 1 : v));
}

/**
 * Generate kick, snare and hat lanes.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {{ kick: number[], snare: number[], hat: number[] }}
 */
export function generateDrums(style, rng) {
  const kickBar = pick(rng, style.kickPatterns);
  const snareBar = pick(rng, style.snarePatterns);
  const hatBar = pick(rng, style.hatPatterns);
  // Always draw, so styles without rolls (Jazz) leave the stream unchanged.
  const roll = chance(rng, 0.7) && !style.noHatRoll;
  return {
    kick: repeatBar(kickBar),
    snare: repeatBar(snareBar),
    hat: repeatBar(hatBar, roll ? hatRoll(hatBar) : null),
  };
}

/**
 * Bass: a note on every kick, following a bar-by-bar progression. A style's
 * `bassStepDegrees` moves notes at given steps of the bar off the root (Polka
 * plays the fifth on beat 3), and `glideChance` sets how often notes slide.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} kick
 * @param {() => number} rng
 * @param {number[]} [progression] - Bass scale degrees per bar; drawn when omitted.
 * @returns {(BassEvent | null)[]}
 */
export function generateBass(style, kick, rng, progression = pick(rng, style.progressions)) {
  if (style.walkingBass) return generateWalkingBass(style, progression, rng);
  const offsets = style.bassStepDegrees ?? {};
  // A style's own bass rhythm (House's offbeats), else a note on every kick.
  const positions = style.bassPattern ? repeatBar(style.bassPattern) : kick;
  return positions.map((hit, step) => {
    if (!hit) return null;
    const bar = Math.floor(step / STEPS_PER_BAR);
    const degree = progression[bar % progression.length] + (offsets[step % STEPS_PER_BAR] ?? 0);
    return {
      note: BASS_ROOT_MIDI + scaleDegree(style.scale, degree),
      glide: chance(rng, style.glideChance ?? 0.3),
    };
  });
}

/**
 * Walking bass (Jazz): a quarter note on every beat. Each bar starts on its
 * chord's root, passes through two chord or scale tones, and steps into the
 * next bar's root from a scale step above or below.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} progression - Scale degrees per bar.
 * @param {() => number} rng
 * @returns {(BassEvent | null)[]}
 */
export function generateWalkingBass(style, progression, rng) {
  const out = emptyLane(null);
  for (let bar = 0; bar < BARS; bar++) {
    const root = progression[bar % progression.length];
    const next = progression[(bar + 1) % progression.length];
    const degrees = [
      root,
      root + pick(rng, [1, 2]),
      root + pick(rng, [2, 4]),
      next + pick(rng, [-1, 1]),
    ];
    degrees.forEach((degree, beat) => {
      out[bar * STEPS_PER_BAR + beat * 4] = {
        note: BASS_ROOT_MIDI + scaleDegree(style.scale, degree),
        glide: false,
      };
    });
  }
  return out;
}

/**
 * Busy melody (the classic phonk cowbell line): a one-bar 16th-note motif
 * repeated, with notes jumping an octave on bars 2 and 4. MIDI notes.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateMotif(style, rng) {
  const motif = [];
  for (let i = 0; i < STEPS_PER_BAR; i++) {
    const onBeat = i % 4 === 0;
    motif.push(
      chance(rng, onBeat ? 0.85 : 0.45)
        ? MELODY_ROOT_MIDI + scaleDegree(style.scale, randInt(rng, -1, 4))
        : null,
    );
  }
  const variant = motif.map((v) => (v === null || chance(rng, 0.7) ? v : v + 12));
  return [...motif, ...variant, ...motif, ...variant];
}

/**
 * Off-beat stabs (the classic funk brass line): notes climbing through the scale.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateOffbeat(style, rng) {
  const base = MELODY_ROOT_MIDI;
  const out = emptyLane(null);
  let degree = randInt(rng, 0, 2);
  for (let step = 0; step < SONG_STEPS; step++) {
    const pos = step % STEPS_PER_BAR;
    const offbeat = pos % 4 === 2;
    if (offbeat && chance(rng, 0.75)) {
      out[step] = base + scaleDegree(style.scale, degree);
      degree += pick(rng, [-1, 1, 1, 2]);
      if (degree > 7 || degree < -2) degree = randInt(rng, 0, 2);
    }
  }
  return out;
}

/**
 * Swung eighth-note line (Jazz): a phrase stepping through the scale, mostly
 * by step, breathing at the end of every second bar. MIDI notes.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateLine(style, rng) {
  const out = emptyLane(null);
  let degree = randInt(rng, 2, 4);
  for (let step = 0; step < SONG_STEPS; step += 2) {
    const pos = step % (STEPS_PER_BAR * 2);
    // Rest over the last beat of each two-bar phrase.
    if (pos >= 28) continue;
    if (!chance(rng, step % 4 === 0 ? 0.85 : 0.7)) continue;
    out[step] = MELODY_ROOT_MIDI + scaleDegree(style.scale, degree);
    degree += pick(rng, [-1, -1, 1, 1, 2, -2]);
    if (degree > 9 || degree < -2) degree = randInt(rng, 2, 4);
  }
  return out;
}

/** One-bar hook rhythms (K-pop): eighth notes with a syncopation or two. */
export const HOOK_RHYTHMS = Object.freeze(
  [
    [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0],
    [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0],
    [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0],
  ].map((r) => Object.freeze(r)),
);

/** The hook's notes: the major pentatonic, in scale steps (do re mi sol la do). */
export const HOOK_STEPS = Object.freeze([0, 1, 2, 4, 5, 7]);

/**
 * Hook (K-pop): a catchy pentatonic call, repeated, then answered. Bars 1 and
 * 3 play the call; bar 2 repeats it with a new ending; bar 4 answers and
 * comes home to the key's root. MIDI notes.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateHook(style, rng) {
  const rhythm = pick(rng, HOOK_RHYTHMS);
  const hits = rhythm.flatMap((hit, step) => (hit ? [step] : []));
  const walk = (start) => {
    const out = [];
    let i = start;
    for (let n = 0; n < hits.length; n++) {
      out.push(i);
      i = Math.min(HOOK_STEPS.length - 1, Math.max(0, i + pick(rng, [-1, 0, 1, 1, 2, -2])));
    }
    return out;
  };
  const call = walk(randInt(rng, 1, 3));
  // A new ending for the repeat, and an answer that lands on the root.
  const repeat = [...call.slice(0, -2), ...walk(call.at(-2)).slice(0, 2)];
  const answer = [...call.slice(0, -1), 0];
  const out = emptyLane(null);
  [call, repeat, call, answer].forEach((bar, b) => {
    hits.forEach((step, n) => {
      out[b * STEPS_PER_BAR + step] =
        MELODY_ROOT_MIDI + scaleDegree(style.scale, HOOK_STEPS[bar[n]]);
    });
  });
  return out;
}

/** Steps of the bar where the Polka accordion plays: beats 2 and 4, and the and of 4. */
export const OOMPAH_STEPS = Object.freeze([4, 12, 14]);

/**
 * Oom-pah accordion (Polka): chord "pahs" on beats 2 and 4 from the bar's
 * chord (root, third or fifth), then a pickup on the and of 4 that leads
 * into the next bar.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} progression - Scale degrees per bar, shared with the bass.
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateOompah(style, progression, rng) {
  const out = emptyLane(null);
  for (let bar = 0; bar < BARS; bar++) {
    const chord = progression[bar % progression.length];
    const next = progression[(bar + 1) % progression.length];
    const [two, four, pickup] = OOMPAH_STEPS.map((s) => bar * STEPS_PER_BAR + s);
    out[two] = MELODY_ROOT_MIDI + scaleDegree(style.scale, chord + pick(rng, [0, 2, 4]));
    out[four] = MELODY_ROOT_MIDI + scaleDegree(style.scale, chord + pick(rng, [0, 2, 4]));
    // A step above or below the next bar's root, or the next root itself.
    out[pickup] = MELODY_ROOT_MIDI + scaleDegree(style.scale, next + pick(rng, [-1, 1, 2, 0]));
  }
  return out;
}

/** One-bar rhythms for House chord stabs. */
export const STAB_RHYTHMS = Object.freeze([
  Object.freeze([2, 6, 10, 14]),
  Object.freeze([0, 3, 6, 10, 12]),
  Object.freeze([3, 6, 11, 14]),
]);

/**
 * Chord stabs (House): one rhythm for the whole loop, each stab the top note
 * of the bar's chord (the voice stacks the triad under it).
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} progression - Scale degrees per bar, shared with the bass.
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateStabs(style, progression, rng) {
  const rhythm = pick(rng, STAB_RHYTHMS);
  const voicing = pick(rng, [4, 4, 2, 7]);
  const out = emptyLane(null);
  for (let bar = 0; bar < BARS; bar++) {
    const top = progression[bar % progression.length] + voicing;
    for (const s of rhythm) {
      out[bar * STEPS_PER_BAR + s] = MELODY_ROOT_MIDI + scaleDegree(style.scale, top);
    }
  }
  return out;
}

/**
 * Banjo roll orders: indexes into a chord's tones (root, third, fifth,
 * octave), one per eighth note of the bar.
 */
export const ROLL_ORDERS = Object.freeze([
  Object.freeze([0, 1, 2, 3, 0, 1, 2, 3]),
  Object.freeze([0, 2, 1, 3, 0, 2, 1, 3]),
  Object.freeze([3, 2, 1, 0, 3, 2, 1, 0]),
  Object.freeze([0, 2, 3, 2, 1, 2, 3, 2]),
]);

/** Chord tones of a roll, in scale steps above the chord's root. */
const ROLL_TONES = Object.freeze([0, 2, 4, 7]);

/**
 * Rolls (Country): eighth notes picked through each bar's chord in one
 * repeating order, the way a banjo or a fingerpicked guitar plays.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} progression - Scale degrees per bar, shared with the bass.
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateRolls(style, progression, rng) {
  const order = pick(rng, ROLL_ORDERS);
  const out = emptyLane(null);
  for (let bar = 0; bar < BARS; bar++) {
    const root = progression[bar % progression.length];
    order.forEach((tone, i) => {
      const degree = root + ROLL_TONES[tone];
      out[bar * STEPS_PER_BAR + i * 2] = MELODY_ROOT_MIDI + scaleDegree(style.scale, degree);
    });
  }
  return out;
}

/** The riff's low root: two octaves under the melody, the guitar's bottom strings. */
export const RIFF_ROOT_MIDI = MELODY_ROOT_MIDI - 24;

/**
 * One-bar riff cells: per sixteenth, scale steps above the bar's root (0 is
 * the chug on the root) or null for a rest.
 */
export const RIFF_CELLS = Object.freeze(
  [
    [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 4, 3],
    [0, null, 0, 0, 0, null, 0, 0, 0, null, 1, null, 4, null, 3, null],
    [0, 0, null, 0, 0, null, 0, 0, 1, 0, null, 1, 0, null, 7, null],
    [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 5, 5, 4, 4],
  ].map((cell) => Object.freeze(cell)),
);

/**
 * Riffs (Death metal): one cell of chugs and dark accents, repeated on each
 * bar's root, low on the guitar.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} progression - Scale degrees per bar, shared with the bass.
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateRiff(style, progression, rng) {
  const cell = pick(rng, RIFF_CELLS);
  const out = emptyLane(null);
  for (let bar = 0; bar < BARS; bar++) {
    const root = progression[bar % progression.length];
    cell.forEach((steps, s) => {
      if (steps == null) return;
      out[bar * STEPS_PER_BAR + s] = RIFF_ROOT_MIDI + scaleDegree(style.scale, root + steps);
    });
  }
  return out;
}

/**
 * Trance arpeggio orders: one bar of sixteenths, each an index into a
 * chord's tones (root, third, fifth, octave; see ROLL_TONES).
 */
export const ARP_ORDERS = Object.freeze(
  [
    // Up.
    [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3],
    // Up and down.
    [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3],
    // Down.
    [3, 2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0],
    // Against an octave pedal.
    [0, 3, 1, 3, 2, 3, 1, 3, 0, 3, 1, 3, 2, 3, 1, 3],
  ].map((order) => Object.freeze(order)),
);

/**
 * Arpeggios (Trance): sixteenth notes running through each bar's chord in
 * one repeating order.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} progression - Scale degrees per bar, shared with the bass.
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateArp(style, progression, rng) {
  const order = pick(rng, ARP_ORDERS);
  const out = emptyLane(null);
  for (let bar = 0; bar < BARS; bar++) {
    const root = progression[bar % progression.length];
    order.forEach((tone, i) => {
      const degree = root + ROLL_TONES[tone];
      out[bar * STEPS_PER_BAR + i] = MELODY_ROOT_MIDI + scaleDegree(style.scale, degree);
    });
  }
  return out;
}

/** Comping rhythms (Jazz): steps of the bar, Charleston first. */
export const COMP_RHYTHMS = Object.freeze(
  [
    [0, 6],
    [2, 8],
    [6, 14],
    [0, 6, 12],
  ].map((r) => Object.freeze(r)),
);

/**
 * Comping (Jazz): each bar's seventh in one repeating rhythm. A chord voice
 * stacks the fifth and third under it (`chordSteps`), the rootless voicing
 * a jazz pianist leaves the root to the bass for.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number[]} progression - Scale degrees per bar, shared with the bass.
 * @param {() => number} rng
 * @returns {(number | null)[]}
 */
export function generateComp(style, progression, rng) {
  const rhythm = pick(rng, COMP_RHYTHMS);
  const out = emptyLane(null);
  for (let bar = 0; bar < BARS; bar++) {
    const seventh = progression[bar % progression.length] + 6;
    for (const step of rhythm) {
      out[bar * STEPS_PER_BAR + step] = MELODY_ROOT_MIDI + scaleDegree(style.scale, seventh);
    }
  }
  return out;
}

/** Melody rhythms that do not follow the chords. */
const MELODY_PATTERNS = Object.freeze({
  motif: generateMotif,
  offbeat: generateOffbeat,
  hook: generateHook,
  line: generateLine,
});

/** Melody rhythms built on the song's chords; they draw the progression first. */
const CHORD_PATTERNS = Object.freeze({
  oompah: generateOompah,
  stab: generateStabs,
  roll: generateRolls,
  riff: generateRiff,
  arp: generateArp,
  comp: generateComp,
});

/**
 * Pick the melody rhythm for a style from its `melodyPatterns` weights.
 * Uses exactly one random draw, so existing seeds keep their patterns.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @returns {'motif' | 'offbeat' | 'hook' | 'line' | 'oompah' | 'stab' | 'roll' | 'riff'
 *   | 'arp' | 'comp'}
 */
export function pickMelodyPattern(style, rng) {
  const entries = Object.entries(style.melodyPatterns);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = rng() * total;
  for (const [id, weight] of entries) {
    if (r < weight) return /** @type {any} */ (id);
    r -= weight;
  }
  return /** @type {any} */ (entries.at(-1)[0]);
}

/**
 * Percussion lane from a voice's one-bar pattern. Weak hits are sometimes
 * dropped so the four bars are not identical.
 * @param {string} voiceId - A perc voice id.
 * @param {() => number} rng
 * @returns {number[]} Velocities 0..1.
 */
export function generatePerc(voiceId, rng) {
  const { pattern } = getVoice('perc', voiceId);
  const out = [];
  for (let b = 0; b < BARS; b++) {
    for (const v of pattern) out.push(v > 0 && v < 1 && chance(rng, 0.15) ? 0 : v);
  }
  return out;
}

/**
 * Layer lane: the melody moved by an interval, for a second voice to double it.
 * @param {(number | null)[]} melody
 * @param {ReturnType<typeof getStyle>} style
 * @param {string} intervalId - A LAYER_INTERVALS id.
 * @returns {(number | null)[]}
 */
export function generateLayer(melody, style, intervalId) {
  const { semitones = 0, steps } = getLayerInterval(intervalId);
  return melody.map((note) => {
    if (note == null) return null;
    return steps == null
      ? note + semitones
      : transposeInScale(note, MELODY_ROOT_MIDI, style.scale, steps);
  });
}

/**
 * Build a single chop event.
 * @param {ReturnType<typeof getStyle>} style
 * @param {() => number} rng
 * @param {number} slice
 * @returns {ChopEvent}
 */
function makeChop(style, rng, slice) {
  const stutter = chance(rng, style.stutterChance) ? pick(rng, [2, 2, 4]) : 1;
  return {
    slice,
    pitch: pick(rng, style.chopPitches),
    reverse: chance(rng, style.reverseChance),
    stutter,
    gain: 0.85 + rng() * 0.15,
  };
}

/** Largest downward and upward pitch drift on a break chop, in semitones. */
export const BREAK_DRIFT_RANGE = Object.freeze([-4, 2]);

/** Smallest audible drift, in semitones. */
export const MIN_BREAK_DRIFT = 0.5;

/**
 * A drift that is clearly heard: downward (1 to 4 semitones) two times in
 * three, otherwise upward (0.5 to 2), like tape slowing down and catching up.
 * @param {() => number} rng
 * @returns {number}
 */
function randomDrift(rng) {
  const [lo, hi] = BREAK_DRIFT_RANGE;
  return chance(rng, 2 / 3)
    ? -(1 + rng() * (-lo - 1))
    : MIN_BREAK_DRIFT + rng() * (hi - MIN_BREAK_DRIFT);
}

/**
 * Random effects for one vocal-break chop: a pitch drift (a tape-like glide
 * over the hit, mostly downward) and a distortion. Values are at full Break FX;
 * playback scales them by the mix's `breakFx`.
 * @param {() => number} rng
 * @returns {{ drift: number, distortion: ChopDistortion | null }}
 */
export function makeBreakFx(rng) {
  const drift = chance(rng, 0.7) ? Math.round(randomDrift(rng) * 10) / 10 : 0;
  const distortion = chance(rng, 0.75)
    ? { type: pick(rng, BREAK_DISTORTIONS), amount: Math.round((0.35 + rng() * 0.65) * 100) / 100 }
    : null;
  return { drift, distortion };
}

/**
 * Chopped-sample lane. Picks a small "hook" set of slices and follows
 * {@link SECTIONS}: a one-bar hook motif, a varied repeat, a vocal break that
 * plays the hook slices back in order on every eighth note (so the clip is
 * unmistakable), and a stutter-heavy pitch climb.
 * @param {ReturnType<typeof getStyle>} style
 * @param {number} sliceCount
 * @param {() => number} rng
 * @returns {(ChopEvent | null)[]}
 */
export function generateChops(style, sliceCount, rng) {
  const out = emptyLane(null);
  if (sliceCount <= 0) return out;
  const hook = shuffle(
    rng,
    Array.from({ length: sliceCount }, (_, i) => i),
  ).slice(0, Math.min(4, sliceCount));

  // The downbeat always gets the first hook slice so the clip is recognisable.
  const motif = new Array(STEPS_PER_BAR).fill(null);
  motif[0] = { ...makeChop(style, rng, hook[0]), pitch: 0, reverse: false };
  for (const step of style.chopSteps) {
    if (step === 0 || !chance(rng, style.chopDensity)) continue;
    motif[step] = makeChop(style, rng, pick(rng, hook));
  }

  const varied = motif.map((ev) =>
    ev && chance(rng, 0.35)
      ? { ...ev, slice: pick(rng, hook), pitch: pick(rng, style.chopPitches) }
      : ev,
  );

  // Bar B: climb in pitch, double-time stutters.
  const climb = new Array(STEPS_PER_BAR).fill(null);
  const climbSlice = pick(rng, hook);
  for (let i = 0; i < STEPS_PER_BAR; i += 2) {
    climb[i] = {
      slice: i < 8 ? climbSlice : pick(rng, hook),
      pitch: Math.floor(i / 2) * (i < 8 ? 1 : 2),
      reverse: false,
      stutter: i >= 12 ? 4 : 2,
      gain: 0.9,
    };
  }

  // Vocal break: the hook read back in order, ending in stutters. Every hit
  // but the first drifts and distorts at random; the first stays clean so the
  // clip is recognisable as the beat drops out.
  const vocal = new Array(STEPS_PER_BAR).fill(null);
  const ordered = hook.slice().sort((a, b) => a - b);
  for (let i = 0; i < STEPS_PER_BAR; i += 2) {
    vocal[i] = {
      slice: ordered[(i / 2) % ordered.length],
      pitch: 0,
      reverse: false,
      stutter: i >= 12 ? 2 : 1,
      gain: 1,
      ...(i === 0 ? { drift: 0, distortion: null } : makeBreakFx(rng)),
    };
  }

  [motif, varied, vocal, climb].forEach((bar, b) => {
    bar.forEach((ev, i) => {
      out[b * STEPS_PER_BAR + i] = ev ? { ...ev } : null;
    });
  });
  return out;
}

/**
 * Strip the beat out of one bar, leaving only a downbeat kick, so the chops
 * are heard on their own. The 808 is removed too: a held, clipped 808 is as
 * loud as the full beat. Returns new lanes; the input is not mutated.
 * @param {Lanes} lanes
 * @param {number} bar
 * @returns {Lanes}
 */
export function applyVocalBreak(lanes, bar) {
  const from = bar * STEPS_PER_BAR;
  const to = from + STEPS_PER_BAR;
  const out = {};
  for (const [name, lane] of Object.entries(lanes)) {
    out[name] = lane.slice();
    if (name === 'chop') continue;
    out[name].fill(DRUM_LANES.includes(name) ? 0 : null, from, to);
  }
  out.kick[from] = 1;
  return out;
}

/**
 * Generate a complete song.
 *
 * Voices are drawn from their own seeded stream, so `lockedVoices` (or
 * picking a sound in the UI) changes only the sound, never the patterns.
 * @param {{
 *   style: string, sliceCount: number, seed: number, bpm?: number,
 *   lockedVoices?: Partial<Voices>, layerInterval?: string | null
 * }} params - `layerInterval` fixes the layer's interval instead of drawing it.
 * @returns {Song}
 */
export function generateSong({
  style: styleId,
  sliceCount,
  seed,
  bpm,
  lockedVoices = {},
  layerInterval: fixedInterval = null,
}) {
  const style = getStyle(styleId);
  const rng = createRng(seed);
  const [lo, hi] = style.bpmRange;
  // Always draw the tempo, even when it is overridden, so an override never
  // shifts the random stream and changes the patterns.
  const drawnBpm = randInt(rng, lo, hi);
  const songBpm = bpm ?? drawnBpm;

  if (style.id === ORIGINAL_STYLE) {
    return {
      style: style.id,
      seed,
      bpm: songBpm,
      swing: 0,
      steps: SONG_STEPS,
      original: true,
      sliceCount,
      sections: [],
      voices: { ...DEFAULT_VOICES },
      melodyPattern: null,
      layerInterval: null,
      lanes: emptyLanes(),
    };
  }

  const voices = pickVoices(style.id, createRng((seed ^ VOICE_SEED_SALT) >>> 0), lockedVoices);
  const drums = generateDrums(style, rng);
  const melodyPattern = pickMelodyPattern(style, rng);
  let melody;
  let progression;
  if (CHORD_PATTERNS[melodyPattern]) {
    // These follow the bass's chords, so draw them first.
    progression = pick(rng, style.progressions);
    melody = CHORD_PATTERNS[melodyPattern](style, progression, rng);
  } else {
    melody = MELODY_PATTERNS[melodyPattern](style, rng);
  }
  const layerInterval = chooseLayerInterval(seed, voices, fixedInterval);
  const built = {
    ...emptyLanes(),
    ...drums,
    bass: generateBass(style, drums.kick, rng, progression),
    melody,
    layer: voices.layer === 'none' ? emptyLane(null) : generateLayer(melody, style, layerInterval),
    chop: generateChops(style, sliceCount, rng),
    // Its own stream, so swapping the perc voice leaves every other lane alone.
    perc: generatePerc(voices.perc, createRng((seed + VOICE_SEED_SALT) >>> 0)),
  };
  // Only drop the beat when there is a clip to fill the gap.
  const lanes = sliceCount > 0 ? applyVocalBreak(built, BREAK_BAR) : built;

  return {
    style: style.id,
    seed,
    bpm: songBpm,
    swing: style.swing,
    steps: SONG_STEPS,
    original: false,
    boomOnOne: Boolean(style.boomOnOne),
    clapSnare: Boolean(style.clapSnare),
    clickKick: Boolean(style.clickKick),
    sliceCount,
    sections: [...SECTIONS],
    voices,
    melodyPattern,
    layerInterval,
    lanes,
  };
}

/**
 * The layer's interval: the fixed one if given, otherwise drawn from its own
 * stream. A drawn unison on the same voice as the melody would be inaudible,
 * so it becomes an octave.
 * @param {number} seed
 * @param {Voices} voices
 * @param {string | null} fixed
 * @returns {string}
 */
function chooseLayerInterval(seed, voices, fixed) {
  if (fixed != null) return getLayerInterval(fixed).id;
  const drawn = pickLayerInterval(createRng((seed ^ LAYER_SEED_SALT) >>> 0));
  return drawn === 'unison' && voices.layer === voices.melody ? 'octave' : drawn;
}

/**
 * Return a copy of the song with one drum step toggled. Toggling the kick
 * also adds or removes the matching 808 note so bass follows the kick.
 * @param {Song} song
 * @param {string} lane - One of {@link DRUM_LANES}.
 * @param {number} step
 * @returns {Song}
 */
export function toggleDrumStep(song, lane, step) {
  if (!DRUM_LANES.includes(lane)) throw new RangeError(`Lane "${lane}" is not a drum lane`);
  if (step < 0 || step >= song.steps) throw new RangeError(`Step ${step} out of range`);
  const lanes = { ...song.lanes, [lane]: song.lanes[lane].slice() };
  lanes[lane][step] = lanes[lane][step] ? 0 : 1;

  // The bass follows the kick, unless the style has its own bass rhythm.
  const style = getStyle(song.style);
  if (lane === 'kick' && !style.bassPattern && !style.walkingBass) {
    lanes.bass = song.lanes.bass.slice();
    if (lanes.kick[step]) {
      const prev = lanes.bass.slice(0, step).reverse().find(Boolean);
      lanes.bass[step] = { note: prev ? prev.note : BASS_ROOT_MIDI, glide: false };
    } else {
      lanes.bass[step] = null;
    }
  }
  return { ...song, lanes };
}

/**
 * Number of steps until the next bass note, next kick (if `kick` is given)
 * or song end; used for 808 length. Stopping at any kick keeps an 808 from
 * ringing through the vocal break, where the kick has no 808.
 * @param {(BassEvent | null)[]} bass
 * @param {number} step
 * @param {number[] | null} [kick=null]
 * @returns {number}
 */
export function stepsUntilNextBass(bass, step, kick = null) {
  for (let i = step + 1; i < bass.length; i++) {
    if (bass[i] || (kick && kick[i])) return i - step;
  }
  return bass.length - step;
}
